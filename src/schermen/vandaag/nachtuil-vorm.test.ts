import { describe, expect, it, vi } from 'vitest';

import type { Weekdoel } from '@/modules/goals';
import { nachtuilVenster, type UserClock } from '@/shared/time';
import { utcFromZoned } from '@/shared/time/zoned';

import { nachtuilVraag, type NachtuilInvoer } from './nachtuil-vorm';

// De barrel trekt react-native mee; de regels die hier nodig zijn staan in dit pure bestand.
vi.mock('@/modules/goals', () => import('@/modules/goals/schemas'));

/**
 * Welke weekdoelen in de nachtuilvraag komen — QS8-930. Twee weekstarts, twee
 * tijdzones, en rond middernacht en 08:00.
 */

const AMS = 'Europe/Amsterdam';
const LA = 'America/Los_Angeles';
const amsMaandag: UserClock = { weekStartDay: 1, tz: AMS };
const laZondag: UserClock = { weekStartDay: 0, tz: LA };

function weekdoel(id: string, start: string, extra: Partial<Weekdoel> = {}): Weekdoel {
  return {
    id,
    cycle_start_date: start,
    status: 'todo',
    floor_days: null,
    ceiling_days: 5,
    title: `Doel ${id}`,
    ...extra,
  } as Weekdoel;
}

/** Een lokale wandklok in december 2026. 21-12-2026 is een maandag. */
function utcFromZonedVoorTest(tz: string, dag: number, uur: number, minuut = 0): Date {
  return utcFromZoned(tz, 2026, 12, dag, uur, minuut);
}

function invoer(p: Partial<NachtuilInvoer> & Pick<NachtuilInvoer, 'venster'>): NachtuilInvoer {
  return {
    weekdoelen: [],
    afgevinktGisteren: new Set(),
    dagenInDieWeek: new Map(),
    weg: false,
    geladen: true,
    geopend: false,
    ...p,
  };
}

// Dinsdag 22-12-2026, 07:00 in Amsterdam: gisteren is maandag, dezelfde week.
const dinsdagVroeg = nachtuilVenster(amsMaandag, utcFromZonedVoorTest(AMS, 22, 7));
// Maandag 21-12-2026, 00:30 in Amsterdam: gisteren is zondag, de vorige week.
const maandagNacht = nachtuilVenster(amsMaandag, utcFromZonedVoorTest(AMS, 21, 0, 30));
// Zondag 20-12-2026, 07:59 in Los Angeles met weekstart zondag: vorige week.
const laZondagVroeg = nachtuilVenster(laZondag, utcFromZonedVoorTest(LA, 20, 7, 59));

describe('nachtuilVraag — wanneer de vraag komt', () => {
  it('vraagt naar gisteren als er gisteren niets is afgevinkt', () => {
    const v = nachtuilVraag(invoer({ venster: dinsdagVroeg, weekdoelen: [weekdoel('a', '2026-12-21')] }));
    expect(v?.soort).toBe('gisteren');
    expect(v?.gisteren).toBe('2026-12-21');
    expect(v?.afvinkbaar.map((w) => w.id)).toEqual(['a']);
  });

  it('zwijgt vanaf 08:00', () => {
    const om8 = nachtuilVenster(amsMaandag, utcFromZonedVoorTest(AMS, 22, 8));
    expect(nachtuilVraag(invoer({ venster: om8, weekdoelen: [weekdoel('a', '2026-12-21')] }))).toBeNull();
  });

  it('zwijgt als er gisteren al iets is afgevinkt, bij welk doel ook', () => {
    const v = nachtuilVraag(
      invoer({
        venster: dinsdagVroeg,
        weekdoelen: [weekdoel('a', '2026-12-21'), weekdoel('b', '2026-12-21')],
        afgevinktGisteren: new Set(['b']),
      }),
    );
    expect(v).toBeNull();
  });

  it('blijft staan nadat er in de vraag zelf is afgevinkt', () => {
    const v = nachtuilVraag(
      invoer({
        venster: dinsdagVroeg,
        weekdoelen: [weekdoel('a', '2026-12-21'), weekdoel('b', '2026-12-21')],
        afgevinktGisteren: new Set(['b']),
        geopend: true,
      }),
    );
    expect(v?.afvinkbaar.map((w) => w.id)).toEqual(['a', 'b']);
  });

  it('zwijgt na "Nee", zolang laden of afgevinkt onbekend is', () => {
    const doelen = [weekdoel('a', '2026-12-21')];
    expect(nachtuilVraag(invoer({ venster: dinsdagVroeg, weekdoelen: doelen, weg: true }))).toBeNull();
    expect(nachtuilVraag(invoer({ venster: dinsdagVroeg, weekdoelen: doelen, geladen: false }))).toBeNull();
    expect(
      nachtuilVraag(invoer({ venster: dinsdagVroeg, weekdoelen: doelen, afgevinktGisteren: null })),
    ).toBeNull();
  });
});

