/**
 * Een zip-archief van een map, in gewoon Node — QS8-1032.
 *
 * `pakIn()` in `scripts/deploy-web.mjs` riep hiervoor `powershell
 * Compress-Archive` aan, en dat bestaat alleen op Windows. 📏 Op 23-12-2026 viel
 * `npm run deploy:droog` in een cloudsessie daarop om met *"Inpakken mislukte:
 * undefined"*, na een groene build en secret-scan. Dit bestand vervangt dat door
 * één pad dat op elk platform hetzelfde doet, zonder dependency: `node:zlib`
 * levert `deflateRawSync()` en `crc32()`, en de rest is het ZIP-formaat zelf
 * (APPNOTE 6.3, §4.3 — lokale kop, data, centrale map, eindrecord).
 *
 * ⚠️ **De belofte is die van het oude pad: wat er in `dist/` staat, staat in het
 *    archief, op dezelfde plek.** Concreet: elk bestand, ook een dotfile als
 *    `.htaccess`; paden relatief aan de map, dus géén bovenliggende map (dat deed
 *    `dist\*` in plaats van `dist`); en een lege map als eigen ingang, zoals
 *    `Compress-Archive` die ook schrijft. `tests/scripts/zip-archief.test.ts`
 *    toetst dat met een eigen lezer, die niets uit dit bestand importeert.
 *
 * ⚠️ **Scheidingsteken `/`, altijd.** Windows PowerShell 5.1 schreef `\`, wat
 *    de ZIP-specificatie verbiedt (§4.4.17.1) en wat Hostinger desondanks
 *    uitpakte. `/` is de vorm die elke uitpakker leest; een pad wordt daarom
 *    nooit met `path.sep` gebouwd.
 *
 * ⚠️ **Geen ZIP64.** Boven 65.535 ingangen of 4 GiB werpt dit in plaats van een
 *    stil kapot archief te schrijven. 📏 De bundel telde op 23-12-2026 82
 *    bestanden en een paar MB.
 */
import { Buffer } from 'node:buffer';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const MAX_INGANGEN = 0xffff;
const MAX_GROOTTE = 0xffffffff;

/** Bit 11: de naam is UTF-8 (APPNOTE §4.4.4). Een bestandsnaam mag een emoji dragen. */
const VLAG_UTF8 = 0x0800;
const OPGESLAGEN = 0;
const GEDEFLATED = 8;
/** "Version needed to extract" 2.0: deflate en mappen. */
const VERSIE = 20;

/**
 * Elke ingang onder `map`, gesorteerd, als pad met `/` relatief aan `map`.
 * Een map verschijnt alleen als ingang (met een `/` erachter) als hij leeg is.
 *
 * @param {string} map
 * @returns {{ naam: string, pad: string, isMap: boolean }[]}
 */
