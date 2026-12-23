import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { addDays, groupPeriod, localDateIn, now, userCycleOn, type IsoDate, type Weekday } from '../../src/shared/time';

import { adminDb, anonDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { ANTWOORD_NEE, psql, psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Wie heeft een adempauze of een weekpas — QS8-958, migratie 0375.
 *
 * ⚠️ **De belofte is een eigenschap van twee functies samen.** `groep_pauzes()` zwijgt over een pauze achteraf, en
 *    `groep_deze_week()` mag dat stilzwijgen niet verraden door zo iemand weg te laten. Die naad staat hieronder apart.
 *
 * ⚠️ `metOpenPoort()` toetst het eigen slot achter `groep_deelleden()`, zoals in `groep-deze-week.test.ts`.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;

interface Rij {
  readonly user_id: string;
  readonly soort: string;
}

const rpc = (wie: TestUser | null, naam: string, args: Record<string, unknown>) =>
  ((wie === null ? anonDb() : wie.db) as SupabaseClient).rpc(naam, args);

async function pauzes(kijker: TestUser, groep: string): Promise<readonly Rij[]> {
  const { data, error } = await rpc(kijker, 'groep_pauzes', { p_group_id: groep });
  if (error) throw new Error(`groep_pauzes: ${error.message}`);
  return data as readonly Rij[];
}

function metOpenPoort(kijker: string, groep: string, vooraf = '', sinds = `'2020-01-01'::timestamptz`): string[] {
  return psqlMetInvoer(`
    begin;
    set local session_replication_role = replica;
    do $d$ declare c text; begin
      for c in select conname from pg_constraint where conrelid = 'public.groups'::regclass and contype = 'c' loop
        execute format('alter table public.groups drop constraint %I', c);
      end loop;
    end $d$;
    ${vooraf}
    create or replace function public.groep_deelleden(p_group_id uuid) returns table (user_id uuid, sinds timestamptz)
      language sql stable security definer set search_path = public, pg_temp
      as $f$ select m.user_id, ${sinds} from group_members m where m.group_id = p_group_id $f$;
    select set_config('request.jwt.claims', json_build_object('sub', '${kijker}')::text, true);
    set local role authenticated;
    select 'R:' || user_id || ':' || soort from public.groep_pauzes('${groep}');
    rollback;
  `)
    .split('\n')
    .filter((r) => r.startsWith('R:'))
    .map((r) => r.slice(2));
}

const dow = (d: IsoDate) => Number(psql(`select extract(dow from '${d}'::date)::int`)) as Weekday;

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'groep-pauzes'))(
  'wie heeft een adempauze of een weekpas (QS8-958)',
  () => {
    let anna: TestUser; // maakt de groep en kijkt
    let bram: TestUser; // zei ja
    let cor: TestUser; // zei niets
    let eva: TestUser; // nergens lid
    let groep: string;
    let doel: string;
    let tweede: string;
    let corsDoel: string;
    let vandaag: IsoDate;

    const TZ = 'Europe/Amsterdam';
    const adempauze = [{ user_id: '', soort: 'adempauze' }];
    const weekpas = [{ user_id: '', soort: 'weekpas' }];

    async function maakDoel(wie: TestUser, titel: string): Promise<string> {
      const r = await adminDb().from('goals').insert({ owner_id: wie.id, title: titel, target_date: '2030-01-01' }).select('id').single();
      if (r.error) throw new Error(`doel: ${r.error.message}`);
      return r.data.id;
    }

    function pauzeer(van: IsoDate, tot: IsoDate = van, goalId = doel, wie = bram, aangekondigd = 'now()'): void {
      psql(`insert into breathers (user_id, goal_id, starts_cycle, ends_cycle, announced_at) values ('${wie.id}', '${goalId}', '${van}', '${tot}', ${aangekondigd})`);
    }

    function pas(week: IsoDate, moment = 'now()', event = 'spent', goalId = doel, wie = bram): void {
      psql(`insert into week_pass_events (user_id, goal_id, event, cycle_start_date, created_at) values ('${wie.id}', '${goalId}', '${event}', '${week}', ${moment})`);
    }

    beforeAll(async () => {
      [anna, bram, cor, eva] = await Promise.all(['gp-anna', 'gp-bram', 'gp-cor', 'gp-eva'].map((n) => createTestUser(n))) as [TestUser, TestUser, TestUser, TestUser];
      adempauze[0]!.user_id = weekpas[0]!.user_id = bram.id;
      const g = (await rpc(anna, 'create_group', { group_name: 'Pauzes', zichtbaarheid: 'beschermd' })).data as {
        group: { id: string; invite_code: string };
      };
      groep = g.group.id;
      registreerGroep(groep);
      for (const lid of [bram, cor]) await rpc(lid, 'join_group_with_code', { code: g.group.invite_code });
      [doel, tweede, corsDoel] = [await maakDoel(bram, 'Een'), await maakDoel(bram, 'Twee'), await maakDoel(cor, 'Cor')];
      for (const id of [doel, tweede, corsDoel]) psql(`${ANTWOORD_NEE} insert into goal_group_links (goal_id, group_id) values ('${id}', '${groep}')`);
      const ja = await rpc(bram, 'zet_groepstoestemming', { p_group_id: groep, p_antwoord: 'ja', p_tekstversie: 1 });
      expect(ja.data).toEqual({ ok: true, antwoord: 'ja' });
    }, SETUP_TIMEOUT);

    beforeEach(() => {
      const ids = `'${bram.id}', '${cor.id}'`;
      psql(`delete from breathers where user_id in (${ids})`);
      psql(`delete from week_pass_events where user_id in (${ids})`);
      psql(`delete from weekly_goals where goal_id in ('${doel}', '${tweede}', '${corsDoel}')`);
      psql(`update goals set status = 'active' where id in ('${doel}', '${tweede}')`);
      psql(`update goal_group_links set linked_at = '2020-01-01' where group_id = '${groep}'`);
      psql(`update groep_toestemming set beantwoord_op = '2020-01-01' where user_id = '${bram.id}'`);
      psql(`update profiles set tz = '${TZ}' where id in (${ids})`);
      vandaag = localDateIn(TZ, now());
    });

    afterAll(async () => {
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    it('noemt een lopende adempauze in precies twee kolommen, ook als het andere doel doorloopt', async () => {
      expect(await pauzes(anna, groep)).toEqual([]);
      pauzeer(vandaag);
      expect(await pauzes(anna, groep)).toEqual(adempauze);
      pauzeer(vandaag, vandaag, tweede);
      expect(await pauzes(anna, groep), 'twee doelen, één rij').toEqual(adempauze);
    }, TEST_TIMEOUT);

    it('volgt de eerste en de laatste dag van de pauze, en zwijgt over een voorbije en een geplande', async () => {
      for (const [van, tot, ziet] of [
        [-6, -6, true],
        [-7, -7, false],
        [-20, -6, true],
        [-21, -7, false],
        [1, 1, false],
      ] as const) {
        psql(`delete from breathers where user_id = '${bram.id}'`);
        pauzeer(addDays(vandaag, van), addDays(vandaag, tot));
        expect(await pauzes(anna, groep), `${van}..${tot}`).toEqual(ziet ? adempauze : []);
      }
    }, TEST_TIMEOUT);

    it('rekent met de kalender van het lid', async () => {
      // GMT-14 en GMT+12 liggen 26 uur uit elkaar, dus nooit op dezelfde kalenderdag.
      for (const tz of ['Etc/GMT-14', 'Etc/GMT+12']) {
        psql(`update profiles set tz = '${tz}' where id = '${bram.id}'`);
        const daar = localDateIn(tz, now());
        psql(`delete from breathers where user_id = '${bram.id}'`);
        pauzeer(daar);
        expect(await pauzes(anna, groep), `${tz} eerste dag`).toEqual(adempauze);
        psql(`delete from breathers where user_id = '${bram.id}'`);
        pauzeer(addDays(daar, 1));
        expect(await pauzes(anna, groep), `${tz} dag ervoor`).toEqual([]);
      }
    }, TEST_TIMEOUT);

    it('noemt een weekpas in de week erna, en geen dag langer', async () => {
      for (const [dagen, ziet] of [[-6, false], [-7, true], [-13, true], [-14, false]] as const) {
        psql(`delete from week_pass_events where user_id = '${bram.id}'`);
        pas(addDays(vandaag, dagen));
        expect(await pauzes(anna, groep), `${dagen}`).toEqual(ziet ? weekpas : []);
      }
    }, TEST_TIMEOUT);

    it('noemt alleen een weekpas die is ingezet, en laat hem staan als hij wordt teruggegeven', async () => {
      const week = addDays(vandaag, -7);
      pas(week, 'now()', 'earned');
      pas(week, 'now()', 'granted');
      expect(await pauzes(anna, groep), 'op voorraad').toEqual([]);
      pas(week);
      expect(await pauzes(anna, groep), 'ingezet').toEqual(weekpas);
      pas(week, 'now()', 'returned');
      expect(await pauzes(anna, groep), 'verdwijnen zou de pauze achteraf verraden').toEqual(weekpas);
    }, TEST_TIMEOUT);

    it('zegt niets over een weekpas voor een week die vóór het ja of vóór de koppeling begon, ook als hij later is ingezet', async () => {
      const week = addDays(vandaag, -7);
      pas(week);
      const middag = (d: IsoDate) => `'${d} 12:00'::timestamp at time zone '${TZ}'`;
      for (const [tabel, kolom, wie] of [
        ['groep_toestemming', 'beantwoord_op', `user_id = '${bram.id}'`],
        ['goal_group_links', 'linked_at', `goal_id = '${doel}'`],
      ]) {
        const zet = (d: IsoDate) => psql(`update ${tabel} set ${kolom} = ${middag(d)} where ${wie}`);
        zet(week);
        expect(await pauzes(anna, groep), `${kolom} op de eerste dag`).toEqual(weekpas);
        zet(addDays(week, 1));
        expect(await pauzes(anna, groep), `${kolom} een dag later`).toEqual([]);
        zet(vandaag);
        expect(await pauzes(anna, groep), `${kolom} na afloop, vóór het inzetten`).toEqual([]);
        zet('2020-01-01' as IsoDate);
      }
    }, TEST_TIMEOUT);

    it('kiest de adempauze als er ook een weekpas is', async () => {
      pas(addDays(vandaag, -7));
      pauzeer(vandaag, vandaag, tweede);
      expect(await pauzes(anna, groep)).toEqual(adempauze);
    }, TEST_TIMEOUT);

    it('zwijgt over een lid zonder ja en na intrekken', async () => {
      pauzeer(vandaag, vandaag, corsDoel, cor);
      pas(addDays(vandaag, -7), 'now()', 'spent', corsDoel, cor);
      expect(await pauzes(anna, groep)).toEqual([]);
      expect(await pauzes(cor, groep), 'ook op je eigen rij: die toont wat de groep ziet').toEqual([]);
      pauzeer(vandaag);
      const zet = (a: string) => rpc(bram, 'zet_groepstoestemming', { p_group_id: groep, p_antwoord: a, p_tekstversie: 1 });
      await zet('nee');
      expect(await pauzes(anna, groep)).toEqual([]);
      await zet('ja');
      expect(await pauzes(anna, groep)).toEqual(adempauze);
    }, TEST_TIMEOUT);

    it('zegt niets over een doel dat niet in deze groep staat of klaar is', async () => {
      // Gekoppeld aan een ándere groep, waar dezelfde mensen in zitten: dan is de koppelrij er wel, alleen niet hier.
      const elders = (await rpc(anna, 'create_group', { group_name: 'Elders', zichtbaarheid: 'beschermd' })).data as {
        group: { id: string; invite_code: string };
      };
      registreerGroep(elders.group.id);
      await rpc(bram, 'join_group_with_code', { code: elders.group.invite_code });
      const prive = await maakDoel(bram, 'Privé');
      psql(`${ANTWOORD_NEE} insert into goal_group_links (goal_id, group_id, linked_at) values ('${prive}', '${elders.group.id}', '2020-01-01')`);
      pauzeer(vandaag, vandaag, prive);
      pas(addDays(vandaag, -7), 'now()', 'spent', prive);
      expect(await pauzes(anna, groep)).toEqual([]);
      pauzeer(vandaag);
      psql(`update goals set status = 'completed' where id = '${doel}'`);
      expect(await pauzes(anna, groep), 'afgerond doel').toEqual([]);
    }, TEST_TIMEOUT);

    it('geeft een buitenstaander en een uitgezet lid niets, en laat anon er niet bij', async () => {
      pauzeer(vandaag);
      expect(await pauzes(eva, groep)).toEqual([]);
      psql(`update group_members set status = 'inactive' where group_id = '${groep}' and user_id = '${cor.id}'`);
      expect(await pauzes(cor, groep)).toEqual([]);
      psql(`update group_members set status = 'active' where group_id = '${groep}' and user_id = '${cor.id}'`);
      expect(await pauzes(cor, groep)).toEqual(adempauze);
      expect((await rpc(null, 'groep_pauzes', { p_group_id: groep })).error?.code).toBe('42501');
    }, TEST_TIMEOUT);

    it('laat de tabellen zelf dicht', async () => {
      pauzeer(vandaag);
      pas(addDays(vandaag, -7));
      for (const tabel of ['breathers', 'week_pass_events'] as const) {
        expect((await bram.db.from(tabel).select('id').eq('user_id', bram.id)).data?.length, `${tabel} eigenaar`).toBe(1);
        const ander = await anna.db.from(tabel).select('id').eq('user_id', bram.id);
        expect(ander.error).toBeNull();
        expect(ander.data, `${tabel} groepsgenoot`).toEqual([]);
      }
    }, TEST_TIMEOUT);

    it('heeft zijn eigen slot op team, automatisch, vindbaar, archief, lidmaatschap, teamaandeel en een lege sinds', () => {
      pauzeer(vandaag);
      pauzeer(vandaag, vandaag, corsDoel, cor);
      const beide = [`${bram.id}:adempauze`, `${cor.id}:adempauze`].sort();
      expect(metOpenPoort(anna.id, groep).sort(), 'tegenproef').toEqual(beide);

      const groepWordt = (zet: string) => metOpenPoort(anna.id, groep, `update groups set ${zet} where id = '${groep}';`);
      expect(groepWordt('organization_id = gen_random_uuid()'), 'teamgroep').toEqual([]);
      expect(groepWordt('automatisch = true'), 'automatisch').toEqual([]);
      expect(groepWordt('ontdekbaar = true'), 'vindbaar').toEqual([]);
      expect(groepWordt('ooit_vindbaar = true'), 'ooit vindbaar').toEqual([]);
      expect(groepWordt(`status = 'archived'`), 'gearchiveerd').toEqual([]);
      expect(metOpenPoort(eva.id, groep), 'buitenstaander').toEqual([]);
      expect(metOpenPoort(anna.id, groep, '', 'null::timestamptz'), 'lege sinds').toEqual([]);
      expect(
        metOpenPoort(anna.id, groep, `update group_members set status = 'inactive' where group_id = '${groep}' and user_id = '${cor.id}';`),
        'uitgezet lid',
      ).toEqual([`${bram.id}:adempauze`]);
      expect(
        metOpenPoort(anna.id, groep, `insert into team_goal_shares (team_goal_id, goal_id, user_id) values (gen_random_uuid(), '${doel}', '${bram.id}');`),
        'aandeel in een teamdoel',
      ).toEqual([`${cor.id}:adempauze`]);
    }, TEST_TIMEOUT);

    /**
     * ⚠️ **De naad.** De vorige persoonlijke week van Bram valt deels in de lopende groepsweek. Hij miste die week en zet er
     *    met de echte RPC een adempauze achteraf op. Geen van beide functies mag daarna iets anders zeggen dan ervoor.
     */
    it.each([[1, false], [3, false], [1, true], [3, true]])('verraadt een adempauze achteraf niet, met een weekstart van %i dagen geleden en een weekpas: %s', async (dagen, metPas) => {
      const tz = TZ;
      const startdag = dow(addDays(vandaag, -dagen));
      psql(`update profiles set week_start_day = ${startdag} where id = '${bram.id}'`);
      const cyclus = userCycleOn({ weekStartDay: startdag, tz }, vandaag);
      if (cyclus === null) throw new Error('geen cyclus');
      const vorige = addDays(cyclus.startDate, -7);
      // De groepsweek begon twee dagen vóór de persoonlijke week, dus de vorige persoonlijke week overlapt haar.
      const groepsstart = addDays(cyclus.startDate, -2);
      psql(`update groups set huddle_day = ${dow(groepsstart)}, tz = '${tz}' where id = '${groep}'`);
      const periode = groupPeriod({ huddleDay: dow(groepsstart), tz }, now());
      expect(periode.startDate).toBe(groepsstart);
      psql(`insert into weekly_goals (goal_id, title, cycle_start_date, status) values ('${doel}', 'Gemist', '${vorige}', 'missed')`);
      if (metPas) pas(vorige);
      psql(`delete from goal_group_links where goal_id = '${tweede}'`);

      const stand = async () => ({
        week: (await rpc(anna, 'groep_deze_week', { p_group_id: groep, p_period_start: periode.startDate })).data,
        pauze: await pauzes(anna, groep),
      });
      try {
        const voor = await stand();
        expect(voor).toEqual({ week: [{ user_id: bram.id, bezig: false }], pauze: metPas ? weekpas : [] });
        const gezet = await rpc(bram, 'plan_adempauze', { p_goal_id: doel, p_starts_cycle: vorige, p_ends_cycle: vorige });
        expect(gezet.data).toMatchObject({ ok: true });
        const terug = psql(`select count(*) from week_pass_events where user_id = '${bram.id}' and event = 'returned'`);
        expect(terug, 'de echte RPC geeft de pas terug').toBe(metPas ? '1' : '0');
        expect(await stand()).toEqual(voor);
      } finally {
        psql(`${ANTWOORD_NEE} insert into goal_group_links (goal_id, group_id) values ('${tweede}', '${groep}')`);
      }
    }, TEST_TIMEOUT);

    it('verraadt een geplande adempauze niet, en laat bij een lopende alleen dat woord over', async () => {
      const groepsstart = addDays(vandaag, -2);
      psql(`update groups set huddle_day = ${dow(groepsstart)}, tz = '${TZ}' where id = '${groep}'`);
      const week = async () => (await rpc(anna, 'groep_deze_week', { p_group_id: groep, p_period_start: groepsstart })).data;
      const nogNiet = [{ user_id: bram.id, bezig: false }];
      expect(await week()).toEqual(nogNiet);
      for (const id of [doel, tweede]) pauzeer(addDays(vandaag, 2), addDays(vandaag, 2), id);
      expect(await week(), 'gepland').toEqual(nogNiet);
      expect(await pauzes(anna, groep)).toEqual([]);

      // V3: één doel loopt nog door en er is al iets gedaan. De RPC geeft dan niet meer dan het scherm toont.
      psql(`delete from breathers where user_id = '${bram.id}'`);
      psql(`with w as (insert into weekly_goals (goal_id, title, cycle_start_date, status) values ('${tweede}', 'Loopt', '${vandaag}', 'pending') returning id)
            insert into completions (weekly_goal_id, user_id, achieved_level, note, cycle_start_date, submitted_at) select id, '${bram.id}', 'ceiling', 'gedaan', '${vandaag}', now() from w`);
      expect(await week()).toEqual([{ user_id: bram.id, bezig: true }]);
      pauzeer(vandaag);
      expect(await week(), 'lopend').toEqual([]);
      expect(await pauzes(anna, groep)).toEqual(adempauze);
    }, TEST_TIMEOUT);
  },
);
