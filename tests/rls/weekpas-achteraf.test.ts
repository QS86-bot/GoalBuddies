import { describe, expect, it } from 'vitest';

import { addDays, closableUserCycle, now, type IsoDate, type Weekday } from '../../src/shared/time';

import { ANTWOORD_NEE, psql, stackBeschikbaarOfFaal } from './psql-stack';
import { proefCode } from './proefid';

/**
 * Een weekpas achteraf, binnen het venster — QS8-756, migratie 0346.
 *
 * ⚠️⚠️ **De belofte is een eigenschap van het geheel** (regel 18): rollover, RPC en wat
 *    een groepslid ziet, samen. Elk onderdeel bestond al (`verbruik_weekpas()`,
 *    `herbereken_reeks()`, `group_visible_streaks`); wat nieuw is, is dat ze in deze volgorde
 *    langs elkaar komen. Daarom draait elke naadtest de echte keten: `sluit_verstreken_weken_af()`
 *    met de grens uit `closableUserCycle()` (zoals de edge function), daarna
 *    `herbereken_reeks()` op `geraakte_doelen` (zoals `herberekenReeksEnRisico`), daarna de RPC
 *    als de eigenaar, en de reeks gelezen door een groepslid via de view.
 *
 * ⚠️ **Twee week-starts (maandag en donderdag) en een tijdzonegrens.** Hetzelfde moment valt
 *    in Auckland en Los Angeles in een andere week; de test eist dat de grens werkelijk
 *    verschilt, anders bewijst de tweede zone niets.
 *
 * ⚠️ **AC 6 in de vorm van een vergelijking.** Wat een groepslid tijdens en na het venster
 *    ziet, moet gelijk zijn aan wat hij ziet bij een week die de rollover zelf met een pas
 *    redde. Een terugsprong van 0 naar N is precies de afleidbare gemiste week.
 *
 * Alles draait in een transactie die terugrolt. Breek de grendels met de hand: zie per geval.
 */
const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'zet_weekpas_achteraf_in'",
  import.meta.url,
);

/**
 * Het moment van de rollover per week-start: 01:00 UTC op een startdag in maart 2026. In
 * Auckland (UTC+13) is de nieuwe week dan veertien uur oud en voorbij de coulance van
 * `GRACE_HOURS` (12); in Los Angeles (UTC−7) is het nog de avond ervoor. Dezelfde instant
 * sluit dus in de ene zone een week meer af dan in de andere: de tijdzonegrens.
 */
const MOMENTEN: Readonly<Record<number, Date>> = {
  1: new Date('2026-03-09T01:00:00Z'),
  4: new Date('2026-03-12T01:00:00Z'),
};

interface Klok {
  readonly weekStartDay: Weekday;
  readonly tz: string;
}

const KLOKKEN: readonly Klok[] = [
  { weekStartDay: 1, tz: 'Pacific/Auckland' },
  { weekStartDay: 1, tz: 'America/Los_Angeles' },
  { weekStartDay: 4, tz: 'Pacific/Auckland' },
  { weekStartDay: 4, tz: 'America/Los_Angeles' },
];

/** De grens die de rollover op zijn moment uit `MOMENTEN` aan de database geeft, uit `shared/time`. */
function grensVoor(klok: Klok): IsoDate {
  return closableUserCycle({ weekStartDay: klok.weekStartDay, tz: klok.tz }, MOMENTEN[klok.weekStartDay]!)
    .startDate;
}

/**
 * Eigenaar, buddy in dezelfde groep, één gekoppeld doel met twee gehaalde weken en daarna
 * één open week vlak vóór de grens. `v` houdt alles vast en is leesbaar voor `authenticated`.
 */
