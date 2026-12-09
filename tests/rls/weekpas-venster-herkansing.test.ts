import { describe, expect, it } from 'vitest';

import { addDays, closableUserCycle, type IsoDate, type Weekday } from '../../src/shared/time';

import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een haperende herberekening krijgt een herkansing — QS8-867, migratie 0349.
 *
 * ⚠️⚠️ **De belofte is een eigenschap van het geheel** (regel 18): een verlopen
 *    achteraf-venster is pas afgehandeld als de reeks met dat venster dicht herrekend is.
 *    Op 0346 zette `sluit_verstreken_weken_af()` de stempel, en `herbereken_reeks()` kwam
 *    pas in een tweede aanroep van de rollover. Elk onderdeel klopte; de naad ertussen
 *    verloor de herberekening zodra die tweede aanroep haperde. Deze tests draaien daarom
 *    de twee aanroepen zoals de edge function ze doet, en laten de tweede mislukken.
 *
 * ⚠️ **Twee week-starts en twee tijdzones** (domeinregel 1), met de grens uit
 *    `closableUserCycle()`, zoals de rollover hem aan de database geeft.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 09-12-2026, per grendel apart):
 *
 *    1. In 0349 de `select`-lus van `sluit_verstreken_weken_af()` terug naar de
 *       `update … returning` van 0346 → "na een gemiste herberekening" en "een falende
 *       herberekening" rood (de tweede afsluiting stempelt, de derde vindt het doel niet).
 *    2. In 0349 de stempel uit `herbereken_reeks()` gehaald → "na een geslaagde
 *       herberekening" en "een falende herberekening" rood: het venster blijft na een
 *       geslaagde herberekening elke run terugkomen.
 *    3. In de stempel de toets `venster_tot <= now()` weggelaten → alle acht rood: een
 *       herberekening tijdens het open venster stempelt het dan al, en daarmee verdwijnt
 *       het venster uit elke volgende afsluiting.
 *
 * Alles draait in een transactie die terugrolt.
 */
const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'zet_weekpas_achteraf_in'",
  import.meta.url,
);

interface Klok {
  readonly weekStartDay: Weekday;
  readonly tz: string;
  readonly moment: Date;
}

/** 01:00 UTC op een startdag: in Auckland voorbij de coulance, in Los Angeles nog niet. */
const KLOKKEN: readonly Klok[] = [
  { weekStartDay: 1, tz: 'Pacific/Auckland', moment: new Date('2026-03-09T01:00:00Z') },
  { weekStartDay: 4, tz: 'America/Los_Angeles', moment: new Date('2026-03-12T01:00:00Z') },
];

function grensVoor(klok: Klok): IsoDate {
  return closableUserCycle({ weekStartDay: klok.weekStartDay, tz: klok.tz }, klok.moment).startDate;
}

/** Eigenaar met één doel: twee gehaalde weken en daarna één open week vlak vóór de grens. */
function opzet(klok: Klok, grens: IsoDate, volgnummer: number): string {
  const gemist = addDays(grens, -7);
  return `
    create temp table v (uid uuid, goal uuid);
    insert into v (uid) values (shim_maak_gebruiker('wh-eig${volgnummer}@proef.test', 'Eig'));
    update profiles set tz = '${klok.tz}', week_start_day = ${klok.weekStartDay}
     where id = (select uid from v);
    insert into goals (owner_id, title, target_date)
      select uid, 'Herkansingsdoel', current_date + 400 from v;
    update v set goal = (select id from goals where owner_id = (select uid from v) limit 1);
    insert into weekly_goals (goal_id, title, cycle_start_date, status)
      select goal, 'w1', date '${addDays(gemist, -14)}', 'approved' from v
      union all select goal, 'w2', date '${addDays(gemist, -7)}', 'approved' from v
      union all select goal, 'w3', date '${gemist}', 'todo' from v;
    delete from week_pass_events where user_id = (select uid from v);
  `;
}

/** De eerste aanroep van de rollover: alleen afsluiten. Meet of het doel in `geraakte_doelen` staat. */
function sluit(grens: IsoDate): string {
  return `select '»' || ((select goal from v) = any (s.geraakte_doelen))::int
    from sluit_verstreken_weken_af((select uid from v), date '${grens}') s;`;
}

/** De tweede aanroep van de rollover. */
const HERBEREKEN = `select herbereken_reeks((select uid from v), (select goal from v));`;

/**
 * Een herberekening die faalt, zoals een time-out of een verbroken verbinding: een trigger
 * op `user_streaks` gooit, en het `do`-blok vangt de fout zoals supabase-js hem teruggeeft
 * in plaats van te gooien. De subtransactie van het blok draait terug.
 */
