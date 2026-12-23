import { describe, expect, it } from 'vitest';

import { maakQr, qrKandidaten, type QrMatrix } from './qr';
import { REFERENTIE } from './qr.referentie';

const LINK = 'https://goalbuddies.q-projects.tech/uitnodiging/ABCD1234EFGH';

const alsRijen = (m: QrMatrix) => m.map((r) => r.map((d) => (d ? '1' : '0')).join(''));

/** BCH-rest van een 15-bits formaatwoord; nul als het woord geldig is. */
function formaatGeldig(woord: number): boolean {
  let rest = woord ^ 0x5412;
  for (let i = 14; i >= 10; i -= 1) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
  return rest === 0;
}

function leesFormaat(m: QrMatrix): number {
  const n = m.length;
  let woord = 0;
  for (let i = 0; i < 15; i += 1) {
    const y = i < 6 ? i : i < 8 ? i + 1 : n - 15 + i;
    woord |= (m[y]?.[8] ? 1 : 0) << i;
  }
  return woord;
}

describe('maakQr — tegen een onafhankelijke referentie', () => {
  for (const [naam, ref] of Object.entries(REFERENTIE)) {
    it(`levert de modules van de referentie (${naam})`, () => {
      const kandidaten = qrKandidaten(ref.tekst) ?? [];
      // De referentie kiest het masker met een eigen strafregel; elke decoder leest elk masker. Dat het
      // *gegevensdeel, de foutcorrectie en de formaatbits* kloppen blijkt uit een exacte treffer op één masker.
      expect(kandidaten.map(alsRijen)).toContainEqual([...ref.rijen]);
      expect(kandidaten.map(alsRijen)).toContainEqual(alsRijen(maakQr(ref.tekst) as QrMatrix));
    });
  }
});

describe('maskers', () => {
  // De acht formules uit ISO 18004, hier los uitgeschreven: een tikfout in `qr.ts` mag niet meeverhuizen.
  const iso: ((x: number, y: number) => boolean)[] = [
    (x, y) => (y + x) % 2 === 0,
    (_x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (y + x) % 3 === 0,
    (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
    (x, y) => ((y * x) % 2) + ((y * x) % 3) === 0,
    (x, y) => (((y * x) % 2) + ((y * x) % 3)) % 2 === 0,
    (x, y) => (((y + x) % 2) + ((y * x) % 3)) % 2 === 0,
  ];

  it('elk masker keert precies de modules om waar zijn formule waar is', () => {
    const k = qrKandidaten(LINK) as readonly QrMatrix[];
    for (let m = 1; m < 8; m += 1) {
      // Alleen het gegevensdeel zonder uitlijnpatroon: x en y van 9 t/m 23 bij versie 4.
      for (let y = 9; y <= 23; y += 1) {
        for (let x = 9; x <= 23; x += 1) {
          const verschil = k[0]?.[y]?.[x] !== k[m]?.[y]?.[x];
          expect(verschil).toBe((iso[0]?.(x, y) ?? false) !== (iso[m]?.(x, y) ?? false));
        }
      }
    }
  });
});

describe('maakQr — vorm', () => {
  it('kiest versie 4 voor een gewone uitnodigingslink en geeft een vierkant', () => {
    const m = maakQr(LINK) as QrMatrix;
    expect(m.length).toBe(17 + 4 * 4);
    expect(m.every((r) => r.length === m.length)).toBe(true);
  });

  it('zet de drie zoekers, de timing en de vaste donkere module', () => {
    const m = maakQr(LINK) as QrMatrix;
    const n = m.length;
    for (const [x0, y0] of [[0, 0], [n - 7, 0], [0, n - 7]] as const) {
      expect(m[y0]?.[x0]).toBe(true);
      expect(m[y0 + 3]?.[x0 + 3]).toBe(true);
      expect(m[y0 + 1]?.[x0 + 1]).toBe(false);
    }
    for (let i = 8; i < n - 8; i += 1) expect(m[6]?.[i]).toBe(i % 2 === 0);
    expect(m[n - 8]?.[8]).toBe(true);
  });

  it('draagt een geldig formaatwoord voor niveau M, voor elk masker', () => {
    for (const kandidaat of qrKandidaten(LINK) ?? []) {
      const woord = leesFormaat(kandidaat);
      expect(formaatGeldig(woord)).toBe(true);
      expect(((woord ^ 0x5412) >> 13) & 3).toBe(0); // 00 = niveau M
    }
  });

  it('draagt versie-informatie vanaf versie 7', () => {
    const m = maakQr(REFERENTIE.lang.tekst) as QrMatrix;
    const versie = (m.length - 17) / 4;
    expect(versie).toBeGreaterThanOrEqual(7);
    let woord = 0;
    for (let i = 0; i < 18; i += 1) woord |= (m[Math.floor(i / 3)]?.[(i % 3) + m.length - 11] ? 1 : 0) << i;
    expect(woord >> 12).toBe(versie);
  });

  it('geeft null als de tekst niet in versie 10 past, en kapt nooit af', () => {
    expect(maakQr('a'.repeat(213))).not.toBeNull();
    expect(maakQr('a'.repeat(214))).toBeNull();
    expect(maakQr('€'.repeat(72))).toBeNull(); // 216 bytes
  });
});