function opzet(klok: Klok, grens: IsoDate, volgnummer: number, teamgroep = false): string {
  const gemist = addDays(grens, -7);
  // ⚠️ Een teamgroep is een groep met een organisatie vanaf de aanmaak (0317, besluit 9),
  //    zonder klassement (CHECK `groups_team_geen_klassement`).
  const org = teamgroep
    ? `
      insert into organizations (name, created_by) select 'Org', uid from v;
      insert into organization_members (organization_id, user_id, role)
        select o.id, m.u, m.r
          from organizations o, v,
               lateral (values (v.uid, 'admin'), (v.buddy, 'member')) m(u, r)
         where o.created_by = v.uid;
    `
    : '';
  const orgKolom = teamgroep
    ? `, (select id from organizations where created_by = (select uid from v)), false`
    : ', null, true';
  return `
    create temp table v (uid uuid, buddy uuid, goal uuid, grp uuid);
    grant select on v to authenticated;
    insert into v (uid, buddy) values (
      shim_maak_gebruiker('wa-eig${volgnummer}@proef.test', 'Eig'),
      shim_maak_gebruiker('wa-bud${volgnummer}@proef.test', 'Bud'));
    update profiles set tz = '${klok.tz}', week_start_day = ${klok.weekStartDay}
     where id = (select uid from v);
    insert into goals (owner_id, title, target_date)
      select uid, 'Achterafdoel', current_date + 400 from v;
    update v set goal = (select id from goals where owner_id = (select uid from v) limit 1),
                 grp = gen_random_uuid();
    ${org}
    insert into groups (id, name, created_by, invite_code, tz, organization_id, klassement_aan)
      select grp, 'Achteraf', uid, '${proefCode('wa', volgnummer)}', 'Europe/Amsterdam'${orgKolom} from v;
    insert into group_members (group_id, user_id, role, status)
      select grp, uid, 'admin', 'active' from v
      union all select grp, buddy, 'member', 'active' from v;
    ${ANTWOORD_NEE}
    insert into goal_group_links (goal_id, group_id) select goal, grp from v;
    insert into weekly_goals (goal_id, title, cycle_start_date, status)
      select goal, 'w1', date '${addDays(gemist, -14)}', 'approved' from v
      union all select goal, 'w2', date '${addDays(gemist, -7)}', 'approved' from v
      union all select goal, 'w3', date '${gemist}', 'todo' from v;
    delete from week_pass_events where user_id = (select uid from v);
  `;
}

/** Wat de rollover doet: sluiten met de grens uit shared/time, dan de geraakte reeksen. */
function rollover(grens: IsoDate): string {
  return `
    select herbereken_reeks((select uid from v), d)
      from unnest((select geraakte_doelen from sluit_verstreken_weken_af((select uid from v), date '${grens}'))) d;
  `;
}

const ALS_EIGENAAR = `
  select set_config('request.jwt.claims',
    json_build_object('sub', (select uid from v), 'role', 'authenticated')::text, true);
  set local role authenticated;
`;
const ALS_BUDDY = `
  select set_config('request.jwt.claims',
    json_build_object('sub', (select buddy from v), 'role', 'authenticated')::text, true);
  set local role authenticated;
`;
const TERUG = 'reset role;';

const EEN_PAS = `
  insert into week_pass_events (user_id, goal_id, event, cycle_start_date)
    select uid, goal, 'earned', date '2025-01-06' from v;
`;

/** Het venster laten verlopen, zoals 48 uur later. */
const VERLOOP = `update weekpas_vensters set venster_tot = now() - interval '1 second' where user_id = (select uid from v);`;

/** De reeks zoals een groepslid hem ziet. */
const REEKS_VOOR_BUDDY = `${ALS_BUDDY} select coalesce((select current_streak::text from group_visible_streaks where goal_id = (select goal from v)), 'geen'); ${TERUG}`;

function rpc(gemist: IsoDate): string {
  return `${ALS_EIGENAAR} select coalesce(zet_weekpas_achteraf_in((select goal from v), date '${gemist}') ->> 'reason', 'ok'); ${TERUG}`;
}

/** Draait `sql` in een terugrollende transactie en geeft de regels die met `»` beginnen. */
function uitkomsten(sql: string): string[] {
  return psql(`begin; ${sql} rollback;`)
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.startsWith('»'))
    .map((r) => r.slice(1));
}

