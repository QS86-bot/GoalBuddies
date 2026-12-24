import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als `edge-tijd.test.ts`.
import {
  beoordeelAntwoorden,
  beoordeelManifest,
  beoordeelSchil,
  padVan,
} from '../../scripts/pwa-controle.mjs';
import { trekSchilNa } from '../../scripts/deploy-web.mjs';
import { BEELD_GRENS } from '../../scripts/sw-lijst.mjs';

/**
 * De ijking van `npm run pwa:controle`.
 *
 * ⚠️ **De netwerkhelft is hier alleen door deze test bewezen.** Deze werkplek kan
 *    `goalbuddies.q-projects.tech` niet bereiken — de agent-proxy geeft 403 op de
 *    CONNECT-tunnel — dus `beoordeelAntwoorden()` is nooit tegen de echte site
 *    gedraaid. Daarom staat hij als pure functie los van `fetch`: zo is elk geval
 *    hier te voeden, inclusief de gevallen die je op een goede dag nooit ziet.
 */

const MANIFEST = {
  id: '/',
  start_url: '/',
  scope: '/',
  icons: [{ src: '/icon-192.png' }],
};

describe('padVan — het onderscheid waar de hele bevinding om draait', () => {
  it('een subdomein met eigen documentroot levert geen pad op', () => {
    // ⚠️ `public_html/goalbuddies` is het pad op de schíjf; het adres is een
    //    subdomein. Dat verschil is precies wat de meting van 25-08 fout las.
    expect(padVan('https://goalbuddies.q-projects.tech')).toBe('');
    expect(padVan('https://goalbuddies.q-projects.tech/')).toBe('');
  });

  it('een app onder een pad levert dat pad op', () => {
    expect(padVan('https://q-projects.tech/goalbuddies')).toBe('/goalbuddies');
    expect(padVan('https://q-projects.tech/goalbuddies/')).toBe('/goalbuddies');
  });

  it('onzin is geen pad', () => {
    expect(padVan('niet-een-url')).toBeNull();
  });
});

describe('wat de controle moet vinden', () => {
  it('een manifest in de root terwijl de app onder een pad draait', () => {
    // Dit is de bevinding zelf, in zijn oorspronkelijke vorm.
    const fouten = beoordeelManifest({
      manifest: MANIFEST,
      appUrl: 'https://q-projects.tech/goalbuddies',
    });

    expect(fouten).toHaveLength(4); // start_url, scope, id en het icoon
    expect(fouten.join(' ')).toContain('/goalbuddies/');
  });

  it('een ontbrekende sleutel', () => {
    const fouten = beoordeelManifest({
      manifest: { start_url: '/', scope: '/' },
      appUrl: 'https://goalbuddies.q-projects.tech',
    });

    expect(fouten).toEqual(['`id` ontbreekt in het manifest.']);
  });

  it('een absoluut icoon buiten de scope', () => {
    const fouten = beoordeelManifest({
      manifest: { ...MANIFEST, id: '/app/', start_url: '/app/', scope: '/app/', icons: [{ src: '/icon.png' }] },
      appUrl: 'https://q-projects.tech/app',
    });

    expect(fouten).toEqual(['icoon "/icon.png" is absoluut en valt buiten "/app/".']);
  });
});

describe('wat hij met rust moet laten', () => {
  it('de stand van vandaag: root-manifest op een eigen subdomein', () => {
    expect(
      beoordeelManifest({ manifest: MANIFEST, appUrl: 'https://goalbuddies.q-projects.tech' }),
    ).toEqual([]);
  });

  it('een app onder een pad met een manifest dat meeverhuisd is', () => {
    const fouten = beoordeelManifest({
      manifest: {
        id: '/goalbuddies/',
        start_url: '/goalbuddies/',
        scope: '/goalbuddies/',
        icons: [{ src: '/goalbuddies/icon-192.png' }, { src: 'icon-512.png' }],
      },
      appUrl: 'https://q-projects.tech/goalbuddies',
    });

    expect(fouten).toEqual([]);
  });
});

