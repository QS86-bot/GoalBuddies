import { describe, expect, it } from 'vitest';

import { dagenTot, toonKlokDatum, type IsoDate, type TimeZone } from '../../shared/time';
import { afhandellabel } from './afhandellabel';

const AMS = 'Europe/Amsterdam';
const AKL = 'Pacific/Auckland';
const DATUM = '2026-12-23' as IsoDate;

/** Een moment waarop het in `tz` op `dag` de wandklok `tijd` is; offset in de string. */
const moment = (dag: string, tijd: string, offset: string): Date =>
  new Date(`${dag}T${tijd}:00${offset}`);

describe('dagenTot', () => {
  const ZONES: [TimeZone, string][] = [
    [AMS, '+01:00'],
    [AKL, '+13:00'],
  ];

  it.each(ZONES)('wisselt in %s precies op lokale middernacht', (tz, offset) => {
    expect(dagenTot(DATUM, tz, moment('2026-12-22', '23:59', offset))).toBe(1);
    expect(dagenTot(DATUM, tz, moment('2026-12-23', '00:01', offset))).toBe(0);
    expect(dagenTot(DATUM, tz, moment('2026-12-23', '23:59', offset))).toBe(0);
    expect(dagenTot(DATUM, tz, moment('2026-12-24', '00:01', offset))).toBe(-1);
  });

  it('telt hele dagen over een zomertijdwissel heen', () => {
    // 29-03-2026 gaat de klok in Amsterdam vooruit: die dag duurt 23 uur.
    const voor = moment('2026-03-28', '23:30', '+01:00');
    expect(dagenTot('2026-03-29' as IsoDate, AMS, voor)).toBe(1);
    expect(dagenTot('2026-03-30' as IsoDate, AMS, voor)).toBe(2);
  });
});

describe('afhandellabel', () => {
  const open = { done_at: null, afhandeldatum: DATUM };
  const op = (dagenEerder: number): Date =>
    moment(`2026-12-${23 - dagenEerder}`, '12:00', '+01:00');

  it('geeft bij elk verschil in dagen het juiste label', () => {
    expect(afhandellabel(open, AMS, op(4))).toEqual({ soort: 'over', dagen: 4, waarschuwing: false });
    expect(afhandellabel(open, AMS, op(3))).toEqual({ soort: 'over', dagen: 3, waarschuwing: true });
    expect(afhandellabel(open, AMS, op(2))).toEqual({ soort: 'over', dagen: 2, waarschuwing: true });
    expect(afhandellabel(open, AMS, op(1))).toEqual({ soort: 'morgen', waarschuwing: true });
    expect(afhandellabel(open, AMS, op(0))).toEqual({ soort: 'vandaag', waarschuwing: true });
    expect(afhandellabel(open, AMS, op(-1))).toEqual({ soort: 'te_laat' });
  });

  it.each([
    [AMS, '+01:00'],
    [AKL, '+13:00'],
  ])('wisselt in %s op middernacht van morgen naar vandaag naar te laat', (tz, offset) => {
    const soort = (dag: string, tijd: string) =>
      afhandellabel(open, tz, moment(dag, tijd, offset))?.soort;
    expect(soort('2026-12-22', '23:59')).toBe('morgen');
    expect(soort('2026-12-23', '00:01')).toBe('vandaag');
    expect(soort('2026-12-23', '23:59')).toBe('vandaag');
    expect(soort('2026-12-24', '00:01')).toBe('te_laat');
  });

  it('noemt een afgevinkte taak klaar, ook met een verstreken datum en zonder tijdzone', () => {
    const klaar = { done_at: '2026-12-23T23:30:00+00:00', afhandeldatum: '2026-01-01' };
    expect(afhandellabel(klaar, AMS, op(-1))).toEqual({ soort: 'klaar', moment: klaar.done_at });
    expect(afhandellabel(klaar, null)).toEqual({ soort: 'klaar', moment: klaar.done_at });
  });

  it('toont een done_at van 23:30 UTC in Auckland als de volgende dag', () => {
    const label = afhandellabel(
      { done_at: '2026-12-23T23:30:00+00:00', afhandeldatum: null },
      AKL,
    );
    if (label?.soort !== 'klaar') throw new Error('verwachtte klaar');
    expect(toonKlokDatum(label.moment, AKL, 'nl-NL')).toBe('24-12-2026');
  });

  it('geeft niets zonder datum, zonder tijdzone of bij een onleesbare datum', () => {
    expect(afhandellabel({ done_at: null, afhandeldatum: null }, AMS)).toBeNull();
    expect(afhandellabel(open, null)).toBeNull();
    expect(afhandellabel(open, undefined)).toBeNull();
    expect(afhandellabel({ done_at: null, afhandeldatum: 'gisteren' }, AMS)).toBeNull();
  });
});
