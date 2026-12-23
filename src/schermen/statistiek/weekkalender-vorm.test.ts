import { describe, expect, it } from 'vitest';

import { userCycle, userCycleOn, type UserClock } from '@/shared/time';

import { eersteWeek } from './periode-vorm';
import { weekkalender, type Bescherming, type Weekcel } from './weekkalender-vorm';

/** De beschermde week op je eigen kalender — QS8-936. 'Nu' is woensdag 2026-11-18 12:00 UTC. */
const NU = new Date('2026-11-18T12:00:00Z');
const maandag: UserClock = { weekStartDay: 1, tz: 'Europe/Amsterdam' };
const zondag: UserClock = { weekStartDay: 0, tz: 'Europe/Amsterdam' };

const PAUZE: Bescherming = {
  pauzes: [{ starts_cycle: '2026-11-02', ends_cycle: '2026-11-09' }],
  passen: [],
};

function kalender(klok: UserClock, voltooid: string[], bescherming: Bescherming, nu: Date = NU): readonly Weekcel[] {
  const huidige = userCycle(klok, nu);
  const eerste = eersteWeek('30', klok, nu);
  if (eerste === null) throw new Error('30 dagen heeft een begin');
  return weekkalender(klok, eerste, huidige, voltooid, bescherming);
}

const staten = (cellen: readonly Weekcel[], staat: string) => cellen.filter((c) => c.staat === staat).map((c) => c.start);

describe('beschermde weken', () => {
  it('een adempauze over twee weken geeft precies die twee cellen een beschermde staat', () => {
    const cellen = kalender(maandag, [], PAUZE);
    expect(staten(cellen, 'beschermd')).toEqual(['2026-11-02', '2026-11-09']);
    expect(cellen.find((c) => c.start === '2026-11-16')?.staat).toBe('rustig');
  });

  it('een verbruikte weekpas beschermt zijn week', () => {
    const cellen = kalender(maandag, [], { pauzes: [], passen: [{ cycle_start_date: '2026-10-26' }] });
    expect(staten(cellen, 'beschermd')).toEqual(['2026-10-26']);
  });

  it('een voltooiing gaat voor: een week met iets ingediend is actief en nooit beschermd', () => {
    const cellen = kalender(maandag, ['2026-11-02'], PAUZE);
    expect(cellen.find((c) => c.start === '2026-11-02')?.staat).toBe('actief');
    expect(staten(cellen, 'beschermd')).toEqual(['2026-11-09']);
  });

  it('bij een andere week-start valt dezelfde pauze op het raster van die gebruiker (domeinregel 1)', () => {
    const cellen = kalender(zondag, [], PAUZE);
    expect(staten(cellen, 'beschermd')).toEqual(['2026-11-01', '2026-11-08']);
  });

  it('een pas en een pauze over dezelfde week geven één beschermde cel', () => {
    const cellen = kalender(maandag, [], { ...PAUZE, passen: [{ cycle_start_date: '2026-11-02' }] });
    expect(staten(cellen, 'beschermd')).toEqual(['2026-11-02', '2026-11-09']);
    expect(cellen.filter((c) => c.start === '2026-11-02')).toHaveLength(1);
  });

  it('rekent de week in de tijdzone van de gebruiker, niet in UTC (domeinregel 2)', () => {
    // 2026-11-16 is een maandag; in Auckland (UTC+13) is NU al dinsdag 19-11 01:00.
    const auckland: UserClock = { weekStartDay: 1, tz: 'Pacific/Auckland' };
    const nu = new Date('2026-11-18T12:00:00Z');
    const cellen = kalender(auckland, [], { pauzes: [], passen: [{ cycle_start_date: '2026-11-16' }] }, nu);
    const verwacht = userCycleOn(auckland, '2026-11-16')?.startDate;
    expect(staten(cellen, 'beschermd')).toEqual([verwacht]);
  });

  it('een omgekeerde pauze of een datum buiten het raster geeft niets beschermds', () => {
    const cellen = kalender(maandag, [], { pauzes: [{ starts_cycle: '2026-11-09', ends_cycle: '2026-11-02' }], passen: [] });
    expect(staten(cellen, 'beschermd')).toEqual([]);
  });

  it('kent geen gemist-staat: elke cel is actief, beschermd of rustig en draagt niets anders', () => {
    for (const cel of kalender(maandag, ['2026-11-09'], PAUZE)) {
      expect(Object.keys(cel).sort()).toEqual(['isHuidig', 'staat', 'start']);
      expect(['actief', 'beschermd', 'rustig']).toContain(cel.staat);
    }
  });
});