describe('wat de server na een deploy moet zeggen', () => {
  const goed = [
    { pad: '/manifest.json', status: 200, contentType: 'application/manifest+json' },
    { pad: '/sw.js', status: 200, contentType: 'application/javascript; charset=utf-8' },
    // QS8-916: zonder de lijst installeert de worker de app-schil niet.
    { pad: '/sw-lijst.json', status: 200, contentType: 'application/json' },
    // QS8-1063: het beeld van het linkvoorbeeld.
    { pad: '/linkvoorbeeld.png', status: 200, contentType: 'image/png' },
  ];

  it('elk pad 200 met het juiste type is goed', () => {
    expect(beoordeelAntwoorden(goed)).toEqual([]);
  });

  it('een 404 op de servicewormer', () => {
    const fouten = beoordeelAntwoorden([goed[0]!, { pad: '/sw.js', status: 404 }, goed[2]!, goed[3]!]);

    expect(fouten).toEqual(['/sw.js gaf 404 in plaats van 200.']);
  });

  it('een 200 met het verkeerde content-type', () => {
    // ⚠️ Dit is het geval waar de hele netwerkcontrole voor bestaat. Apache
    //    serveert een onbekende extensie als octet-stream, de browser weigert de
    //    registratie, en er gaat niets zichtbaars stuk behalve de meldingen.
    const fouten = beoordeelAntwoorden([
      goed[0]!,
      { pad: '/sw.js', status: 200, contentType: 'application/octet-stream' },
      goed[2]!,
      goed[3]!,
    ]);

    expect(fouten).toHaveLength(1);
    expect(fouten[0]).toContain('octet-stream');
  });

  it('een pad dat helemaal niet opgevraagd is, telt als fout', () => {
    // Anders bewijst een lege lijst "alles goed", en dat is de vorm van een
    // controle die nul meldt omdat hij nergens keek.
    expect(beoordeelAntwoorden([])).toHaveLength(4);
  });

  it('een lijst die de SPA-terugval als HTML gaf, telt als fout', () => {
    const fouten = beoordeelAntwoorden([goed[0]!, goed[1]!, { pad: '/sw-lijst.json', status: 200, contentType: 'text/html' }, goed[3]!]);
    expect(fouten).toHaveLength(1);
    expect(fouten[0]).toContain('/sw-lijst.json');
  });
});

/**
 * `beoordeelSchil()` — QS8-916, security-review M1: de live schil zoals de worker hem installeert.
 *
 * De beeldtak (QS8-1003) is op 23-12-2026 geijkt; zie het beslisdocument van die datum.
 *
 * IJking (14-12-2026), per grendel met de hand gebroken in `scripts/pwa-controle.mjs`:
 *   bouwtoets weg        → "een sw.js van een andere bouw" rood
 *   somtoets weg         → "een bestand dat live anders is" rood
 *   `null`-tak weg       → "een bestand dat geen 200 gaf" rood
 */
describe('beoordeelSchil', () => {
  const bestanden = ['/index.html', '/a.js', '/icon-192.png'];
  const lijst = { versie: 1, bouw: 'abc', bestanden, sommen: { '/index.html': 'x1', '/a.js': 'x2', '/icon-192.png': 'x3' } };
  const sw = "const NOODSCHAKELAAR = false;\nconst BOUW = 'abc';\n";
  const goed = {
    '/index.html': { som: 'x1', type: 'text/html', grootte: 10 },
    '/a.js': { som: 'x2', type: 'text/javascript', grootte: 10 },
    '/icon-192.png': { som: 'x3', type: 'image/png', grootte: 10 },
  };

  it('alles gelijk is goed', () => {
    expect(beoordeelSchil({ lijst, swTekst: sw, antwoorden: goed })).toEqual([]);
  });

  it('een sw.js van een andere bouw', () => {
    const fouten = beoordeelSchil({ lijst, swTekst: "const BOUW = 'oud';", antwoorden: goed });
    expect(fouten).toHaveLength(1);
    expect(fouten[0]).toContain('oud');
  });

  it('een bestand dat live anders is (cache van de host)', () => {
    const antwoorden = { ...goed, '/a.js': { ...goed['/a.js'], som: 'anders' } };
    expect(beoordeelSchil({ lijst, swTekst: sw, antwoorden })).toEqual([
      '/a.js is live een ander bestand dan de lijst noemt (cache van de host?).',
    ]);
  });

  it('een bestand dat geen 200 gaf, of niet opgevraagd is', () => {
    expect(beoordeelSchil({ lijst, swTekst: sw, antwoorden: { '/index.html': null, '/icon-192.png': null } })).toEqual([
      '/index.html gaf geen 200.',
      '/a.js is niet opgevraagd.',
      '/icon-192.png gaf geen 200.',
    ]);
  });

  it('een door de CDN hercodeerde afbeelding is geen fout, ook niet als WebP (QS8-1003)', () => {
    for (const type of ['image/png', 'image/webp']) {
      const antwoorden = { ...goed, '/icon-192.png': { som: 'anders', type, grootte: 1104 } };
      expect(beoordeelSchil({ lijst, swTekst: sw, antwoorden })).toEqual([]);
    }
  });

  it.each([
    ['HTML', { type: 'text/html', grootte: 10 }],
    ['zonder type', { type: null, grootte: 10 }],
    ['leeg', { type: 'image/png', grootte: 0 }],
    ['boven de grens', { type: 'image/png', grootte: BEELD_GRENS + 1 }],
  ])('een afbeelding die %s is, is wel een fout', (_naam, vorm) => {
    const antwoorden = { ...goed, '/icon-192.png': { som: 'x3', ...vorm } };
    const fouten = beoordeelSchil({ lijst, swTekst: sw, antwoorden });
    expect(fouten).toHaveLength(1);
    expect(fouten[0]).toContain('/icon-192.png');
  });

  it('HTML met de juiste som maar een ander type is een fout: de worker weigert dat ook', () => {
    const antwoorden = { ...goed, '/index.html': { ...goed['/index.html'], type: 'text/plain' } };
    expect(beoordeelSchil({ lijst, swTekst: sw, antwoorden })).toHaveLength(1);
  });

  it.each([
    ['versie 2', { ...lijst, versie: 2 }],
    ['zonder index.html', { ...lijst, bestanden: ['/a.js'] }],
    ['een pad dat ergens anders uitkomt', { ...lijst, bestanden: [...bestanden, '/assets/../b.png'] }],
  ])('een lijst met %s is een fout', (_naam, anders) => {
    const antwoorden = { ...goed, '/assets/../b.png': goed['/icon-192.png'] };
    expect(beoordeelSchil({ lijst: anders, swTekst: sw, antwoorden })).toEqual([expect.stringContaining('een vorm die de worker weigert')]);
  });

  it('geen lijst is één fout, geen stilte', () => {
    expect(beoordeelSchil({ lijst: null, swTekst: sw, antwoorden: {} })).toHaveLength(1);
  });
});

