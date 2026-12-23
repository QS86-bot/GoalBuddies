import { describe, expect, it } from 'vitest';

import { addDays, now, userCycle, type IsoDate, type Weekday } from '../../src/shared/time';

import { proefCode } from './proefid';
import { ANTWOORD_NEE, psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De route naar een adempauze achteraf op Vandaag — QS8-874, migratie 0357 (`open_adempauzeroutes()`).
 *
 * ⚠️⚠️ **De naad: route en `plan_adempauze()`.** Een route die een week aanbiedt die `plan_adempauze()` weigert, stuurt
 *    iemand naar een formulier dat "kan niet" zegt. Daarom staat bij elk geval met een route ook de echte aanroep van
 *    `plan_adempauze()` op die week, en bij de week ervóór de weigering `te_ver_terug`.
 *
 * ⚠️⚠️ **De keuze (voorwaarde 4 in de kop van 0357): geen route meer als de reeks gevallen is.** Na het venster, zonder
 *    pas, ziet de groep de reeks op 0 (A15); een adempauze zou hem terug laten springen, en dat patroon nam 0346 weg
 *    (domeinregel 7). `plan_adempauze()` zelf staat het dan nog toe; dat legt het derde geval ook vast, zodat het
 *    verschil een keuze blijft en geen ongemerkte grens.
 *
 * ⚠️ **De klok van nu**, want beide functies rekenen tegen de echte datum. De weken komen uit `userCycle()` in
 *    `shared/time` (domeinregel 1), met twee week-starts. Alles draait in een transactie die terugrolt.
 */
const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'open_adempauzeroutes'",
  import.meta.url,
);

const TZ = 'Europe/Amsterdam';
const gesloten = (dag: Weekday) => addDays(userCycle({ weekStartDay: dag, tz: TZ }, now()).startDate, -7);

function opzet(startdag: Weekday, week: IsoDate, status: string, volgnummer: number): string {
  return `
    create temp table v (uid uuid, buddy uuid, goal uuid, grp uuid);
    grant select on v to authenticated;
    insert into v (uid, buddy) values (
      shim_maak_gebruiker('ar-eig${volgnummer}@proef.test', 'Eig'),
      shim_maak_gebruiker('ar-bud${volgnummer}@proef.test', 'Bud'));
    update profiles set tz = '${TZ}', week_start_day = ${startdag} where id = (select uid from v);
    insert into goals (owner_id, title, target_date) select uid, 'Routedoel', current_date + 400 from v;
    update v set goal = (select id from goals where owner_id = (select uid from v) limit 1),
                 grp = gen_random_uuid();
    insert into groups (id, name, created_by, invite_code, tz, organization_id, klassement_aan)
      select grp, 'Route', uid, '${proefCode('ar', volgnummer)}', '${TZ}', null, true from v;
    insert into group_members (group_id, user_id, role, status)
      select grp, uid, 'admin', 'active' from v union all select grp, buddy, 'member', 'active' from v;
    ${ANTWOORD_NEE}
    insert into goal_group_links (goal_id, group_id) select goal, grp from v;
    insert into weekly_goals (goal_id, title, cycle_start_date, status)
      select goal, 'w', date '${week}', '${status}' from v;
  `;
}

const PAS = (week: IsoDate) => `
  insert into week_pass_events (user_id, goal_id, event, cycle_start_date)
    select uid, goal, 'spent', date '${week}' from v;
`;
const VENSTER = (week: IsoDate, open: boolean) => `
  insert into weekpas_vensters (goal_id, cycle_start_date, user_id, venster_tot)
    select goal, date '${week}', uid, now() ${open ? '+' : '-'} interval '1 hour' from v;
`;

const ALS = (wie: 'uid' | 'buddy') => `
  select set_config('request.jwt.claims',
    json_build_object('sub', (select ${wie} from v), 'role', 'authenticated')::text, true);
  set local role authenticated;
`;

/** De routes van de eigenaar als één regel: `week:pas` per rij, of `geen`. */
const ROUTES = (wie: 'uid' | 'buddy' = 'uid') => `
  ${ALS(wie)}
  select '»' || coalesce((select string_agg(r.cycle_start_date || ':' || r.pas_terug, ',')
    from open_adempauzeroutes() r), 'geen');
  reset role;
`;

const PLAN = (week: IsoDate) => `
  ${ALS('uid')}
  select '»' || (select coalesce(r ->> 'reason', 'ok:' || (r ->> 'hersteld'))
    from (select plan_adempauze((select goal from v), date '${week}', date '${week}') as r) s);
  reset role;
`;

function uitkomsten(sql: string): string[] {
  return psql(`begin; ${sql} rollback;`)
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.startsWith('»'))
    .map((r) => r.slice(1));
}

