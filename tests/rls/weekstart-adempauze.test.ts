import { describe, expect, it } from 'vitest';

import { addDays, localDateIn, now, weekdayOf, type IsoDate } from '../../src/shared/time';

import { proefCode } from './proefid';
import { ANTWOORD_NEE, psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Je week-startdag verzetten met een adempauze: de pauze verhuist mee — QS8-978, migratie 0392.
 *
 * ⚠️⚠️ **De naad: `zet_week_startdag()` en `sluit_verstreken_weken_af()`.** De eerste verhuisde het open weekdoel
 *    maar niet de pauze; de tweede zocht daarna een pauze over de níeuwe datum en vond niets. Elk van de twee klopte
 *    op zichzelf. Daarom loopt elk geval hier door allebei, en toetst het wat de gebruiker overhoudt: de status van
 *    de week, zijn punten en zijn reeks.
 *
 * ⚠️ **De rasters hangen aan vandaag en niet aan een vaste weekdag.** Of een week eerder of later gaat beginnen
 *    hangt af van de dag waarop je verzet; met vaste dagen toetst deze suite de ene richting op maandag en de andere
 *    op donderdag. Nu lopen ze elke dag allebei.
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
const GELIJK: Wissel = { naam: 'dezelfde dag', oud: LATER.oud, nieuw: LATER.oud };

/** Eigenaar met een reeks van 4, een buddy die kan beoordelen, en een open weekdoel in de lopende week. */
function opzet({ oud }: Wissel, status = 'todo'): string {
  return `
    create temp table v (uid uuid, bud uuid, goal uuid, grp uuid default gen_random_uuid());
    grant select on v to authenticated;
    insert into v (uid, bud) values (
      shim_maak_gebruiker('wa-eig@proef.test', 'Eig'), shim_maak_gebruiker('wa-bud@proef.test', 'Bud'));
    update profiles set tz = '${TZ}', week_start_day = ${weekdayOf(oud)} where id = (select uid from v);
    insert into goals (owner_id, title, target_date) select uid, 'Pauzedoel', current_date + 400 from v;
    update v set goal = (select id from goals where owner_id = (select uid from v));
    insert into groups (id, name, created_by, invite_code, tz)
      select grp, 'G', bud, '${proefCode('wa', 1)}', '${TZ}' from v;
    insert into group_members (group_id, user_id, role, status)
      select grp, bud, 'admin', 'active' from v union all select grp, uid, 'member', 'active' from v;
    ${ANTWOORD_NEE} insert into goal_group_links (goal_id, group_id) select goal, grp from v;
    set local session_replication_role = replica;
    insert into weekly_goals (goal_id, title, cycle_start_date, status)
      select goal, 'reeks', '${oud}'::date - 7 * n, 'approved' from v, generate_series(4, 7) n;
    set local session_replication_role = origin;
    ${weekdoel('lopend', oud, status)}
  `;
}

const weekdoel = (titel: string, start: IsoDate, status = 'todo') => `
  insert into weekly_goals (goal_id, title, cycle_start_date, status)
    select goal, '${titel}', '${start}', '${status}' from v;`;

/** Een pauze van week `van` tot en met week `tot`, geteld vanaf de lopende week op het oude raster. */
const pauze = ({ oud }: Wissel, van: number, tot: number) => `
  insert into breathers (user_id, goal_id, starts_cycle, ends_cycle, announced_at)
    select uid, goal, '${addDays(oud, van * 7)}', '${addDays(oud, tot * 7)}', now() - interval '40 days' from v;`;

const verzet = (van: IsoDate, naar: IsoDate) => `
  select set_config('request.jwt.claims',
    json_build_object('sub', (select uid from v), 'role', 'authenticated')::text, true);
  set local role authenticated;
  select '»' || coalesce(r ->> 'reason', 'ok')
    from (select zet_week_startdag(${weekdayOf(naar)}::smallint, '${van}', '${naar}') as r) s;
  reset role;`;

const sluitAf = (grens: IsoDate) => `
  select sluit_verstreken_weken_af((select uid from v), '${grens}');
  update weekpas_vensters set venster_tot = now() - interval '1 minute' where goal_id = (select goal from v);
  select herbereken_reeks(uid, goal) from v;`;

const status = (titel: string) =>
  `select '»' || status from weekly_goals where title = '${titel}' and goal_id = (select goal from v);`;
const PUNTEN = `select '»punten ' || coalesce(sum(delta), 0) from points_ledger where user_id = (select uid from v);`;
const REEKS = `select '»reeks ' || current_streak from user_streaks where goal_id = (select goal from v);`;
/** De pauzes als `begin..eind`, in dagen vanaf `peil`. */
const pauzes = (peil: IsoDate) => `
  select '»' || coalesce(string_agg((starts_cycle - '${peil}'::date) || '..' || (ends_cycle - '${peil}'::date),
    ' ' order by starts_cycle), 'geen') from breathers where goal_id = (select goal from v);`;

function uitkomsten(sql: string): string[] {
  return psql(`begin; ${sql} rollback;`)
    .split('\n')
    .filter((r) => r.startsWith('»'))
    .map((r) => r.slice(1));
}

const SOORTEN: readonly [string, number, number][] = [
  ['één week, loopt nu', 0, 0],
  ['drie weken, in de eerste week', 0, 2],
  ['drie weken, in de middelste week', -1, 1],
  ['drie weken, in de laatste week', -2, 0],
  ['één week, begint volgende week', 1, 1],
];

describe.skipIf(!beschikbaar)('QS8-978 — de adempauze verhuist mee met de week-startdag (0392)', () => {
  // ⚠️ `dezelfde dag` is de controle: zo loopt het zonder wissel af, en precies dat moet er mét wissel ook uitkomen.
  describe.each([GELIJK, LATER, EERDER])('$naam', (wissel) => {
    it.each(SOORTEN)('%s: evenveel weken vrijgesteld als ingesteld', (_, van, tot) => {
      const { oud, nieuw } = wissel;
      const vrij = (week: number) => (van <= week && week <= tot ? 'excused' : 'missed');
      const gemist = [0, 1].filter((w) => vrij(w) === 'missed').length;

      const uit = uitkomsten(`
        ${opzet(wissel)}
        ${pauze(wissel, van, tot)}
        ${verzet(oud, nieuw)}
        ${weekdoel('volgend', addDays(nieuw, 7))}
        ${sluitAf(addDays(nieuw, 14))}
        ${status('lopend')} ${status('volgend')} ${PUNTEN} ${REEKS}
      `);

      expect(uit).toEqual(['ok', vrij(0), vrij(1), `punten ${gemist === 0 ? 0 : -gemist}`, `reeks ${gemist === 0 ? 4 : 0}`]);
    });
  });

  describe.each([LATER, EERDER])('wat er op de oude datums blijft — $naam', (wissel) => {
    const { oud, nieuw } = wissel;

    it('de vorige week die de rollover nog niet sloot, blijft gedekt', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${weekdoel('vorig', addDays(oud, -7))} ${pauze(wissel, -1, 0)}
        ${verzet(oud, nieuw)} ${sluitAf(addDays(nieuw, 7))}
        ${status('vorig')} ${status('lopend')} ${PUNTEN}
        ${pauzes(nieuw)}
      `);
      const terug = -7 - (wissel === LATER ? 2 : -4);
      expect(uit).toEqual(['ok', 'excused', 'excused', 'punten 0', `${terug}..${terug} 0..0`]);
    });

    it('een zelf afgesloten weekdoel verhuist niet mee en blijft gedekt', () => {
      const uit = uitkomsten(`
        ${opzet(wissel, 'cancelled')} ${pauze(wissel, 0, 0)}
        ${verzet(oud, nieuw)} ${sluitAf(addDays(nieuw, 14))}
        ${status('lopend')} ${PUNTEN}
      `);
      expect(uit).toEqual(['ok', 'excused', 'punten 0']);
    });

    it('een ingediend weekdoel dat na de wissel weer open komt te staan, blijft gedekt', () => {
      const uit = uitkomsten(`
        ${opzet(wissel, 'pending')} ${pauze(wissel, 0, 0)}
        ${verzet(oud, nieuw)}
        update weekly_goals set status = 'todo' where title = 'lopend' and goal_id = (select goal from v);
        ${sluitAf(addDays(nieuw, 14))}
        ${status('lopend')} ${PUNTEN}
      `);
      expect(uit).toEqual(['ok', 'excused', 'punten 0']);
    });

    it('een weekdoel dat al voor volgende week klaarstond, blijft gedekt', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${weekdoel('klaargezet', addDays(oud, 7))} ${pauze(wissel, 0, 1)}
        ${verzet(oud, nieuw)} ${sluitAf(addDays(nieuw, 21))}
        ${status('lopend')} ${status('klaargezet')} ${PUNTEN}
      `);
      expect(uit).toEqual(['ok', 'excused', 'excused', 'punten 0']);
    });

    // ⚠️ De stand na een eerdere wissel, een week later: het ingediende weekdoel staat naast het raster van nu, tussen
    //    de vorige en de lopende week. De tijd is niet te verzetten, dus die stand staat er hier direct.
    it('een ingediend weekdoel van vóór een eerdere wissel blijft bij de volgende wissel gedekt', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${pauze(wissel, -1, 0)}
        set local session_replication_role = replica;
        ${weekdoel('eerder', addDays(oud, -3), 'pending')}
        set local session_replication_role = origin;
        ${verzet(oud, nieuw)}
        update weekly_goals set status = 'todo' where title = 'eerder' and goal_id = (select goal from v);
        ${sluitAf(addDays(nieuw, 7))}
        ${status('eerder')} ${status('lopend')} ${PUNTEN}
      `);
      expect(uit).toEqual(['ok', 'excused', 'excused', 'punten 0']);
    });

    it('zonder resten blijft het één pauze, met zijn oude instelmoment', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${pauze(wissel, 0, 2)}
        create temp table voor as select id, announced_at from breathers where goal_id = (select goal from v);
        ${verzet(oud, nieuw)} ${pauzes(nieuw)}
        select '»' || count(*) from breathers b join voor using (id, announced_at);
      `);
      expect(uit).toEqual(['ok', '0..14', '1']);
    });

    it('een gesplitste pauze houdt op allebei de rijen het oude instelmoment', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${pauze(wissel, -1, 0)}
        ${verzet(oud, nieuw)}
        select '»' || count(*) || ' ' || count(distinct announced_at) || ' ' || bool_and(announced_at < now() - interval '39 days')
          from breathers where goal_id = (select goal from v);
      `);
      expect(uit).toEqual(['ok', '2 1 true']);
    });

    it('heen en terug verzetten geeft dezelfde weken terug, ook met een rest op de lopende week', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${weekdoel('afgesloten', oud, 'cancelled')} ${pauze(wissel, 0, 1)}
        ${verzet(oud, nieuw)} ${verzet(nieuw, oud)} ${pauzes(oud)}
      `);
      expect(uit).toEqual(['ok', 'ok', '0..7']);
    });

    it('een pauze die voorbij is en de pauze van een ander blijven staan', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${pauze(wissel, -2, -1)}
        insert into goals (owner_id, title, target_date) select bud, 'Van buddy', current_date + 400 from v;
        insert into breathers (user_id, goal_id, starts_cycle, ends_cycle)
          select bud, (select id from goals where owner_id = bud), '${oud}', '${oud}' from v;
        ${verzet(oud, nieuw)} ${pauzes(oud)}
        select '»' || (starts_cycle - '${oud}'::date) || '..' || (ends_cycle - '${oud}'::date)
          from breathers where user_id = (select bud from v);
      `);
      expect(uit).toEqual(['ok', '-14..-7', '0..0']);
    });
  });

  it('een geweigerde wissel laat de pauze staan', () => {
    const { oud, nieuw } = LATER;
    const uit = uitkomsten(`
      ${opzet(LATER)} ${pauze(LATER, 0, 1)}
      ${verzet(oud, addDays(nieuw, 7))} ${pauzes(oud)}
    `);
    expect(uit).toEqual(['cyclus_bevat_vandaag_niet', '0..7']);
  });
});
