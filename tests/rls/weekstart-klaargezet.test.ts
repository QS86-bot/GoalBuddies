import { describe, expect, it } from 'vitest';

import { mogelijkeCyclusstarts } from '../../src/modules/goals/cyclusgrens';
import { addDays, localDateIn, now, userCycleOn, weekdayOf, type IsoDate } from '../../src/shared/time';

import { proefCode } from './proefid';
import { ANTWOORD_NEE, psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Je week-startdag verzetten met een weekdoel dat al voor volgende week klaarstaat — QS8-1009, migratie 0405.
 *
 * ⚠️⚠️ **De naad: `zet_week_startdag()`, de week die Vandaag opvraagt, en `sluit_verstreken_weken_af()`.** De eerste
 *    liet het weekdoel op de oude weekdag staan; Vandaag vroeg daarna alleen de nieuwe weken op, en de afsluiting
 *    boekte het als gemist. Je verloor dus een punt en je reeks aan iets wat je niet meer kon zien, terwijl de
 *    bevestiging zegt "dus je raakt niets kwijt".
 *
 * ⚠️ **De rasters hangen aan vandaag en niet aan een vaste weekdag**, anders toetst deze suite de ene richting op
 *    maandag en de andere op donderdag. De eerste toets loopt alle 42 wissels.
 *
 * Alles draait in een transactie die terugrolt. De ijking per grendel staat in het beslisdocument.
 */
const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'zet_week_startdag'",
  import.meta.url,
);

const TZ = 'Europe/Amsterdam';
const vandaag = localDateIn(TZ, now());

interface Wissel {
  readonly naam: string;
  readonly oud: IsoDate;
  readonly nieuw: IsoDate;
}
const LATER: Wissel = { naam: 'de week begint later', oud: addDays(vandaag, -3), nieuw: addDays(vandaag, -1) };
const EERDER: Wissel = { naam: 'de week begint eerder', oud: addDays(vandaag, -1), nieuw: addDays(vandaag, -5) };

const DAGEN = [0, 1, 2, 3, 4, 5, 6];
const ALLE_WISSELS: readonly Wissel[] = DAGEN.flatMap((i) =>
  DAGEN.filter((j) => j !== i).map((j) => {
    const oud = addDays(vandaag, -i);
    const nieuw = addDays(vandaag, -j);
    return { naam: `startdag ${weekdayOf(oud)} naar ${weekdayOf(nieuw)}`, oud, nieuw };
  }),
);

/** Eigenaar met een reeks van 4 en een buddy die kan beoordelen (zonder buddy boekt een gemiste week geen minpunt). */
function opzet({ oud }: Wissel): string {
  return `
    create temp table v (uid uuid, bud uuid, goal uuid, grp uuid default gen_random_uuid());
    grant select on v to authenticated;
    insert into v (uid, bud) values (
      shim_maak_gebruiker('wk-eig@proef.test', 'Eig'), shim_maak_gebruiker('wk-bud@proef.test', 'Bud'));
    update profiles set tz = '${TZ}', week_start_day = ${weekdayOf(oud)} where id in (select uid from v union select bud from v);
    insert into goals (owner_id, title, target_date) select uid, 'Doel', current_date + 400 from v;
    update v set goal = (select id from goals where owner_id = (select uid from v));
    insert into groups (id, name, created_by, invite_code, tz) select grp, 'G', bud, '${proefCode('wk', 1)}', '${TZ}' from v;
    insert into group_members (group_id, user_id, role, status)
      select grp, bud, 'admin', 'active' from v union all select grp, uid, 'member', 'active' from v;
    ${ANTWOORD_NEE} insert into goal_group_links (goal_id, group_id) select goal, grp from v;
    set local session_replication_role = replica;
    insert into weekly_goals (goal_id, title, cycle_start_date, status)
      select goal, 'reeks', '${oud}'::date - 7 * n, 'approved' from v, generate_series(1, 4) n;
    set local session_replication_role = origin;
  `;
}

const alsEigenaar = (sql: string) => `
  select set_config('request.jwt.claims',
    json_build_object('sub', (select uid from v), 'role', 'authenticated')::text, true);
  set local role authenticated;
  ${sql}
  reset role;`;

const weekdoel = (titel: string, start: IsoDate, status = 'todo') => `
  insert into weekly_goals (goal_id, title, cycle_start_date, status)
    select goal, '${titel}', '${start}', '${status}' from v;`;

/** Zoals de client het doet: als `authenticated`, door de trigger van 0198. */
const klaargezet = ({ oud }: Wissel) =>
  alsEigenaar(`insert into weekly_goals (goal_id, title, cycle_start_date)
    select goal, 'klaar', '${addDays(oud, 7)}' from v;`);

const pauze = (van: IsoDate, tot: IsoDate) => `
  insert into breathers (user_id, goal_id, starts_cycle, ends_cycle) select uid, goal, '${van}', '${tot}' from v;`;

const verzet = ({ oud, nieuw }: Pick<Wissel, 'oud' | 'nieuw'>) =>
  alsEigenaar(`select '»' || coalesce(r ->> 'reason', 'verzet ' || (r ->> 'verzet'))
    from (select zet_week_startdag(${weekdayOf(nieuw)}::smallint, '${oud}', '${nieuw}') as r) s;`);

const sluitAf = (grens: IsoDate) => `
  select sluit_verstreken_weken_af((select uid from v), '${grens}');
  update weekpas_vensters set venster_tot = now() - interval '1 minute' where goal_id = (select goal from v);
  select herbereken_reeks(uid, goal) from v;`;

