import { describe, expect, it, vi } from 'vitest';

import type { IsoDate } from '../../shared/time';
import { aftellingVan, uitdagingseinde, uitdagingsstarten } from './periods';

vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

/**
 * De aftelling van een uitdaging loopt op de klok van de groep — QS8-935, domeinregel 1.
 *
 * Twee huddledagen in elk geval, want met één dag blijft een aftelling die de weekstart van de lezer pakt ook groen.
 */
const TZ = 'Europe/Amsterdam';
const zondag = { huddle_day: 0, tz: TZ };
const woensdag = { huddle_day: 3, tz: TZ };
const vier = (start: string) => ({ starts_on: start, ends_on: uitdagingseinde(start as IsoDate, 4) });
const op = (dag: string, uur = '12:00') => new Date(`${dag}T${uur}:00Z`);

describe('de startkeuzes', () => {
  it('zijn de lopende en de volgende groepsperiode, per huddledag anders', () => {
    // Dinsdag 5 januari 2027.
    expect(uitdagingsstarten(zondag, op('2027-01-05'))).toEqual({ lopend: '2027-01-03', volgend: '2027-01-10' });
    expect(uitdagingsstarten(woensdag, op('2027-01-05'))).toEqual({ lopend: '2026-12-30', volgend: '2027-01-06' });
  });

  it('het einde is de laatste dag van de laatste periode', () => {
    expect(uitdagingseinde('2027-01-03' as IsoDate, 4)).toBe('2027-01-30');
    expect(uitdagingseinde('2027-01-06' as IsoDate, 13)).toBe('2027-04-06');
  });
});

describe('de aftelling', () => {
  it('geeft op hetzelfde moment een andere week bij een andere huddledag', () => {
    const moment = op('2027-01-12'); // dinsdag
    expect(aftellingVan(zondag, vier('2027-01-03'), moment)).toEqual({ fase: 'loopt', dagen: 19, week: 2, weken: 4 });
    expect(aftellingVan(woensdag, vier('2027-01-06'), moment)).toEqual({ fase: 'loopt', dagen: 22, week: 1, weken: 4 });
  });

  it('leest de week van de huddledag en niet van de startdatum: dezelfde uitdaging, dezelfde dag, twee groepen', () => {
    // ⚠️ Zonder dit geval overleeft een vaste huddledag in `aftellingVan()`: als start en huddledag samenvallen, geeft elke
    //    klok dezelfde week. Zo gemeten bij het ijken.
    const u = vier('2027-01-03');
    const week = (groep: typeof zondag) => {
      const a = aftellingVan(groep, u, op('2027-01-12'));
      return a?.fase === 'loopt' ? a.week : null;
    };
    expect(week(zondag)).toBe(2);
    expect(week(woensdag)).toBe(1);
  });

  it.each([
    [zondag, '2027-01-03', '2027-01-30', '2027-01-31'],
    [woensdag, '2027-01-06', '2027-02-02', '2027-02-03'],
  ] as const)('telt de eerste en de laatste dag mee en is de dag erna voorbij', (groep, eerste, laatste, erna) => {
    const u = vier(eerste);
    expect(aftellingVan(groep, u, op(eerste))).toEqual({ fase: 'loopt', dagen: 28, week: 1, weken: 4 });
    expect(aftellingVan(groep, u, op(laatste))).toEqual({ fase: 'loopt', dagen: 1, week: 4, weken: 4 });
    expect(aftellingVan(groep, u, op(erna))).toEqual({ fase: 'voorbij' });
  });

  it('telt af naar een uitdaging die nog moet beginnen', () => {
    expect(aftellingVan(woensdag, vier('2027-01-06'), op('2027-01-05'))).toEqual({ fase: 'gepland', dagen: 1 });
  });

  it('slaat om op middernacht van de groep en niet in UTC', () => {
    // 23:30 UTC op 30 januari is in Amsterdam al 31 januari.
    const u = vier('2027-01-03');
    expect(aftellingVan(zondag, u, op('2027-01-30', '22:30'))?.fase).toBe('loopt');
    expect(aftellingVan(zondag, u, op('2027-01-30', '23:30'))?.fase).toBe('voorbij');
    expect(aftellingVan({ ...zondag, tz: 'America/Los_Angeles' }, u, op('2027-01-30', '23:30'))?.fase).toBe('loopt');
  });

  it('zakt over de zomertijd heen precies één per dag', () => {
    const u = vier('2027-03-14');
    const dagen = ['2027-03-27', '2027-03-28', '2027-03-29'].map((d) => {
      const a = aftellingVan(zondag, u, op(d, '22:15')); // na 28-03 is dit 00:15 lokaal, dus een dag later
      return a?.fase === 'loopt' ? a.dagen : null;
    });
    expect(dagen).toEqual([15, 13, 12]);
    const middag = ['2027-03-27', '2027-03-28', '2027-03-29'].map((d) => {
      const a = aftellingVan(zondag, u, op(d));
      return a?.fase === 'loopt' ? a.dagen : null;
    });
    expect(middag).toEqual([15, 14, 13]);
  });

  it('blijft na een verzette huddledag tussen week 1 en de laatste week', () => {
    const u = vier('2027-01-03');
    for (let huddle = 0; huddle < 7; huddle += 1) {
      const weken: number[] = [];
      for (let d = 3; d <= 30; d += 1) {
        const a = aftellingVan({ huddle_day: huddle, tz: TZ }, u, op(`2027-01-${String(d).padStart(2, '0')}`));
        if (a?.fase !== 'loopt') throw new Error(`dag ${d} loopt niet`);
        weken.push(a.week);
      }
      expect(Math.min(...weken), `huddledag ${huddle}`).toBe(1);
      expect(weken.at(-1), `huddledag ${huddle}`).toBe(4);
      expect(weken, 'de week loopt nooit terug').toEqual([...weken].sort((x, y) => x - y));
    }
  });

  it('geeft geen aftelling en geen crash bij een onbekende zone of een kapotte datum', () => {
    expect(aftellingVan({ huddle_day: 0, tz: 'Mars/Olympus' }, vier('2027-01-03'), op('2027-01-05'))).toBeNull();
    expect(aftellingVan(zondag, { starts_on: 'x', ends_on: '2027-01-30' }, op('2027-01-05'))).toBeNull();
  });
});