describe('nachtuilVraag — welke weekdoelen', () => {
  it('alleen weekdoelen uit de week van gisteren', () => {
    const v = nachtuilVraag(
      invoer({
        venster: maandagNacht,
        weekdoelen: [weekdoel('oud', '2026-12-14'), weekdoel('nieuw', '2026-12-21')],
      }),
    );
    expect(v?.afvinkbaar.map((w) => w.id)).toEqual(['oud']);
  });

  it('niet een weekdoel dat al ingediend, gesloten of vol is', () => {
    const v = nachtuilVraag(
      invoer({
        venster: dinsdagVroeg,
        weekdoelen: [
          { ...weekdoel('ingediend', '2026-12-21'), status: 'pending' },
          { ...weekdoel('vol', '2026-12-21'), ceiling_days: 1 },
        ],
        dagenInDieWeek: new Map([['vol', ['2026-12-20']]]),
      }),
    );
    expect(v).toBeNull();
  });

  it('een vloer zonder plafond telt dagen: afvinkbaar tot de week vol is, nooit "af te ronden" (QS8-991)', () => {
    const vloer = { ...weekdoel('v', '2026-12-14'), floor_days: 3, ceiling_days: null };
    const met = (aantal: number) =>
      nachtuilVraag(
        invoer({
          venster: maandagNacht,
          weekdoelen: [vloer],
          dagenInDieWeek: new Map([['v', Array.from({ length: aantal }, (_, i) => `2026-12-${14 + i}`)]]),
        }),
      );
    expect(met(0)?.afvinkbaar.map((w) => w.id)).toEqual(['v']);
    expect(met(0)?.afTeRonden).toEqual([]);
    expect(met(5)?.afvinkbaar.map((w) => w.id)).toEqual(['v']);
    expect(met(7)).toBeNull();
  });

  it('een weekdoel zonder ritme komt alleen net na het weekeinde', () => {
    const zonder = { ...weekdoel('w', '2026-12-21'), ceiling_days: null };
    expect(nachtuilVraag(invoer({ venster: dinsdagVroeg, weekdoelen: [zonder] }))).toBeNull();

    const vorig = { ...weekdoel('w', '2026-12-14'), ceiling_days: null };
    const v = nachtuilVraag(invoer({ venster: maandagNacht, weekdoelen: [vorig] }));
    expect(v?.soort).toBe('vorige_week');
    expect(v?.afTeRonden.map((w) => w.id)).toEqual(['w']);
    expect(v?.afvinkbaar).toEqual([]);
  });

  it('een andere weekstart en tijdzone: Los Angeles, zondagochtend', () => {
    const v = nachtuilVraag(
      invoer({
        venster: laZondagVroeg,
        weekdoelen: [weekdoel('r', '2026-12-13'), { ...weekdoel('w', '2026-12-13'), ceiling_days: null }],
      }),
    );
    expect(v?.gisteren).toBe('2026-12-19');
    expect(v?.soort).toBe('gisteren');
    expect(v?.afvinkbaar.map((w) => w.id)).toEqual(['r']);
    expect(v?.afTeRonden.map((w) => w.id)).toEqual(['w']);
  });
});