const stand = (titel: string) =>
  `select '»' || cycle_start_date || ' ' || status from weekly_goals where title = '${titel}';`;
const PUNTEN = `select '»punten ' || coalesce(sum(delta), 0) from points_ledger where user_id = (select uid from v);`;
const REEKS = `select '»reeks ' || current_streak from user_streaks where goal_id = (select goal from v);`;
const PAUZES = `select '»' || coalesce(string_agg(starts_cycle || '..' || ends_cycle, ' ' order by starts_cycle), 'geen')
  from breathers where goal_id = (select goal from v);`;

function uitkomsten(sql: string): string[] {
  return psql(`begin; ${sql} rollback;`)
    .split('\n')
    .filter((r) => r.startsWith('»'))
    .map((r) => r.slice(1));
}

describe.skipIf(!beschikbaar)('QS8-1009 — een klaargezet weekdoel verhuist mee met de week-startdag (0405)', () => {
  it.each(ALLE_WISSELS)('$naam: het staat in de nieuwe volgende week, en Vandaag vindt het daar', (wissel) => {
    const [antwoord, rij] = uitkomsten(`${opzet(wissel)} ${klaargezet(wissel)} ${verzet(wissel)} ${stand('klaar')}`);
    const volgende = addDays(wissel.nieuw, 7);
    expect([antwoord, rij]).toEqual(['verzet 1', `${volgende} todo`]);

    // De week die Vandaag opvraagt op de eerste dag van de nieuwe volgende week.
    const week = userCycleOn({ weekStartDay: weekdayOf(wissel.nieuw), tz: TZ }, volgende);
    expect(week === null ? [] : mogelijkeCyclusstarts(week)).toContain(rij?.split(' ')[0]);
  });

  describe.each([LATER, EERDER])('$naam', (wissel) => {
    const { oud, nieuw } = wissel;
    const volgende = addDays(nieuw, 7);

    it('de lopende week en de volgende gaan elk naar hun eigen nieuwe week', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${weekdoel('lopend', oud)} ${klaargezet(wissel)}
        ${verzet(wissel)} ${stand('lopend')} ${stand('klaar')}
      `);
      expect(uit).toEqual(['verzet 2', `${nieuw} todo`, `${volgende} todo`]);
    });

    it('sluit de lopende week, dan kost het klaargezette weekdoel nog geen punt en geen reeks', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${klaargezet(wissel)} ${verzet(wissel)}
        ${sluitAf(volgende)} ${stand('klaar')} ${PUNTEN} ${REEKS}
      `);
      expect(uit).toEqual(['verzet 1', `${volgende} todo`, 'punten 0', 'reeks 4']);
    });

    // ⚠️ Verzetten is geen uitweg: wie het niet doet, mist de week gewoon.
    it('sluit zijn eigen week, dan telt het wel als gemist', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${klaargezet(wissel)} ${verzet(wissel)}
        ${sluitAf(addDays(nieuw, 14))} ${stand('klaar')} ${PUNTEN} ${REEKS}
      `);
      expect(uit).toEqual(['verzet 1', `${volgende} missed`, 'punten -1', 'reeks 0']);
    });

    it.each(['pending', 'cancelled', 'approved'])('een weekdoel van volgende week op %s blijft staan', (status) => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${weekdoel('klaar', addDays(oud, 7), status)} ${verzet(wissel)} ${stand('klaar')}
      `);
      expect(uit).toEqual(['verzet 0', `${addDays(oud, 7)} ${status}`]);
    });

    it('een open weekdoel uit een voorbije week verhuist niet mee', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${weekdoel('vorig', addDays(oud, -7))} ${verzet(wissel)} ${stand('vorig')}
      `);
      expect(uit).toEqual(['verzet 0', `${addDays(oud, -7)} todo`]);
    });

    it('het klaargezette weekdoel van een ander blijft staan', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)}
        insert into goals (owner_id, title, target_date) select bud, 'Van buddy', current_date + 400 from v;
        insert into weekly_goals (goal_id, title, cycle_start_date)
          select (select id from goals where owner_id = bud), 'buddy', '${addDays(oud, 7)}' from v;
        ${verzet(wissel)} ${stand('buddy')}
      `);
      expect(uit).toEqual(['verzet 0', `${addDays(oud, 7)} todo`]);
    });

    it('een pauze over allebei de weken blijft één pauze en dekt ze allebei', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${weekdoel('lopend', oud)} ${klaargezet(wissel)} ${pauze(oud, addDays(oud, 7))}
        ${verzet(wissel)} ${PAUZES}
        ${sluitAf(addDays(nieuw, 14))} ${stand('lopend')} ${stand('klaar')} ${PUNTEN}
      `);
      expect(uit).toEqual([
        'verzet 2', `${nieuw}..${volgende}`, `${nieuw} excused`, `${volgende} excused`, 'punten 0',
      ]);
    });

    it('een pauze die alleen de lopende week dekt, stelt het klaargezette weekdoel niet vrij', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${klaargezet(wissel)} ${pauze(oud, oud)}
        ${verzet(wissel)} ${PAUZES} ${sluitAf(addDays(nieuw, 14))} ${stand('klaar')}
      `);
      expect(uit).toEqual(['verzet 1', `${nieuw}..${nieuw}`, `${volgende} missed`]);
    });

    it('heen en terug verzetten zet het terug op zijn eigen week', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${klaargezet(wissel)} ${verzet(wissel)} ${verzet({ oud: nieuw, nieuw: oud })} ${stand('klaar')}
      `);
      expect(uit).toEqual(['verzet 1', 'verzet 1', `${addDays(oud, 7)} todo`]);
    });
  });
});
