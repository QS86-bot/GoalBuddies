import { describe, expect, it } from 'vitest';

import { closableUserCycle } from './cycle';
import { NACHTUIL_TOT_UUR, nachtuilVenster } from './nachtuil';
import { GRACE_HOURS, type UserClock, type Weekday } from './types';
import { utcFromZoned } from './zoned';

/**
 * De nachtuilmarge — QS8-930. Rond middernacht en rond 08:00, in twee
 * tijdzones en met twee weekstarts.
 */

const AMS = 'Europe/Amsterdam';
const LA = 'America/Los_Angeles';

const amsMaandag: UserClock = { weekStartDay: 1, tz: AMS };
const amsZondag: UserClock = { weekStartDay: 0, tz: AMS };
const laZondag: UserClock = { weekStartDay: 0, tz: LA };
const laMaandag: UserClock = { weekStartDay: 1, tz: LA };

/** Een lokale wandklok als moment. 21-12-2026 is een maandag. */
function lokaal(tz: string, d: number, u: number, m = 0, maand = 12): Date {
  return utcFromZoned(tz, 2026, maand, d, u, m);
}

describe('nachtuilVenster — rond 08:00', () => {
  it('07:59 lokaal is nog het venster, en gisteren is de dag ervoor', () => {
    const v = nachtuilVenster(amsMaandag, lokaal(AMS, 22, 7, 59)); // dinsdag
    expect(v?.gisteren).toBe('2026-12-21');
    expect(v?.vorigeCyclus).toBe(false);
  });

  it('om 08:00 lokaal is het venster dicht', () => {
    expect(nachtuilVenster(amsMaandag, lokaal(AMS, 22, 8, 0))).toBeNull();
    expect(nachtuilVenster(laZondag, lokaal(LA, 22, 8, 0))).toBeNull();
  });

  it('het venster volgt de wandklok van de gebruiker, niet UTC', () => {
    // Eén moment: 07:30 in Los Angeles is 16:30 in Amsterdam.
    const at = lokaal(LA, 22, 7, 30);
    expect(nachtuilVenster(laZondag, at)?.gisteren).toBe('2026-12-21');
    expect(nachtuilVenster({ weekStartDay: 0, tz: AMS }, at)).toBeNull();
  });
});

describe('nachtuilVenster — rond middernacht', () => {
  it('23:59 is nog geen nachtuil: dan is het gewoon vandaag', () => {
    expect(nachtuilVenster(amsMaandag, lokaal(AMS, 20, 23, 59))).toBeNull();
  });

  it('00:01 op de eerste dag van de week vraagt naar de vorige week', () => {
    const v = nachtuilVenster(amsMaandag, lokaal(AMS, 21, 0, 1)); // maandag
    expect(v?.gisteren).toBe('2026-12-20');
    expect(v?.vorigeCyclus).toBe(true);
    expect(v?.cyclusVanGisteren.startDate).toBe('2026-12-14');
  });

  it('dezelfde maandagochtend is midden in de week voor wie op zondag begint', () => {
    const v = nachtuilVenster(amsZondag, lokaal(AMS, 21, 7, 0));
    expect(v?.gisteren).toBe('2026-12-20');
    expect(v?.vorigeCyclus).toBe(false);
    expect(v?.cyclusVanGisteren.startDate).toBe('2026-12-20');
  });

  it('in Los Angeles met weekstart zondag is zondag 00:30 net na het weekeinde', () => {
    const v = nachtuilVenster(laZondag, lokaal(LA, 20, 0, 30));
    expect(v?.gisteren).toBe('2026-12-19');
    expect(v?.vorigeCyclus).toBe(true);
    expect(v?.cyclusVanGisteren.startDate).toBe('2026-12-13');
  });

  it('één UTC-moment, twee gebruikers, twee antwoorden', () => {
    const at = new Date('2026-12-21T07:30:00Z'); // 08:30 Amsterdam, 23:30 zondag LA
    expect(nachtuilVenster(amsMaandag, at)).toBeNull();
    expect(nachtuilVenster(laMaandag, at)).toBeNull();
    const vroeg = new Date('2026-12-21T06:30:00Z'); // 07:30 Amsterdam, 22:30 zondag LA
    expect(nachtuilVenster(amsMaandag, vroeg)?.vorigeCyclus).toBe(true);
    expect(nachtuilVenster(laMaandag, vroeg)).toBeNull();
  });
});

describe('nachtuilVenster — de nacht van de zomertijdwissel', () => {
  it('Amsterdam, 29-03-2026: 07:59 zomertijd is nog het venster', () => {
    const v = nachtuilVenster(amsMaandag, utcFromZoned(AMS, 2026, 3, 29, 7, 59));
    expect(v?.gisteren).toBe('2026-03-28');
    expect(nachtuilVenster(amsMaandag, utcFromZoned(AMS, 2026, 3, 29, 8, 0))).toBeNull();
  });

  it('Los Angeles, 08-03-2026: gisteren is zaterdag, ook om 01:30', () => {
    expect(nachtuilVenster(laZondag, utcFromZoned(LA, 2026, 3, 8, 1, 30))?.gisteren).toBe('2026-03-07');
    expect(nachtuilVenster(laZondag, utcFromZoned(LA, 2026, 3, 8, 7, 59))?.vorigeCyclus).toBe(true);
  });
});

/**
 * ⚠️ **De naad.** De vraag vinkt gisteren af op het weekdoel van gisterens week.
 *    Is dat de vorige week, dan moet die nog open zijn, en dat is hij alleen
 *    binnen de coulance: `closableUserCycle()` is precies de week die de rollover
 *    nog niet gesloten heeft. Breekt deze test, dan vraagt de app naar een week die
 *    al dicht is.
 */
describe('nachtuilVenster ↔ closableUserCycle', () => {
  it('de coulance is ruimer dan het venster', () => {
    expect(GRACE_HOURS).toBeGreaterThan(NACHTUIL_TOT_UUR + 1);
  });

  const klokken: readonly UserClock[] = [AMS, LA].flatMap((tz) =>
    ([0, 1] as Weekday[]).map((weekStartDay) => ({ tz, weekStartDay })),
  );

  it.each(klokken)('gisterens week is de afsluitbare week ($tz, start $weekStartDay)', (klok) => {
    for (let dag = 14; dag <= 27; dag += 1) {
      for (let uur = 0; uur < NACHTUIL_TOT_UUR; uur += 1) {
        const at = lokaal(klok.tz, dag, uur, 30);
        const v = nachtuilVenster(klok, at);
        expect(v?.cyclusVanGisteren.startDate).toBe(closableUserCycle(klok, at).startDate);
      }
    }
  });
});
