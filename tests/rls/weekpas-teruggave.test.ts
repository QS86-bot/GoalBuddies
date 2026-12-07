import { describe, expect, it } from 'vitest';

import { addDays, now, userCycle, type IsoDate, type Weekday } from '../../src/shared/time';

import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een adempauze op een week met een verbruikte weekpas geeft die pas terug — QS8-861 (deel 2 van
 * QS8-848, optie A, besluit Quinten 07-12-2026), migratie 0349.
 *
 * ⚠️⚠️ **De belofte is een eigenschap van de keten** (regel 18): rollover, weekpas achteraf
 *    (`zet_weekpas_achteraf_in()`), adempauze (`plan_adempauze()`) en de stand die het scherm leest
 *    (`weekpas_standen()`). Elk onderdeel klopte al; de pas raakte zoek op de naad tussen de
 *    adempauze en `week_pass_events`. Daarom draait elk geval de echte functies achter elkaar.
 *
 * ⚠️ **De klok van nu, en niet een vaste datum.** `plan_adempauze()` weigert een week vóór de laatst
 *    gesloten (`te_ver_terug`, 0330) op de kalender van de eigenaar en de echte datum. De gemiste
 *    week is dus de week vóór de lopende, uit `userCycle()` in `shared/time` (domeinregel 1).
 *
 * ⚠️ **Twee week-starts** (maandag en zondag), in Europe/Amsterdam.
 *
 * Alles draait in een transactie die terugrolt. Breek de grendels met de hand: zie per geval.
 */
const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'zet_weekpas_achteraf_in'",
  import.meta.url,
);

const TZ = 'Europe/Amsterdam';

/** Eigenaar en één doel met twee gehaalde weken en daarna de gemiste week, nog open. */
function opzet(startdag: Weekday, gemist: IsoDate, volgnummer: number): string {
  return `
    create temp table v (uid uuid, goal uuid);
    grant select on v to authenticated;
    insert into v (uid) values (shim_maak_gebruiker('wt-eig${volgnummer}@proef.test', 'Eig'));
    update profiles set tz = '${TZ}', week_start_day = ${startdag} where id = (select uid from v);
    insert into goals (owner_id, title, target_date)
      select uid, 'Teruggavedoel', current_date + 400 from v;
    update v set goal = (select id from goals where owner_id = (select uid from v) limit 1);
    insert into weekly_goals (goal_id, title, cycle_start_date, status)
      select goal, 'w1', date '${addDays(gemist, -14)}', 'approved' from v
      union all select goal, 'w2', date '${addDays(gemist, -7)}', 'approved' from v
      union all select goal, 'w3', date '${gemist}', 'todo' from v;
    delete from week_pass_events where user_id = (select uid from v);
  `;
}

/** Wat de rollover doet: de gemiste week sluiten met de lopende cyclus als grens, dan de reeks. */
const rollover = (grens: IsoDate): string => `
  select herbereken_reeks((select uid from v), d)
    from unnest((select geraakte_doelen from sluit_verstreken_weken_af((select uid from v), date '${grens}'))) d;
`;

const ALS_EIGENAAR = `
  select set_config('request.jwt.claims',
    json_build_object('sub', (select uid from v), 'role', 'authenticated')::text, true);
  set local role authenticated;
`;
const TERUG = 'reset role;';

const PAS = (week: string) => `
  insert into week_pass_events (user_id, goal_id, event, cycle_start_date)
    select uid, goal, 'earned', date '${week}' from v;
`;

/** Een regel die begint met `»`, gemeten als de eigenaar. */
const alsEigenaar = (expressie: string): string => `${ALS_EIGENAAR} select '»' || (${expressie}); ${TERUG}`;
const meet = (expressie: string): string => `select '»' || (${expressie});`;

const inzet = (gemist: IsoDate) =>
  alsEigenaar(`coalesce(zet_weekpas_achteraf_in((select goal from v), date '${gemist}') ->> 'reason', 'ok')`);
const adempauze = (gemist: IsoDate) =>
  alsEigenaar(
    `(select coalesce(r ->> 'reason', 'ok:' || (r ->> 'teruggegeven')) ` +
      `from (select plan_adempauze((select goal from v), date '${gemist}', date '${gemist}') as r) s)`,
  );