const FALENDE_HERBEREKENING = `
  create function pg_temp.hapert() returns trigger language plpgsql as
    $f$ begin raise exception 'hapering'; end $f$;
  create trigger hapert before insert or update on user_streaks
    for each row execute function pg_temp.hapert();
  do $d$ begin
    perform herbereken_reeks((select uid from v), (select goal from v));
  exception when others then null;
  end $d$;
  drop trigger hapert on user_streaks;
`;

/** Het venster laten verlopen, zoals 48 uur later. */
const VERLOOP = `update weekpas_vensters set venster_tot = now() - interval '1 second' where user_id = (select uid from v);`;

const REEKS = `select '»' || coalesce((select current_streak::text from user_streaks
  where goal_id = (select goal from v)), 'geen');`;
const GESTEMPELD = `select '»' || (select count(*) from weekpas_vensters
  where user_id = (select uid from v) and herberekend_op is not null)::text;`;

/** Draait `sql` in een terugrollende transactie en geeft de regels die met `»` beginnen. */
function uitkomsten(sql: string): string[] {
  return psql(`begin; ${sql} rollback;`)
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.startsWith('»'))
    .map((r) => r.slice(1));
}

describe.skipIf(!beschikbaar)('QS8-867 — een verlopen venster komt terug tot de reeks herrekend is (0349)', () => {
  KLOKKEN.forEach((klok, i) => {
    const grens = grensVoor(klok);
    const naam = `startdag ${klok.weekStartDay}, ${klok.tz}`;

    it(`${naam}: na een gemiste herberekening vindt de volgende run het venster opnieuw`, () => {
      const uit = uitkomsten(`
        ${opzet(klok, grens, 10 + i)}
        ${sluit(grens)}
        ${HERBEREKEN}
        ${REEKS}
        ${VERLOOP}
        ${sluit(grens)}
        ${REEKS}
        ${GESTEMPELD}
        ${sluit(grens)}
      `);
      // Eerste run: week gesloten, venster open, reeks bevroren op 2. Tweede run: het
      // venster is verlopen en het doel staat in de lijst, maar de herberekening valt uit
      // (de rollover crasht, de verbinding valt weg): reeks nog 2, niets gestempeld.
      // Derde run: het doel staat er nog steeds, en dat is de belofte.
      expect(uit).toEqual(['1', '2', '1', '2', '0', '1']);
    });

    it(`${naam}: een falende herberekening laat het venster open en de volgende run herstelt de reeks`, () => {
      const uit = uitkomsten(`
        ${opzet(klok, grens, 20 + i)}
        ${sluit(grens)}
        ${HERBEREKEN}
        ${VERLOOP}
        ${sluit(grens)}
        ${FALENDE_HERBEREKENING}
        ${REEKS}
        ${GESTEMPELD}
        ${sluit(grens)}
        ${HERBEREKEN}
        ${REEKS}
        ${GESTEMPELD}
      `);
      // De falende herberekening draait haar stempel mee terug: reeks nog 2, niets
      // gestempeld, en de volgende run vindt het doel. Die herberekent wel: de reeks
      // breekt (0) en het venster is afgehandeld.
      expect(uit).toEqual(['1', '1', '2', '0', '1', '0', '1']);
    });

    it(`${naam}: na een geslaagde herberekening is het venster afgehandeld`, () => {
      const uit = uitkomsten(`
        ${opzet(klok, grens, 30 + i)}
        ${sluit(grens)}
        ${HERBEREKEN}
        ${VERLOOP}
        ${sluit(grens)}
        ${HERBEREKEN}
        ${REEKS}
        ${GESTEMPELD}
        ${sluit(grens)}
      `);
      // Eenmalig, zoals onder 0346: de derde run vindt niets meer.
      expect(uit).toEqual(['1', '1', '0', '1', '0']);
    });

    it(`${naam}: een herberekening terwijl het venster nog open is, stempelt niets`, () => {
      // Een goedkeuring of adempauze tijdens het venster herrekent de reeks ook. Die mag
      // het venster niet afhandelen: de week telt dan nog neutraal.
      const uit = uitkomsten(`
        ${opzet(klok, grens, 40 + i)}
        ${sluit(grens)}
        ${HERBEREKEN}
        ${HERBEREKEN}
        ${GESTEMPELD}
        ${REEKS}
      `);
      expect(uit).toEqual(['1', '0', '2']);
    });
  });
});
