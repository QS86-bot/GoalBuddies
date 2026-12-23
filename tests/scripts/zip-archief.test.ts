/**
 * Het deployarchief, op Linux gemaakt en teruggelezen — QS8-1032.
 *
 * ⚠️ **De belofte is die van het oude PowerShell-pad**, `Compress-Archive -Path
 *    'dist\*'`: elk bestand onder `dist/` staat in het archief op zijn pad
 *    relatief aan `dist/`, dotfiles inbegrepen, een lege map als eigen ingang, en
 *    geen bovenliggende map. Dat is de verwachting hieronder, en die komt uit een
 *    eigen `readdirSync(..., { recursive: true })` en niet uit
 *    `ingangenOnder()` — anders toetst de test de wandeling met zichzelf.
 *
 * ⚠️ **De lezer staat in dit bestand en importeert niets uit `zip-archief.mjs`.**
 *    Hij leest de centrale map, volgt elke ingang naar zijn lokale kop, pakt uit
 *    met `inflateRawSync()` en controleert de CRC. Een archief dat alleen klopt
 *    volgens de schrijver, is hier rood.
 *
 * ⚠️ Waar `unzip` op de machine staat, leest die het archief ook: een tweede,
 *    onafhankelijke lezer. Op Windows ontbreekt hij en wordt die ene toets
 *    overgeslagen; de eigen lezer draait overal.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { pakIn } from '../../scripts/deploy-web.mjs';
import { zipVanMap } from '../../scripts/zip-archief.mjs';

type Ingang = { naam: string; inhoud: Buffer };

/** Leest een zip-archief terug via de centrale map (APPNOTE §4.3.12 en §4.3.16). */
function leesZip(zip: Buffer): Ingang[] {
  const eind = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eind < 0) throw new Error('geen eindrecord');
  const aantal = zip.readUInt16LE(eind + 10);
  let p = zip.readUInt32LE(eind + 16);
  const uit: Ingang[] = [];
  for (let n = 0; n < aantal; n += 1) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error(`geen centrale ingang op ${p}`);
    const methode = zip.readUInt16LE(p + 10);
    const crc = zip.readUInt32LE(p + 16);
    const ingepakt = zip.readUInt32LE(p + 20);
    const rauw = zip.readUInt32LE(p + 24);
    const naamLengte = zip.readUInt16LE(p + 28);
    const extraLengte = zip.readUInt16LE(p + 30);
    const commentaarLengte = zip.readUInt16LE(p + 32);
    const lokaal = zip.readUInt32LE(p + 42);
    const naam = zip.subarray(p + 46, p + 46 + naamLengte).toString('utf8');

    if (zip.readUInt32LE(lokaal) !== 0x04034b50) throw new Error(`geen lokale kop voor ${naam}`);
    const lokaleNaam = zip.subarray(lokaal + 30, lokaal + 30 + zip.readUInt16LE(lokaal + 26)).toString('utf8');
    if (lokaleNaam !== naam) throw new Error(`lokale naam ${lokaleNaam} ≠ ${naam}`);
    const start = lokaal + 30 + zip.readUInt16LE(lokaal + 26) + zip.readUInt16LE(lokaal + 28);
    const data = zip.subarray(start, start + ingepakt);
    const inhoud = methode === 8 ? inflateRawSync(data) : Buffer.from(data);
    if (methode !== 0 && methode !== 8) throw new Error(`onbekende methode ${methode}`);
    if (inhoud.length !== rauw) throw new Error(`${naam}: lengte ${inhoud.length} ≠ ${rauw}`);
    if ((crc32(inhoud) >>> 0) !== crc) throw new Error(`${naam}: CRC klopt niet`);

    uit.push({ naam, inhoud });
    p += 46 + naamLengte + extraLengte + commentaarLengte;
  }
  return uit;
}

/** Een `dist/` met de vormen die het echte er ook in heeft, plus de randen. */
function maakDist(): string {
  const dist = mkdtempSync(join(tmpdir(), 'zip-archief-'));
  const schrijf = (pad: string, inhoud: string | Buffer) => {
    mkdirSync(join(dist, pad, '..'), { recursive: true });
    writeFileSync(join(dist, pad), inhoud);
  };
  schrijf('.htaccess', 'RewriteEngine On\n');
  schrijf('index.html', '<!doctype html><title>GoalBuddies</title>');
  schrijf('sw.js', 'self.addEventListener("push", () => {});');
  schrijf('sw-lijst.json', '["/index.html"]');
  schrijf('_expo/static/js/web/entry-abc.js', 'const a = 1;\n'.repeat(5000));
  // Willekeurige bytes: deflate maakt dat niet kleiner, dus deze ingang wordt opgeslagen.
  schrijf('assets/beeld.png', Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 2654435761) % 251)));
  schrijf('assets/naam met spatie €.txt', 'é');
  schrijf('assets/.verborgen/diep.txt', 'x');
  schrijf('leeg.txt', '');
  mkdirSync(join(dist, 'lege-map'));
  return dist;
}