/** Voorraad en de laatst verbruikte week, zoals het scherm ze leest. */
const stand = alsEigenaar(
  "(select voorraad || '/' || coalesce(laatst_verbruikt::text, '-') from weekpas_standen(array[(select goal from v)]))",
);
const gebeurtenissen = meet(
  "(select coalesce(string_agg(event, ',' order by event), '') from week_pass_events where user_id = (select uid from v) and event in ('spent', 'returned'))",
);
const punten = meet("(select coalesce(sum(delta), 0)::text from points_ledger where user_id = (select uid from v))");

function uitkomsten(sql: string): string[] {
  return psql(`begin; ${sql} rollback;`)
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.startsWith('»'))
    .map((r) => r.slice(1));
}

describe.skipIf(!beschikbaar)('QS8-861 — een adempauze geeft een verbruikte weekpas terug (0349)', () => {
  for (const startdag of [1, 0] as const) {
    const lopend = userCycle({ weekStartDay: startdag, tz: TZ }, now()).startDate;
    const gemist = addDays(lopend, -7);
    const naam = `startdag ${startdag}`;
    const nr = startdag * 10;

    it(`${naam}: eerst de weekpas, dan de adempauze — de pas komt terug, het minpunt ook`, () => {
      // Breek: haal in 0349 het teruggaveblok uit `plan_adempauze()`, en de voorraad blijft 0.
      const uit = uitkomsten(`
        ${opzet(startdag, gemist, nr + 1)}
        ${rollover(lopend)}
        ${PAS('2025-01-06')}
        ${inzet(gemist)}
        ${stand}
        ${adempauze(gemist)}
        ${stand}
        ${gebeurtenissen}
        ${punten}
      `);
      expect(uit).toEqual(['ok', `0/${gemist}`, 'ok:1', '1/-', 'returned,spent', '0']);
    });

    it(`${naam}: ook een pas die de rollover zelf inzette, komt terug`, () => {
      const uit = uitkomsten(`
        ${opzet(startdag, gemist, nr + 2)}
        ${PAS('2025-01-06')}
        ${rollover(lopend)}
        ${stand}
        ${adempauze(gemist)}
        ${stand}
      `);
      expect(uit).toEqual([`0/${gemist}`, 'ok:1', '1/-']);
    });

    it(`${naam}: eerst de adempauze, dan de weekpas — de pas wordt niet ingezet`, () => {
      const uit = uitkomsten(`
        ${opzet(startdag, gemist, nr + 3)}
        ${rollover(lopend)}
        ${PAS('2025-01-06')}
        ${adempauze(gemist)}
        ${inzet(gemist)}
        ${stand}
        ${gebeurtenissen}
        ${punten}
      `);
      expect(uit).toEqual(['ok:0', 'niet_gemist', '1/-', '', '0']);
    });

    it(`${naam}: geen tweede teruggave — niet bij een tweede adempauze en niet bij annuleren`, () => {
      // Breek: haal `not exists (… 'returned' …)` én de unieke index weg, en er komt een tweede bij.
      const uit = uitkomsten(`
        ${opzet(startdag, gemist, nr + 4)}
        ${rollover(lopend)}
        ${PAS('2025-01-06')}
        ${inzet(gemist)}
        ${adempauze(gemist)}
        ${adempauze(gemist)}
        ${alsEigenaar(
          "coalesce(annuleer_adempauze((select id from breathers where goal_id = (select goal from v) limit 1)) ->> 'reason', 'ok')",
        )}
        ${stand}
        ${meet("(select count(*) from week_pass_events where user_id = (select uid from v) and event = 'returned')::text")}
      `);
      expect(uit).toEqual(['ok', 'ok:1', 'overlapt', 'al_begonnen', '1/-', '1']);
    });

    it(`${naam}: een volle voorraad blijft vol — de pas komt dan niet terug`, () => {
      // Breek: haal `exit when v_voorraad >= weekpas_maximum()` weg, en de voorraad wordt 3/2.
      const uit = uitkomsten(`
        ${opzet(startdag, gemist, nr + 5)}
        ${rollover(lopend)}
        ${PAS('2025-01-06')}
        ${inzet(gemist)}
        ${PAS('2025-02-03')}
        ${PAS('2025-03-03')}
        ${adempauze(gemist)}
        ${stand}
      `);
      expect(uit).toEqual(['ok', 'ok:0', `2/${gemist}`]);
    });
  }
});
