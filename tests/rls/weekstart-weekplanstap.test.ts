import { afterEach, describe, expect, it } from 'vitest';

import { addDays, localDateIn, now, weekdayOf, type IsoDate } from '../../src/shared/time';

import { proefCode } from './proefid';
import { ANTWOORD_NEE, psql, psqlParallel, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Je week-startdag verzetten met een weekplanstap die al gestart is — QS8-1010, migratie 0406.
 *
 * ⚠️⚠️ **De naad: `zet_week_startdag()`, `activeer_weekplanstap()` en `sluit_verstreken_weken_af()`.** Elk van de drie
 *    klopte. Samen zetten ze na een wissel een tweede stap in dezelfde week, en dan kostte een week twee punten.
 *    Daarom loopt deze suite van het verzetten tot `points_ledger`.
 *
 * ⚠️ **De rasters hangen aan vandaag en niet aan een vaste weekdag**, zoals in `weekstart-klaargezet.test.ts`.
 *
 * Alles op één toets na draait in een transactie die terugrolt. De ijking staat in het beslisdocument.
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

/** Eigenaar met een plan van drie stappen, en een buddy (zonder buddy boekt een gemiste week geen minpunt). */
function opzet({ oud }: Pick<Wissel, 'oud'>): string {
  return `
    create temp table v (uid uuid, bud uuid, goal uuid, grp uuid default gen_random_uuid());
    grant select on v to authenticated;
    insert into v (uid, bud) values (
      shim_maak_gebruiker('wp-eig@proef.test', 'Eig'), shim_maak_gebruiker('wp-bud@proef.test', 'Bud'));
    update profiles set tz = '${TZ}', week_start_day = ${weekdayOf(oud)} where id in (select uid from v union select bud from v);
    insert into goals (owner_id, title, target_date) select uid, 'Doel', current_date + 400 from v;
    update v set goal = (select id from goals where owner_id = (select uid from v));
    insert into groups (id, name, created_by, invite_code, tz) select grp, 'G', bud, '${proefCode('wp', 1)}', '${TZ}' from v;
    insert into group_members (group_id, user_id, role, status)
      select grp, bud, 'admin', 'active' from v union all select grp, uid, 'member', 'active' from v;
    ${ANTWOORD_NEE} insert into goal_group_links (goal_id, group_id) select goal, grp from v;
    insert into weekly_plan_steps (goal_id, order_index, title) select goal, k, 'stap ' || k from v, generate_series(1, 3) k;
  `;
}

/** Wat de rollover doet: de eerstvolgende stap van dit doel in de week die op `start` begint. */
const rollover = (start: IsoDate) =>
  `select '»' || coalesce(r ->> 'reason', r -> 'weekdoel' ->> 'title')
     from (select activeer_weekplanstap(goal, '${start}') as r from v) s;`;

const verzet = ({ oud, nieuw }: Pick<Wissel, 'oud' | 'nieuw'>) => `
  select set_config('request.jwt.claims',
    json_build_object('sub', (select uid from v), 'role', 'authenticated')::text, true);
  set local role authenticated;
  select '»' || coalesce(r ->> 'reason', 'verzet')
    from (select zet_week_startdag(${weekdayOf(nieuw)}::smallint, '${oud}', '${nieuw}') as r) s;
  reset role;
  select set_config('request.jwt.claims', '', true);`;

/** Zonder de triggers: hoe een week ingediend of goedgekeurd raakt, is hier niet de vraag. */
const zetStatus = (status: string) => `
  set local session_replication_role = replica;
  update weekly_goals set status = '${status}' where goal_id = (select goal from v);
  set local session_replication_role = origin;`;

const sluitAf = (grens: IsoDate) => `
  select sluit_verstreken_weken_af((select uid from v), '${grens}');
  update weekpas_vensters set venster_tot = now() - interval '1 minute' where goal_id = (select goal from v);
  select herbereken_reeks(uid, goal) from v;`;

const OPEN = `select '»open ' || coalesce(string_agg(title || ' ' || cycle_start_date, ', ' order by cycle_start_date, title), 'geen')
  from weekly_goals where goal_id = (select goal from v) and status = 'todo';`;
const PUNTEN = `select '»punten ' || coalesce(sum(delta), 0) from points_ledger where user_id = (select uid from v);`;
const MERKTEKENS = `select '»merk ' || coalesce(string_agg(order_index || ':' || activated_cycle, ' ' order by order_index), 'geen')
  from weekly_plan_steps where goal_id = (select goal from v) and activated_cycle is not null;`;

function uitkomsten(sql: string): string[] {
  return psql(`begin; ${sql} rollback;`)
    .split('\n')
    .filter((r) => r.startsWith('»'))
    .map((r) => r.slice(1));
}

describe.skipIf(!beschikbaar)('QS8-1010 — een weekplanstap verhuist mee met de week-startdag (0406)', () => {
  it.each(ALLE_WISSELS)('$naam: er staat één stap open, en die week kost hooguit één punt', (wissel) => {
    const { oud, nieuw } = wissel;
    const uit = uitkomsten(`
      ${opzet(wissel)} ${rollover(oud)} ${verzet(wissel)} ${rollover(nieuw)} ${OPEN}
      ${sluitAf(addDays(nieuw, 7))} ${PUNTEN}
    `);
    expect(uit).toEqual(['stap 1', 'verzet', 'al_geactiveerd', `open stap 1 ${nieuw}`, 'punten -1']);
  });

  describe.each([LATER, EERDER])('$naam', (wissel) => {
    const { oud, nieuw } = wissel;

    // ⚠️ De toelating naast de weigering: het plan mag door een wissel niet stilvallen.
    it('de week erna komt stap 2 gewoon', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${rollover(oud)} ${verzet(wissel)} ${rollover(addDays(nieuw, 7))} ${MERKTEKENS}
      `);
      expect(uit).toEqual(['stap 1', 'verzet', 'stap 2', `merk 1:${nieuw} 2:${addDays(nieuw, 7)}`]);
    });

    // Besluit Quinten, 23-12-2026: één keer verzetten haalt de volgende stap niet naar voren.
    it.each([
      ['ingediend', zetStatus('pending')],
      ['goedgekeurd', zetStatus('approved')],
      ['weggegooid', 'delete from weekly_goals where goal_id = (select goal from v);'],
    ])('is stap 1 al %s, dan komt stap 2 ook pas de week erna', (_naam, handeling) => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${rollover(oud)} ${handeling}
        ${verzet(wissel)} ${rollover(nieuw)} ${rollover(addDays(nieuw, 7))}
      `);
      expect(uit).toEqual(['stap 1', 'verzet', 'al_geactiveerd', 'stap 2']);
    });

    it('een stap die al voor volgende week gestart is, houdt die week bezet', () => {
      const volgende = addDays(nieuw, 7);
      const uit = uitkomsten(`
        ${opzet(wissel)} ${rollover(addDays(oud, 7))} ${verzet(wissel)} ${rollover(volgende)} ${OPEN}
      `);
      expect(uit).toEqual(['stap 1', 'verzet', 'al_geactiveerd', `open stap 1 ${volgende}`]);
    });

    it('een rollover die het profiel van vóór het verzetten las, start niets op de oude week', () => {
      const uit = uitkomsten(`${opzet(wissel)} ${rollover(oud)} ${verzet(wissel)} ${rollover(oud)} ${OPEN}`);
      expect(uit).toEqual(['stap 1', 'verzet', 'ongeldige_cyclus', `open stap 1 ${nieuw}`]);
    });

    it('heen en terug verzetten zet het merkteken terug', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${rollover(oud)} ${verzet(wissel)} ${verzet({ oud: nieuw, nieuw: oud })}
        ${rollover(oud)} ${MERKTEKENS}
      `);
      expect(uit).toEqual(['stap 1', 'verzet', 'verzet', 'al_geactiveerd', `merk 1:${oud}`]);
    });

    it('een stap uit een voorbije week blijft geschiedenis', () => {
      const vorige = addDays(oud, -7);
      const uit = uitkomsten(`${opzet(wissel)} ${rollover(vorige)} ${verzet(wissel)} ${MERKTEKENS}`);
      expect(uit).toEqual(['stap 1', 'verzet', `merk 1:${vorige}`]);
    });

    // De toestand die de code van vóór 0406 kon achterlaten: twee stappen, de eerste op het andere raster.
    it('een achtergebleven merkteken op de nieuwe datum laat het verzetten niet mislukken', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)} ${rollover(oud)}
        update weekly_plan_steps set activated_cycle = '${nieuw}'
         where order_index = 2 and goal_id = (select goal from v);
        ${verzet(wissel)} ${rollover(nieuw)}
      `);
      expect(uit).toEqual(['stap 1', 'verzet', 'al_geactiveerd']);
    });

    it('het merkteken van een ander blijft staan', () => {
      const uit = uitkomsten(`
        ${opzet(wissel)}
        update goals set owner_id = (select bud from v) where id = (select goal from v);
        ${rollover(oud)} ${verzet(wissel)} ${MERKTEKENS}
      `);
      expect(uit).toEqual(['stap 1', 'verzet', `merk 1:${oud}`]);
    });
  });

  /**
   * Twee echte sessies. Het verzetten houdt zijn transactie open terwijl een rollover met de oude week binnenkomt.
   * Zonder het slot op het profiel leest die nog de oude startdag, en zet hij stap 2 naast stap 1.
   */
  describe('tegelijk', () => {
    const id = { uid: crypto.randomUUID(), goal: crypto.randomUUID() };
    afterEach(() => {
      psql(`delete from public.goals where id = '${id.goal}'; delete from auth.users where id = '${id.uid}';`);
    });

    const maakDoel = (oud: IsoDate) => psql(`
      insert into auth.users (id, email) values ('${id.uid}', 'wp-${id.uid}@proef.test');
      update public.profiles set tz = '${TZ}', week_start_day = ${weekdayOf(oud)} where id = '${id.uid}';
      insert into public.goals (id, owner_id, title, target_date) values ('${id.goal}', '${id.uid}', 'Doel', current_date + 60);
      insert into public.weekly_plan_steps (goal_id, order_index, title)
        select '${id.goal}', k, 'stap ' || k from generate_series(1, 2) k;
    `);

    it('een rollover met de oude week wacht op het verzetten en start dan niets', async () => {
      const { oud, nieuw } = LATER;
      maakDoel(oud);
      psql(`select public.activeer_weekplanstap('${id.goal}', '${oud}');`);
      const [verzetten, ronde] = await psqlParallel(
        [
          `begin;
           select set_config('request.jwt.claims', '{"sub":"${id.uid}","role":"authenticated"}', true);
           select public.zet_week_startdag(${weekdayOf(nieuw)}::smallint, '${oud}', '${nieuw}');
           select pg_sleep(2);
           commit;`,
          `select pg_sleep(0.7); select public.activeer_weekplanstap('${id.goal}', '${oud}');`,
        ],
        { gelijktijdig: 2 },
      );
      expect(verzetten).toContain('"ok": true');
      expect(ronde).toContain('ongeldige_cyclus');
      expect(psql(`select count(*) from public.weekly_goals where goal_id = '${id.goal}';`).trim()).toBe('1');
    }, 30_000);

    // De twee sloten van `bevries_belofteperiode()`, in haar volgorde, met een pauze ertussen.
    it('een stap starten en tegelijk een weekbelofte aangaan wachten niet op elkaar', async () => {
      const { oud } = LATER;
      maakDoel(oud);
      const [belofte, ronde] = await psqlParallel(
        [
          `begin;
           select 1 from public.goals where id = '${id.goal}' for no key update;
           select pg_sleep(2);
           select 'profiel' from public.profiles where id = '${id.uid}' for no key update;
           commit;`,
          `select pg_sleep(0.7); select public.activeer_weekplanstap('${id.goal}', '${oud}');`,
        ],
        { gelijktijdig: 2 },
      );
      expect(belofte).toContain('profiel');
      expect(ronde).toContain('"ok": true');
    }, 30_000);
  });
});