/** Wat `Compress-Archive -Path 'dist\*'` had ingepakt: elk bestand, en elke lege map met een `/`. */
function verwachtVan(dist: string): Map<string, Buffer | null> {
  const uit = new Map<string, Buffer | null>();
  for (const relatief of readdirSync(dist, { recursive: true }) as string[]) {
    const pad = join(dist, relatief);
    const naam = relatief.split(/[\\/]/).join('/');
    if (!statSync(pad).isDirectory()) uit.set(naam, readFileSync(pad));
    else if (readdirSync(pad).length === 0) uit.set(`${naam}/`, null);
  }
  return uit;
}

function vergelijk(dist: string, zip: Buffer) {
  const gelezen = leesZip(zip);
  const verwacht = verwachtVan(dist);
  const namen = gelezen.map((i) => i.naam);

  expect([...namen].sort()).toEqual([...verwacht.keys()].sort());
  expect(new Set(namen).size).toBe(namen.length);
  for (const ingang of gelezen) {
    const bytes = verwacht.get(ingang.naam);
    if (bytes === null) expect(ingang.inhoud.length).toBe(0);
    else expect(ingang.inhoud.equals(bytes!)).toBe(true);
  }
  return namen;
}

describe('zipVanMap() — het archief is dist/ zoals het PowerShell-pad het inpakte', () => {
  it('bevat elk bestand op zijn pad, met dezelfde bytes, en niets anders', () => {
    const dist = maakDist();
    vergelijk(dist, zipVanMap(dist));
  });

  it('zet .htaccess, index.html, sw.js en sw-lijst.json op het hoogste niveau', () => {
    const dist = maakDist();
    const namen = leesZip(zipVanMap(dist)).map((i) => i.naam);
    for (const naam of ['.htaccess', 'index.html', 'sw.js', 'sw-lijst.json']) expect(namen).toContain(naam);
  });

  it('heeft geen bovenliggende map, geen absoluut pad en geen backslash', () => {
    const dist = maakDist();
    const mapnaam = dist.split(/[\\/]/).pop()!;
    for (const { naam } of leesZip(zipVanMap(dist))) {
      expect(naam.startsWith('/')).toBe(false);
      expect(naam).not.toContain('\\');
      expect(naam.split('/')).not.toContain('..');
      expect(naam.split('/')[0]).not.toBe(mapnaam);
      expect(naam.startsWith('dist/')).toBe(false);
    }
  });

  it('pakt in én slaat op, en schrijft een lege map als eigen ingang', () => {
    const dist = maakDist();
    const zip = zipVanMap(dist);
    const methodes = new Set<number>();
    let p = zip.readUInt32LE(zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) + 16);
    while (zip.readUInt32LE(p) === 0x02014b50) {
      methodes.add(zip.readUInt16LE(p + 10));
      p += 46 + zip.readUInt16LE(p + 28) + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
    }
    expect([...methodes].sort()).toEqual([0, 8]);
    expect(leesZip(zip).map((i) => i.naam)).toContain('lege-map/');
  });

  it.skipIf(spawnSync('unzip', ['-v']).status !== 0)('wordt ook door unzip gelezen, met dezelfde namen', () => {
    const dist = maakDist();
    const archief = join(mkdtempSync(join(tmpdir(), 'zip-unzip-')), 'a.zip');
    writeFileSync(archief, zipVanMap(dist));
    const toets = spawnSync('unzip', ['-tq', archief], { encoding: 'utf8' });
    expect(toets.status, toets.stdout + toets.stderr).toBe(0);
    const lijst = spawnSync('unzip', ['-Z1', archief], { encoding: 'utf8' });
    expect(lijst.stdout.trim().split('\n').sort()).toEqual([...verwachtVan(dist).keys()].sort());
  });
});

describe('pakIn() — de naad met de deploy', () => {
  it('schrijft goalbuddies.zip met de inhoud van de map, zonder extern programma', () => {
    const dist = maakDist();
    const archief = pakIn(dist);
    expect(archief.endsWith('goalbuddies.zip')).toBe(true);
    vergelijk(dist, readFileSync(archief));
  });

  it('roept geen powershell, zip of tar meer aan', () => {
    const bron = readFileSync(join(__dirname, '../../scripts/deploy-web.mjs'), 'utf8');
    const lichaam = bron.slice(bron.indexOf('export function pakIn('), bron.indexOf('async function upload('));
    expect(lichaam).toContain('zipVanMap(');
    expect(lichaam).not.toMatch(/spawn|exec|powershell|Compress-Archive/i);
  });
});
