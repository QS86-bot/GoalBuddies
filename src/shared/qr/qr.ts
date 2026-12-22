/**
 * Een QR-code als matrix — QS8-931.
 *
 * ⚠️ **Waarom dit een eigen bestand is en geen dependency.** De deelkaart heeft één ding nodig: een korte https-link als
 *    QR. Dat is byte-modus, één foutcorrectieniveau en een handvol versies; een bibliotheek brengt daar kleurmodi,
 *    kanji, ASCII-uitvoer en een eigen canvas-pad bij die we nooit aanroepen, en dependency's toevoegen is hier een
 *    afweging met een beslisdocument (`docs/decisions/2026-12-21-de-qr-code-is-eigen-code.md`). De matrix is
 *    bit-voor-bit gelijk aan die van `qrcode-generator` voor dezelfde invoer (zie de vingerafdrukken in de test).
 *
 * Alleen **niveau M**, versie 1 t/m 10 (tot 213 bytes). Past de invoer niet, dan geeft `maakQr()` `null` en toont de
 * kaart geen code: een afgekapte link is erger dan geen link.
 */

export type QrMatrix = readonly (readonly boolean[])[];

interface Opbouw {
  readonly totaal: number;
  readonly ecPerBlok: number;
  /** [aantal, datacodewoorden per blok] per groep. */
  readonly groepen: readonly (readonly [number, number])[];
  readonly uitlijning: readonly number[];
}

/** Niveau M, versie 1..10 (index 0 = versie 1). */
const OPBOUW: readonly Opbouw[] = [
  { totaal: 26, ecPerBlok: 10, groepen: [[1, 16]], uitlijning: [] },
  { totaal: 44, ecPerBlok: 16, groepen: [[1, 28]], uitlijning: [6, 18] },
  { totaal: 70, ecPerBlok: 26, groepen: [[1, 44]], uitlijning: [6, 22] },
  { totaal: 100, ecPerBlok: 18, groepen: [[2, 32]], uitlijning: [6, 26] },
  { totaal: 134, ecPerBlok: 24, groepen: [[2, 43]], uitlijning: [6, 30] },
  { totaal: 172, ecPerBlok: 16, groepen: [[4, 27]], uitlijning: [6, 34] },
  { totaal: 196, ecPerBlok: 18, groepen: [[4, 31]], uitlijning: [6, 22, 38] },
  { totaal: 242, ecPerBlok: 22, groepen: [[2, 38], [2, 39]], uitlijning: [6, 24, 42] },
  { totaal: 292, ecPerBlok: 22, groepen: [[3, 36], [2, 37]], uitlijning: [6, 26, 46] },
  { totaal: 346, ecPerBlok: 26, groepen: [[4, 43], [1, 44]], uitlijning: [6, 28, 50] },
];

const MAX_VERSIE = OPBOUW.length;

function dataCapaciteit(versie: number): number {
  const o = OPBOUW[versie - 1];
  return o === undefined ? 0 : o.groepen.reduce((som, [n, d]) => som + n * d, 0);
}

// --- Reed-Solomon over GF(256), polynoom 0x11d -------------------------------------------------------------------

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255] ?? 0;
})();

function vermenigvuldig(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : (EXP[(LOG[a] ?? 0) + (LOG[b] ?? 0)] ?? 0);
}

function generator(graad: number): number[] {
  let poly = [1];
  for (let i = 0; i < graad; i += 1) {
    const volgende = new Array<number>(poly.length + 1).fill(0);
    poly.forEach((coef, j) => {
      volgende[j] = (volgende[j] ?? 0) ^ coef;
      volgende[j + 1] = (volgende[j + 1] ?? 0) ^ vermenigvuldig(coef, EXP[i] ?? 0);
    });
    poly = volgende;
  }
  return poly;
}

function foutcorrectie(data: readonly number[], aantal: number): number[] {
  const gen = generator(aantal);
  const rest = [...data, ...new Array<number>(aantal).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const factor = rest[i] ?? 0;
    if (factor === 0) continue;
    gen.forEach((coef, j) => {
      rest[i + j] = (rest[i + j] ?? 0) ^ vermenigvuldig(coef, factor);
    });
  }
  return rest.slice(data.length);
}

// --- Gegevens naar codewoorden ------------------------------------------------------------------------------------

function kiesVersie(lengte: number): number | null {
  for (let v = 1; v <= MAX_VERSIE; v += 1) {
    const tellerBits = v < 10 ? 8 : 16;
    if (4 + tellerBits + lengte * 8 <= dataCapaciteit(v) * 8) return v;
  }
  return null;
}

