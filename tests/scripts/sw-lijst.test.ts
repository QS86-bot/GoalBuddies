/**
 * `scripts/sw-lijst.mjs` — QS8-916: de lijst van de app-schil en het bouw-id.
 *
 * ⚠️ De tweede run is hier de belangrijkste test (onwrikbare regel 20): het
 *    script draait in `npm run build` én in de deploy na het strippen van de
 *    source maps, dus twee keer op dezelfde `dist/` is het gewone geval.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als `pwa-controle.test.ts`.
import { beoordeelSchil } from '../../scripts/pwa-controle.mjs';
import { BEELD_GRENS, PLAATSHOUDER, schrijfSchil, swMetBouw } from '../../scripts/sw-lijst.mjs';

const SJABLOON = `var BOUW = '${PLAATSHOUDER}';\n`;

function maakDist(bestanden: Record<string, string>): { map: string; bron: string } {
  const wortel = mkdtempSync(join(tmpdir(), 'sw-lijst-'));
  const map = join(wortel, 'dist');
  for (const [pad, inhoud] of Object.entries(bestanden)) {
    const vol = join(map, pad);
    mkdirSync(dirname(vol), { recursive: true });
    writeFileSync(vol, inhoud);
  }
  const bron = join(wortel, 'sw.js');
  writeFileSync(bron, SJABLOON);
  return { map, bron };
}

const EXPORT = {
  'index.html': '<!doctype html>',
  'doelen.html': '<!doctype html>',
  'groep/[id].html': '<!doctype html>',
  '_expo/static/js/web/entry-abc.js': 'app',
  '_expo/static/js/web/entry-abc.js.map': '{}',
  '_expo/.routes.json': '[]',
  'assets/node_modules/x/Font.1.ttf': 'font',
  'icon-192.png': 'png',
  'manifest.json': '{}',
  '.htaccess': 'RewriteEngine On',
  'sw.js': 'oud',
};

describe('sw-lijst', () => {
  it('neemt alleen de schil op, zonder maps, routes, .htaccess, sw.js of de lijst zelf', () => {
    const { map, bron } = maakDist(EXPORT);
    const lijst = schrijfSchil(map, bron);
    expect(lijst.bestanden).toEqual([
      '/_expo/static/js/web/entry-abc.js',
      '/assets/node_modules/x/Font.1.ttf',
      '/doelen.html',
      '/groep/[id].html',
      '/icon-192.png',
      '/index.html',
      '/manifest.json',
    ]);
  });

  it('is idempotent: een tweede run geeft dezelfde lijst en dezelfde worker', () => {
    const { map, bron } = maakDist(EXPORT);
    schrijfSchil(map, bron);
    const lijst1 = readFileSync(join(map, 'sw-lijst.json'), 'utf8');
    const sw1 = readFileSync(join(map, 'sw.js'), 'utf8');
    schrijfSchil(map, bron);
    expect(readFileSync(join(map, 'sw-lijst.json'), 'utf8')).toBe(lijst1);
    expect(readFileSync(join(map, 'sw.js'), 'utf8')).toBe(sw1);
  });

  it('zet de bouw in de worker, en die is gelijk aan die in de lijst', () => {
    const { map, bron } = maakDist(EXPORT);
    const lijst = schrijfSchil(map, bron);
    expect(lijst.bouw).toMatch(/^[0-9a-f]{16}$/);
    expect(readFileSync(join(map, 'sw.js'), 'utf8')).toBe(`var BOUW = '${lijst.bouw}';\n`);
  });

  it('een ander bestand geeft een andere bouw; een map erbij niet', () => {
    const a = maakDist(EXPORT);
    const b = maakDist({ ...EXPORT, '_expo/static/js/web/entry-abc.js': 'app v2' });
    const c = maakDist({ ...EXPORT, '_expo/static/js/web/entry-abc.js.map': '{"anders":1}' });
    const bouwA = schrijfSchil(a.map, a.bron).bouw;
    expect(schrijfSchil(b.map, b.bron).bouw).not.toBe(bouwA);
    expect(schrijfSchil(c.map, c.bron).bouw).toBe(bouwA);
  });

  it('een gewijzigde afbeelding geeft een andere bouw, ook al toetst de worker haar som niet (QS8-1003)', () => {
    const a = maakDist(EXPORT);
    const b = maakDist({ ...EXPORT, 'icon-192.png': 'png v2' });
    expect(schrijfSchil(b.map, b.bron).bouw).not.toBe(schrijfSchil(a.map, a.bron).bouw);
  });

  it('een lege afbeelding, of een van meer dan de halve grens, stopt de bouw', () => {
    const leeg = maakDist({ ...EXPORT, 'icon-192.png': '' });
    expect(() => schrijfSchil(leeg.map, leeg.bron)).toThrow(/icon-192\.png is 0 bytes/);
    const groot = maakDist({ ...EXPORT, 'icon-192.png': 'x'.repeat(BEELD_GRENS / 2 + 1) });
    expect(() => schrijfSchil(groot.map, groot.bron)).toThrow(/icon-192\.png is \d+ bytes/);
    const net = maakDist({ ...EXPORT, 'icon-192.png': 'x'.repeat(BEELD_GRENS / 2) });
    expect(schrijfSchil(net.map, net.bron).bestanden).toContain('/icon-192.png');
  });

  it('een bestandsnaam die de browser codeert, stopt de bouw: de worker zou de lijst weigeren', () => {
    const { map, bron } = maakDist({ ...EXPORT, 'assets/een beeld.png': 'png' });
    expect(() => schrijfSchil(map, bron)).toThrow(/een beeld\.png heeft een teken/);
  });

  it('een sjabloon zonder of met twee plaatshouders gooit, en schrijft dan niets', () => {
    expect(() => swMetBouw('var BOUW = "x";', 'abc')).toThrow(/precies één keer/);
    expect(() => swMetBouw(`${PLAATSHOUDER}${PLAATSHOUDER}`, 'abc')).toThrow(/precies één keer/);
  });

  it('weigert een map zonder index.html', () => {
    const { map, bron } = maakDist({ 'a.js': 'x' });
    expect(() => schrijfSchil(map, bron)).toThrow(/index\.html ontbreekt/);
  });

  // De naad met de live controle na de deploy: die leest de bouw uit de échte worker.
  it('de live controle vindt de bouw terug in het echte public/sw.js', () => {
    const echt = swMetBouw(readFileSync(join(import.meta.dirname, '..', '..', 'public', 'sw.js'), 'utf8'), 'abc123');
    const lijst = { versie: 1, bouw: 'abc123', bestanden: ['/index.html'], sommen: { '/index.html': 'x' } };
    expect(beoordeelSchil({ lijst, swTekst: echt, antwoorden: { '/index.html': { som: 'x', type: 'text/html', grootte: 1 } } })).toEqual([]);
  });
});