/** De naad: ophalen én oordelen, zoals de deploy het na het live zetten doet (QS8-1003). */
describe('trekSchilNa: de nameting van de deploy', () => {
  const som = (t: string) => createHash('sha256').update(t).digest('hex');
  const EXPORT: Record<string, readonly [string, string]> = {
    '/index.html': ['<!doctype html>', 'text/html'],
    '/_expo/static/js/web/entry-abc.js': ['app', 'text/javascript'],
    '/_expo/static/css/a.css': ['body{}', 'text/css'],
    '/badge-72.png': ['PNG', 'image/png'],
  };
  const lijst = {
    versie: 1,
    bouw: 'abc',
    bestanden: Object.keys(EXPORT),
    sommen: Object.fromEntries(Object.entries(EXPORT).map(([p, [t]]) => [p, som(t)])),
  };
  const live = (wijziging: Record<string, readonly [string, string]>) => async (pad: string) => {
    if (pad === '/sw-lijst.json') return new Response(JSON.stringify(lijst));
    if (pad === '/sw.js') return new Response("const BOUW = 'abc';\n");
    const b = wijziging[pad] ?? EXPORT[pad];
    return b ? new Response(b[0], { headers: { 'content-type': b[1] } }) : new Response('weg', { status: 404 });
  };

  it('groen op een herschreven PNG, en hij noemt hem', async () => {
    const r = await trekSchilNa(live({ '/badge-72.png': ['PNG met eXIf', 'image/png'] }));
    expect(r.fouten).toEqual([]);
    expect(r.hercodeerd).toEqual(['/badge-72.png']);
  });

  it.each(['/index.html', '/_expo/static/js/web/entry-abc.js', '/_expo/static/css/a.css'])('rood op een gewijzigd %s', async (pad) => {
    const r = await trekSchilNa(live({ [pad]: ['anders', EXPORT[pad]![1]] }));
    expect(r.fouten).toEqual([`${pad} is live een ander bestand dan de lijst noemt (cache van de host?).`]);
  });

  it('rood op een PNG die geen 200 geeft, ook als het antwoord een afbeelding is', async () => {
    const haal = live({});
    const r = await trekSchilNa(async (pad: string) =>
      pad === '/badge-72.png' ? new Response('PNG', { status: 404, headers: { 'content-type': 'image/png' } }) : haal(pad),
    );
    expect(r.fouten).toEqual(['/badge-72.png gaf geen 200.']);
  });

  it('rood op een PNG die als HTML terugkomt', async () => {
    const r = await trekSchilNa(live({ '/badge-72.png': ['<!doctype html>', 'text/html'] }));
    expect(r.fouten).toHaveLength(1);
  });
});