export function ingangenOnder(map) {
  const uit = [];
  const loop = (absoluut, relatief) => {
    const kinderen = readdirSync(absoluut, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
    if (kinderen.length === 0 && relatief !== '') {
      uit.push({ naam: `${relatief}/`, pad: absoluut, isMap: true });
    }
    for (const kind of kinderen) {
      const pad = join(absoluut, kind.name);
      const naam = relatief === '' ? kind.name : `${relatief}/${kind.name}`;
      if (statSync(pad).isDirectory()) loop(pad, naam);
      else uit.push({ naam, pad, isMap: false });
    }
  };
  loop(map, '');
  return uit;
}

/** Tijd en datum in het MS-DOS-formaat dat een zip-kop draagt, in lokale tijd. */
function dosTijd(datum) {
  const jaar = Math.max(datum.getFullYear(), 1980);
  return {
    tijd: (datum.getHours() << 11) | (datum.getMinutes() << 5) | Math.floor(datum.getSeconds() / 2),
    datum: ((jaar - 1980) << 9) | ((datum.getMonth() + 1) << 5) | datum.getDate(),
  };
}

/** Gegevens van één ingang: de bytes zoals ze in het archief komen, en de kopvelden. */
function bereid(ingang) {
  const naam = Buffer.from(ingang.naam, 'utf8');
  const { tijd, datum } = dosTijd(statSync(ingang.pad).mtime);
  if (ingang.isMap) {
    return { naam, tijd, datum, methode: OPGESLAGEN, crc: 0, rauw: 0, data: Buffer.alloc(0), extern: 0x10 };
  }
  const inhoud = readFileSync(ingang.pad);
  if (inhoud.length > MAX_GROOTTE) throw new Error(`${ingang.naam} is groter dan 4 GiB; ZIP64 wordt niet geschreven.`);
  const ingepakt = deflateRawSync(inhoud);
  const kleiner = ingepakt.length < inhoud.length;
  return {
    naam,
    tijd,
    datum,
    methode: kleiner ? GEDEFLATED : OPGESLAGEN,
    crc: crc32(inhoud),
    rauw: inhoud.length,
    data: kleiner ? ingepakt : inhoud,
    extern: 0,
  };
}

/** De vaste velden die de lokale kop en de centrale ingang delen, vanaf "version needed". */
function gedeeldeVelden(i) {
  const b = Buffer.alloc(26);
  b.writeUInt16LE(VERSIE, 0);
  b.writeUInt16LE(VLAG_UTF8, 2);
  b.writeUInt16LE(i.methode, 4);
  b.writeUInt16LE(i.tijd, 6);
  b.writeUInt16LE(i.datum, 8);
  b.writeUInt32LE(i.crc >>> 0, 10);
  b.writeUInt32LE(i.data.length, 14);
  b.writeUInt32LE(i.rauw, 18);
  b.writeUInt16LE(i.naam.length, 22);
  b.writeUInt16LE(0, 24); // extra veld
  return b;
}

function lokaleKop(i) {
  const handtekening = Buffer.alloc(4);
  handtekening.writeUInt32LE(0x04034b50, 0);
  return Buffer.concat([handtekening, gedeeldeVelden(i), i.naam]);
}

function centraleIngang(i, positie) {
  const kop = Buffer.alloc(6);
  kop.writeUInt32LE(0x02014b50, 0);
  kop.writeUInt16LE(VERSIE, 4); // version made by: MS-DOS, 2.0
  const staart = Buffer.alloc(14);
  staart.writeUInt16LE(0, 0); // commentaarlengte
  staart.writeUInt16LE(0, 2); // schijfnummer
  staart.writeUInt16LE(0, 4); // interne attributen
  staart.writeUInt32LE(i.extern, 6);
  staart.writeUInt32LE(positie, 10);
  return Buffer.concat([kop, gedeeldeVelden(i), staart, i.naam]);
}

function eindrecord(aantal, grootte, positie) {
  const b = Buffer.alloc(22);
  b.writeUInt32LE(0x06054b50, 0);
  b.writeUInt16LE(aantal, 8);
  b.writeUInt16LE(aantal, 10);
  b.writeUInt32LE(grootte, 12);
  b.writeUInt32LE(positie, 16);
  return b;
}

/**
 * Het zip-archief van alles onder `map`, als Buffer.
 *
 * @param {string} map
 * @returns {Buffer}
 */
export function zipVanMap(map) {
  const ingangen = ingangenOnder(map);
  if (ingangen.length > MAX_INGANGEN) throw new Error(`${ingangen.length} ingangen; ZIP64 wordt niet geschreven.`);

  const delen = [];
  const centraal = [];
  let positie = 0;
  for (const ingang of ingangen) {
    const i = bereid(ingang);
    const kop = lokaleKop(i);
    centraal.push(centraleIngang(i, positie));
    delen.push(kop, i.data);
    positie += kop.length + i.data.length;
  }

  const centraleMap = Buffer.concat(centraal);
  if (positie + centraleMap.length > MAX_GROOTTE) throw new Error('Het archief wordt groter dan 4 GiB; ZIP64 wordt niet geschreven.');
  return Buffer.concat([...delen, centraleMap, eindrecord(ingangen.length, centraleMap.length, positie)]);
}