/** Een `select` waarvan de uitkomst gemeten wordt. */
const meet = (expressie: string): string => `select '»' || (${expressie});`;
const meetSql = (sql: string): string =>
  sql.replace(/select coalesce\(/g, "select '»' || coalesce(");

describe.skipIf(!beschikbaar)('QS8-756 — een weekpas achteraf, binnen het venster (0346)', () => {
  it('de tweede tijdzone ligt werkelijk in een andere week', () => {
    // Anders bewijzen vier klokken niet meer dan twee.
    expect(grensVoor(KLOKKEN[0]!)).not.toBe(grensVoor(KLOKKEN[1]!));
    expect(grensVoor(KLOKKEN[2]!)).not.toBe(grensVoor(KLOKKEN[3]!));
  });

  KLOKKEN.forEach((klok, i) => {
    const grens = grensVoor(klok);
    const gemist = addDays(grens, -7);
    const naam = `startdag ${klok.weekStartDay}, ${klok.tz}`;

    it(`${naam}: reeks vlak tijdens het venster, pas achteraf, reeks blijft — gelijk aan de rollover met pas`, () => {
      // Breek: haal de vensterbranch uit `herbereken_reeks()` en "tijdens" wordt 0.
      const achteraf = uitkomsten(`
        ${opzet(klok, grens, 10 + i)}
        ${rollover(grens)}
        ${meet("(select count(*) from weekpas_vensters where user_id = (select uid from v))::text")}
        ${meetSql(REEKS_VOOR_BUDDY)}
        ${meet("(select count(*) from points_ledger where user_id = (select uid from v))::text")}
        ${EEN_PAS}
        ${meetSql(rpc(gemist))}
        ${meetSql(REEKS_VOOR_BUDDY)}
        ${meet("(select count(*) from points_ledger where user_id = (select uid from v))::text")}
        ${VERLOOP}
        ${rollover(grens)}
        ${meetSql(REEKS_VOOR_BUDDY)}
      `);
      const metPas = uitkomsten(`
        ${opzet(klok, grens, 20 + i)}
        ${EEN_PAS}
        ${rollover(grens)}
        ${meet("(select count(*) from weekpas_vensters where user_id = (select uid from v))::text")}
        ${meetSql(REEKS_VOOR_BUDDY)}
      `);

      // Een venster, de reeks van twee blijft voor de buddy staan, de pas lukt, en het
      // aantal boekingen in het grootboek verandert niet (AC 4).
      expect(achteraf).toEqual(['1', '2', achteraf[2], 'ok', '2', achteraf[2], '2']);
      // De rollover met pas opent geen venster en toont dezelfde reeks.
      expect(metPas).toEqual(['0', '2']);
    });

    it(`${naam}: zonder pas valt de reeks pas als het venster verlopen is`, () => {
      // Breek: zet in `sluit_verstreken_weken_af()` het blok voor verlopen vensters uit en
      // "na" blijft 2.
      const uit = uitkomsten(`
        ${opzet(klok, grens, 30 + i)}
        ${rollover(grens)}
        ${meetSql(REEKS_VOOR_BUDDY)}
        ${VERLOOP}
        ${rollover(grens)}
        ${meetSql(REEKS_VOOR_BUDDY)}
        ${meetSql(rpc(gemist))}
      `);
      expect(uit).toEqual(['2', '0', 'buiten_venster']);
    });
  });

  const klok = KLOKKEN[0]!;
  const grens = grensVoor(klok);
  const gemist = addDays(grens, -7);

  it('een week die binnen het venster wordt goedgekeurd blaast de beste reeks niet op (security-review H1)', () => {
    // Breek: vervang `exit` in de vensterbranch van `herbereken_reeks()` door `null`. Dan telt
    // de goedgekeurde lopende week door de gemiste heen: 4/4 tijdens het venster, en na het
    // venster 1/4 met een beste reeks die nooit gehaald is, plus `streak_4` (en `greatest()` houdt hem vast).
    const lopend = grens; // de week die nu loopt, vlak na de gemiste
    const uit = uitkomsten(`
      ${opzet(klok, grens, 49)}
      insert into weekly_goals (goal_id, title, cycle_start_date, status)
        select goal, 'w0', date '${addDays(gemist, -21)}', 'approved' from v;
      ${rollover(grens)}
      ${meet("(select current_streak || '/' || best_streak from user_streaks where goal_id = (select goal from v))")}
      insert into weekly_goals (goal_id, title, cycle_start_date, status)
        select goal, 'w4', date '${lopend}', 'approved' from v;
      select herbereken_reeks((select uid from v), (select goal from v));
      ${meet("(select current_streak || '/' || best_streak from user_streaks where goal_id = (select goal from v))")}
      ${VERLOOP}
      ${rollover(grens)}
      ${meet("(select current_streak || '/' || best_streak from user_streaks where goal_id = (select goal from v))")}
      ${meet("(select count(*) from badges where user_id = (select uid from v) and badge = 'streak_4')::text")}
    `);
    // Drie gehaalde weken, een gemiste, en de lopende week goedgekeurd binnen het venster.
    // Een vierde week is nooit gehaald, dus nooit 4/4 en nooit `streak_4`.
    expect(uit).toEqual(['3/3', '3/3', '1/3', '0']);
  });

  it('een week wordt hoogstens één keer achteraf beschermd (AC 3)', () => {
    // Twee passen in voorraad: de tweede poging mag er geen tweede uitgeven.
    const uit = uitkomsten(`
      ${opzet(klok, grens, 40)}
      ${rollover(grens)}
      ${EEN_PAS}
      insert into week_pass_events (user_id, goal_id, event, cycle_start_date)
        select uid, goal, 'earned', date '2025-02-17' from v;
      ${meetSql(rpc(gemist))}
      ${meetSql(rpc(gemist))}
      ${meet("(select count(*) from week_pass_events where user_id = (select uid from v) and event = 'spent')::text")}
    `);
    expect(uit).toEqual(['ok', 'al_beschermd', '1']);
  });

  it('alleen de eigenaar: een groepsgenoot krijgt not_owner en er verandert niets (AC 2)', () => {
    const uit = uitkomsten(`
      ${opzet(klok, grens, 41)}
      ${rollover(grens)}
      ${EEN_PAS}
      ${ALS_BUDDY}
      select '»' || coalesce(zet_weekpas_achteraf_in((select goal from v), date '${gemist}') ->> 'reason', 'ok');
      ${TERUG}
      ${meet("(select count(*) from week_pass_events where user_id = (select uid from v) and event = 'spent')::text")}
    `);
    expect(uit).toEqual(['not_owner', '0']);
  });

  it('niet ingelogd: not_signed_in, en anon mag de functie niet eens uitvoeren', () => {
    const uit = uitkomsten(`
      ${opzet(klok, grens, 42)}
      ${meet("has_function_privilege('anon', 'public.zet_weekpas_achteraf_in(uuid, date)', 'execute')::text")}
      select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
      set local role authenticated;
      select '»' || (zet_weekpas_achteraf_in((select goal from v), date '${gemist}') ->> 'reason');
      ${TERUG}
    `);
    expect(uit).toEqual(['false', 'not_signed_in']);
  });

  it('zonder venster (een week die vóór de migratie gesloten is): buiten_venster', () => {
    const uit = uitkomsten(`
      ${opzet(klok, grens, 43)}
      ${rollover(grens)}
      delete from weekpas_vensters where user_id = (select uid from v);
      ${EEN_PAS}
      ${meetSql(rpc(gemist))}
    `);
    expect(uit).toEqual(['buiten_venster']);
  });

  it('een weekbelofte op die week: weigeren, en de belofte blijft zoals hij was (besluit ⚑3a)', () => {
    // Breek: haal het weekbelofteblok uit de RPC en de uitkomst wordt 'ok'.
    const uit = uitkomsten(`
      ${opzet(klok, grens, 44)}
      ${rollover(grens)}
      ${EEN_PAS}
      insert into commitments (goal_id, type, status, body, confirmed_at, beneficiary_group_id, periode_start, periode_einde, tz)
        select goal, 'penalty', 'set', 'Trakteren', now(), grp, date '${gemist}', date '${grens}', '${klok.tz}' from v;
      ${meetSql(rpc(gemist))}
      ${meet("(select status from commitments where goal_id = (select goal from v))")}
      ${meet("(select count(*) from week_pass_events where user_id = (select uid from v) and event = 'spent')::text")}
    `);
    expect(uit).toEqual(['weekbelofte_op_deze_week', 'set', '0']);
  });

  it('een weekdoel dat nog op goedkeuring wacht: keuring_loopt', () => {
    const uit = uitkomsten(`
      ${opzet(klok, grens, 45)}
      ${rollover(grens)}
      ${EEN_PAS}
      insert into weekly_goals (goal_id, title, cycle_start_date, status)
        select goal, 'w3b', date '${gemist}', 'pending' from v;
      ${meetSql(rpc(gemist))}
    `);
    expect(uit).toEqual(['keuring_loopt']);
  });

  it('zonder weekpas in voorraad: geen_weekpas, en geen rij', () => {
    const uit = uitkomsten(`
      ${opzet(klok, grens, 46)}
      ${rollover(grens)}
      ${meetSql(rpc(gemist))}
      ${meet("(select count(*) from week_pass_events where user_id = (select uid from v))::text")}
    `);
    expect(uit).toEqual(['geen_weekpas', '0']);
  });

  it('een client kan het venster niet zelf openen of verlengen, en een ander leest het niet', () => {
    const uit = uitkomsten(`
      ${opzet(klok, grens, 47)}
      ${rollover(grens)}
      ${ALS_EIGENAAR}
      select '»' || count(*)::text from weekpas_vensters;
      ${TERUG}
      ${ALS_BUDDY}
      select '»' || count(*)::text from weekpas_vensters;
      ${TERUG}
      ${meet("has_table_privilege('authenticated', 'public.weekpas_vensters', 'insert')::text")}
      ${meet("has_table_privilege('authenticated', 'public.weekpas_vensters', 'update')::text")}
      ${meet("has_table_privilege('anon', 'public.weekpas_vensters', 'select')::text")}
    `);
    expect(uit).toEqual(['1', '0', 'false', 'false', 'false']);
  });

  it('een teamgroep: de pas lukt, de teamgenoot leest geen venster en ziet de reeks vlak (besluit 8)', () => {
    const uit = uitkomsten(`
      ${opzet(klok, grens, 48, true)}
      ${meet("(select (organization_id is not null)::text from groups where id = (select grp from v))")}
      ${rollover(grens)}
      ${ALS_BUDDY}
      select '»' || count(*)::text from weekpas_vensters;
      ${TERUG}
      ${EEN_PAS}
      ${meetSql(rpc(gemist))}
    `);
    expect(uit).toEqual(['true', '0', 'ok']);
  });

  it('open_weekpasvensters() toont het venster alleen zolang de inzet zou lukken (QS8-827)', () => {
    // Breek: haal `weekpas_achteraf_belet(...) is null` uit `open_weekpasvensters()` en
    // "na de adempauze", "bij een weekbelofte" en "bij een keuring" worden 1.
    const OPEN = `${ALS_EIGENAAR} select '»' || count(*)::text from open_weekpasvensters(); ${TERUG}`;
    const uit = uitkomsten(`
      ${opzet(klok, grens, 50)}
      ${rollover(grens)}
      ${OPEN}
      ${EEN_PAS}
      ${OPEN}
      ${ALS_BUDDY} select '»' || count(*)::text from open_weekpasvensters(); ${TERUG}
      savepoint s;
      update weekly_goals set status = 'excused' where goal_id = (select goal from v) and cycle_start_date = date '${gemist}';
      ${OPEN}
      rollback to savepoint s;
      insert into commitments (goal_id, type, status, body, confirmed_at, beneficiary_group_id, periode_start, periode_einde, tz)
        select goal, 'penalty', 'set', 'Trakteren', now(), grp, date '${gemist}', date '${grens}', '${klok.tz}' from v;
      ${OPEN}
      rollback to savepoint s;
      insert into weekly_goals (goal_id, title, cycle_start_date, status)
        select goal, 'w3b', date '${gemist}', 'pending' from v;
      ${OPEN}
      rollback to savepoint s;
      ${meetSql(rpc(gemist))}
      ${OPEN}
      ${meet("has_function_privilege('authenticated', 'public.weekpas_achteraf_belet(uuid, uuid, date)', 'execute')::text")}
    `);
    // Zonder pas: niets. Met pas: één. De buddy: niets. Na een adempauze, een weekbelofte of
    // een keuring: niets. Na de inzet: niets. En de toets zelf is niet voor een client.
    expect(uit).toEqual(['0', '1', '0', '0', '0', '0', 'ok', '0', 'false']);
  });

  it('het moment in deze suite ligt in het verleden, zodat de cycli echt gesloten zijn', () => {
    for (const moment of Object.values(MOMENTEN)) {
      expect(moment.getTime()).toBeLessThan(now().getTime());
    }
  });
});