describe.skipIf(!beschikbaar)('QS8-874 — de route naar een adempauze achteraf (0357)', () => {
  it.each([1, 4] as const)(
    'na een automatisch ingezette pas (week-start %i): route mét pas, en plan_adempauze neemt die week aan',
    (dag) => {
      const week = gesloten(dag);
      const uit = uitkomsten(`
        ${opzet(dag, week, 'missed', 10 + dag)}
        ${PAS(week)}
        ${ROUTES()}
        ${PLAN(week)}
        ${ROUTES()}
      `);
      // Na de pauze is de route weg (overlap): de knop verdwijnt bij de herlading.
      expect(uit).toEqual([`${week}:true`, 'ok:1', 'geen']);
    },
  );

  it('een pas op die week, maar de voorraad is weer vol: route zonder belofte van de pas (security-review)', () => {
    // Breek: laat `pas_terug` alleen naar de `spent`-rij kijken, en hier staat `true` naast `teruggegeven: 0`.
    const week = gesloten(1);
    const uit = uitkomsten(`
      ${opzet(1, week, 'missed', 29)}
      insert into week_pass_events (user_id, goal_id, event, cycle_start_date)
        select uid, goal, e.event, e.datum::date from v,
          (values ('granted', '${addDays(week, -14)}'), ('earned', '${addDays(week, -7)}'),
                  ('earned', '${addDays(week, 7)}')) e(event, datum);
      ${PAS(week)}
      ${ROUTES()}
      ${ALS('uid')}
      select '»' || (plan_adempauze((select goal from v), date '${week}', date '${week}') ->> 'teruggegeven');
      reset role;
    `);
    expect(uit).toEqual([`${week}:false`, '0']);
  });

  it('zonder pas maar met een open venster: route zonder pas', () => {
    const week = gesloten(1);
    const uit = uitkomsten(`
      ${opzet(1, week, 'missed', 20)}
      ${VENSTER(week, true)}
      ${ROUTES()}
      ${PLAN(week)}
    `);
    expect(uit).toEqual([`${week}:false`, 'ok:1']);
  });

  it('na het venster, zonder pas: geen route, terwijl plan_adempauze het nog toestaat (de keuze van 0357)', () => {
    // Breek: haal voorwaarde 4 weg, en hier staat een route.
    const week = gesloten(1);
    const uit = uitkomsten(`
      ${opzet(1, week, 'missed', 21)}
      ${VENSTER(week, false)}
      ${ROUTES()}
      ${PLAN(week)}
    `);
    expect(uit).toEqual(['geen', 'ok:1']);
  });

  it('een pauze die de week al dekt terwijl hij toch gemist staat: geen route, want plan_adempauze zegt overlapt', () => {
    // Het geval uit QS8-875 (ENGINEER-REVIEW 09-12): een pauze over een week die toen op `pending` stond en daarna
    // gemist werd. Breek: haal voorwaarde 2 weg, en hier staat een route naar een formulier dat weigert.
    const week = gesloten(1);
    const uit = uitkomsten(`
      ${opzet(1, week, 'missed', 28)}
      ${PAS(week)}
      insert into breathers (user_id, goal_id, starts_cycle, ends_cycle)
        select uid, goal, date '${week}', date '${week}' from v;
      ${ROUTES()}
      ${PLAN(week)}
    `);
    expect(uit).toEqual(['geen', 'overlapt']);
  });

  it('een doorgeschoven week (carried) met een pas: ook een route', () => {
    const week = gesloten(1);
    const uit = uitkomsten(`
      ${opzet(1, week, 'carried', 22)}
      ${PAS(week)}
      ${ROUTES()}
    `);
    expect(uit).toEqual([`${week}:true`]);
  });

  it('een gehaalde week, of een week die nog op goedkeuring wacht: geen route', () => {
    for (const [status, n] of [['approved', 23], ['pending', 24]] as const) {
      const week = gesloten(1);
      const uit = uitkomsten(`
        ${opzet(1, week, status, n)}
        ${VENSTER(week, true)}
        ${ROUTES()}
      `);
      expect(uit).toEqual(['geen']);
    }
  });

  it('een week verder terug: geen route, en plan_adempauze zegt te_ver_terug', () => {
    // De naad met `te_ver_terug`: de route biedt nooit een week aan die het formulier weigert.
    const week = addDays(gesloten(1), -7);
    const uit = uitkomsten(`
      ${opzet(1, week, 'missed', 25)}
      ${PAS(week)}
      ${ROUTES()}
      ${PLAN(week)}
    `);
    expect(uit).toEqual(['geen', 'te_ver_terug']);
  });

  it('een weekbelofte op die week: geen route (domeinregel 5)', () => {
    // Breek: haal voorwaarde 3 weg, en hier staat een route.
    const week = gesloten(1);
    const uit = uitkomsten(`
      ${opzet(1, week, 'missed', 26)}
      ${PAS(week)}
      insert into commitments (goal_id, type, status, body, confirmed_at, beneficiary_group_id, periode_start, periode_einde, tz)
        select goal, 'penalty', 'set', 'Trakteren', now(), grp, date '${week}', date '${addDays(week, 7)}', '${TZ}' from v;
      ${ROUTES()}
    `);
    expect(uit).toEqual(['geen']);
  });

  it('privé: een groepslid krijgt de route van de eigenaar niet, en anoniem ook niet', () => {
    const week = gesloten(1);
    const uit = uitkomsten(`
      ${opzet(1, week, 'missed', 27)}
      ${PAS(week)}
      ${ROUTES('buddy')}
      select '»' || has_function_privilege('anon', 'public.open_adempauzeroutes()', 'execute')::text;
    `);
    expect(uit).toEqual(['geen', 'false']);
  });
});