function bitsVan(bytes: Uint8Array, versie: number, capaciteit: number): number[] {
  const bits: number[] = [];
  const zet = (waarde: number, lengte: number) => {
    for (let i = lengte - 1; i >= 0; i -= 1) bits.push((waarde >> i) & 1);
  };
  zet(0b0100, 4);
  zet(bytes.length, versie < 10 ? 8 : 16);
  bytes.forEach((b) => zet(b, 8));
  zet(0, Math.min(4, capaciteit * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  for (let pad = 0xec; bits.length < capaciteit * 8; pad = pad === 0xec ? 0x11 : 0xec) zet(pad, 8);
  return bits;
}

function codewoorden(bits: readonly number[], o: Opbouw): number[] {
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const blokken: number[][] = [];
  let pos = 0;
  o.groepen.forEach(([aantal, lengte]) => {
    for (let i = 0; i < aantal; i += 1) {
      blokken.push(data.slice(pos, pos + lengte));
      pos += lengte;
    }
  });
  const ec = blokken.map((blok) => foutcorrectie(blok, o.ecPerBlok));
  const uit: number[] = [];
  const langste = Math.max(...blokken.map((b) => b.length));
  for (let i = 0; i < langste; i += 1) blokken.forEach((b) => b[i] !== undefined && uit.push(b[i] ?? 0));
  for (let i = 0; i < o.ecPerBlok; i += 1) ec.forEach((e) => uit.push(e[i] ?? 0));
  return uit;
}

// --- De matrix ----------------------------------------------------------------------------------------------------

interface Raster {
  readonly n: number;
  readonly waarde: boolean[][];
  readonly vast: boolean[][];
}

function nieuwRaster(n: number): Raster {
  const maak = () => Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  return { n, waarde: maak(), vast: maak() };
}

function zet(r: Raster, x: number, y: number, donker: boolean): void {
  if (x < 0 || y < 0 || x >= r.n || y >= r.n) return;
  (r.waarde[y] as boolean[])[x] = donker;
  (r.vast[y] as boolean[])[x] = true;
}

function zoeker(r: Raster, cx: number, cy: number): void {
  for (let dy = -4; dy <= 4; dy += 1) {
    for (let dx = -4; dx <= 4; dx += 1) {
      const afstand = Math.max(Math.abs(dx), Math.abs(dy));
      zet(r, cx + dx, cy + dy, afstand !== 2 && afstand !== 4);
    }
  }
}

function uitlijning(r: Raster, cx: number, cy: number): void {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) zet(r, cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
}

function bch(waarde: number, poly: number, polyBits: number): number {
  let rest = waarde << (polyBits - 1);
  const bovenste = (x: number) => 31 - Math.clz32(x);
  while (bovenste(rest) >= polyBits - 1 && rest !== 0) rest ^= poly << (bovenste(rest) - (polyBits - 1));
  return rest;
}

function formaatBits(masker: number): number {
  const data = (0b00 << 3) | masker; // niveau M
  return ((data << 10) | bch(data, 0x537, 11)) ^ 0x5412;
}

function versieBits(versie: number): number {
  return (versie << 12) | bch(versie, 0x1f25, 13);
}

function patronen(r: Raster, versie: number, o: Opbouw): void {
  const n = r.n;
  zoeker(r, 3, 3);
  zoeker(r, n - 4, 3);
  zoeker(r, 3, n - 4);
  const pos = o.uitlijning;
  pos.forEach((cy, i) =>
    pos.forEach((cx, j) => {
      const opZoeker = (i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0);
      if (!opZoeker) uitlijning(r, cx, cy);
    }),
  );
  for (let i = 8; i < n - 8; i += 1) {
    zet(r, i, 6, i % 2 === 0);
    zet(r, 6, i, i % 2 === 0);
  }
  zet(r, 8, n - 8, true); // de vaste donkere module
  if (versie >= 7) {
    const bits = versieBits(versie);
    for (let i = 0; i < 18; i += 1) {
      const d = ((bits >> i) & 1) === 1;
      zet(r, Math.floor(i / 3), (i % 3) + n - 11, d);
      zet(r, (i % 3) + n - 11, Math.floor(i / 3), d);
    }
  }
}

function reserveerFormaat(r: Raster): void {
  const n = r.n;
  for (let i = 0; i < 9; i += 1) {
    if (!(r.vast[8] as boolean[])[i]) zet(r, i, 8, false);
    if (!(r.vast[i] as boolean[])[8]) zet(r, 8, i, false);
  }
  for (let i = 0; i < 8; i += 1) {
    zet(r, n - 1 - i, 8, false);
    if (i < 7) zet(r, 8, n - 1 - i, false);
  }
  zet(r, 8, n - 8, true);
}

function plaatsData(r: Raster, woorden: readonly number[]): void {
  const bits: boolean[] = [];
  woorden.forEach((w) => {
    for (let i = 7; i >= 0; i -= 1) bits.push(((w >> i) & 1) === 1);
  });
  let idx = 0;
  const vul = (x: number, y: number) => {
    if ((r.vast[y] as boolean[])[x]) return;
    (r.waarde[y] as boolean[])[x] = bits[idx] ?? false;
    idx += 1;
  };
  let omhoog = true;
  for (let x = r.n - 1; x > 0; x -= 2) {
    if (x === 6) x -= 1;
    for (let k = 0; k < r.n; k += 1) {
      const y = omhoog ? r.n - 1 - k : k;
      vul(x, y);
      vul(x - 1, y);
    }
    omhoog = !omhoog;
  }
}

const MASKERS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function metMasker(r: Raster, masker: number): boolean[][] {
  const regel = MASKERS[masker] as (x: number, y: number) => boolean;
  const uit = r.waarde.map((rij, y) => rij.map((d, x) => (r.vast[y]?.[x] ? d : d !== regel(x, y))));
  const bits = formaatBits(masker);
  const n = r.n;
  const zetUit = (x: number, y: number, d: boolean) => {
    (uit[y] as boolean[])[x] = d;
  };
  for (let i = 0; i < 15; i += 1) {
    const d = ((bits >> i) & 1) === 1;
    zetUit(8, i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, d);
    zetUit(i < 8 ? n - 1 - i : i < 9 ? 15 - i : 14 - i, 8, d);
  }
  zetUit(8, n - 8, true);
  return uit;
}

function looplengtes(n: number, lees: (a: number, b: number) => boolean): number {
  let score = 0;
  for (let a = 0; a < n; a += 1) {
    let lengte = 1;
    for (let b = 1; b < n; b += 1) {
      lengte = lees(a, b) === lees(a, b - 1) ? lengte + 1 : 1;
      if (lengte === 5) score += 3;
      else if (lengte > 5) score += 1;
    }
  }
  return score;
}

function blokken(m: QrMatrix): number {
  let score = 0;
  for (let y = 0; y < m.length - 1; y += 1) {
    for (let x = 0; x < m.length - 1; x += 1) {
      const d = m[y]?.[x];
      if (d === m[y]?.[x + 1] && d === m[y + 1]?.[x] && d === m[y + 1]?.[x + 1]) score += 3;
    }
  }
  return score;
}

function zoekerachtig(m: QrMatrix): number {
  const n = m.length;
  const patroon = [true, false, true, true, true, false, true, false, false, false, false];
  const spiegel = [...patroon].reverse();
  const komtVoor = (lees: (i: number) => boolean, p: readonly boolean[]) => p.every((d, i) => lees(i) === d);
  let score = 0;
  for (let a = 0; a < n; a += 1) {
    for (let b = 0; b <= n - 11; b += 1) {
      for (const p of [patroon, spiegel]) {
        score += komtVoor((i) => m[a]?.[b + i] ?? false, p) ? 40 : 0;
        score += komtVoor((i) => m[b + i]?.[a] ?? false, p) ? 40 : 0;
      }
    }
  }
  return score;
}

function straf(m: QrMatrix): number {
  const n = m.length;
  const donker = m.reduce((som, rij) => som + rij.filter(Boolean).length, 0);
  return (
    looplengtes(n, (a, b) => m[a]?.[b] ?? false) +
    looplengtes(n, (a, b) => m[b]?.[a] ?? false) +
    blokken(m) +
    zoekerachtig(m) +
    Math.floor(Math.abs((donker * 100) / (n * n) - 50) / 5) * 10
  );
}

/** Alle acht gemaskeerde varianten, of `null` als de tekst niet past. Los te toetsen; `maakQr()` kiest de beste. */
export function qrKandidaten(tekst: string): readonly QrMatrix[] | null {
  const bytes = new TextEncoder().encode(tekst);
  const versie = kiesVersie(bytes.length);
  if (versie === null) return null;
  const o = OPBOUW[versie - 1] as Opbouw;
  const r = nieuwRaster(17 + 4 * versie);
  patronen(r, versie, o);
  reserveerFormaat(r);
  plaatsData(r, codewoorden(bitsVan(bytes, versie, dataCapaciteit(versie)), o));
  return MASKERS.map((_, masker) => metMasker(r, masker));
}

/**
 * De QR-matrix voor een tekst (UTF-8, byte-modus, niveau M), of `null` als de tekst niet in versie 10 past.
 * `true` is een donkere module. De stille rand van vier modules zit er niet in; die zet de tekenaar.
 */
export function maakQr(tekst: string): QrMatrix | null {
  const kandidaten = qrKandidaten(tekst);
  if (kandidaten === null) return null;
  let beste = kandidaten[0] as QrMatrix;
  let besteScore = Infinity;
  for (const kandidaat of kandidaten) {
    const s = straf(kandidaat);
    if (s < besteScore) {
      besteScore = s;
      beste = kandidaat;
    }
  }
  return beste;
}
