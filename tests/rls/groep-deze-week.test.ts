import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { addDays, groupPeriod, localDateIn, now, type GroupClock, type IsoDate, type Weekday } from '../../src/shared/time';

import {
  adminDb,
  anonDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { ANTWOORD_NEE, psql, psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Wie is deze week al bezig — QS8-927, migratie 0374.
 *
 * ⚠️ **De belofte: "nog niet" bestaat alleen over iemand die daar ja op zei, en alleen over de lopende groepsweek.** Geen
 *    rij is iets anders dan `false`; elke weigering hieronder toetst dus op de rij en niet op de waarde.
 *
 * ⚠️ **Twee sloten achter elkaar maken het tweede onzichtbaar.** `groep_deelleden()` (0367) weigert team, automatisch,
 *    vindbaar en buitenstaander zelf al. `metOpenPoort()` vervangt die helper in een transactie die terugrolt door een
 *    versie die iedereen doorlaat; zo wordt het eigen slot van deze functie apart getoetst.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;

interface Rij {
  readonly user_id: string;
  readonly bezig: boolean;
}

const rpc = (wie: TestUser | null, naam: string, args: Record<string, unknown>) =>
  ((wie === null ? anonDb() : wie.db) as SupabaseClient).rpc(naam, args);

async function dezeWeek(kijker: TestUser, groep: string, start: string | null): Promise<readonly Rij[]> {
  const { data, error } = await rpc(kijker, 'groep_deze_week', { p_group_id: groep, p_period_start: start });
  if (error) throw new Error(`groep_deze_week: ${error.message}`);
  return data as readonly Rij[];
}

/**
 * Dezelfde vraag, met de poort van QS8-925 opengezet: iedereen in `group_members` deelt, sinds `sinds`. `vooraf` zet de
 * toestand die het eigen slot moet weigeren. Rolt altijd terug. De CHECK's op `groups`, triggers en foreign keys
 * staan daarbinnen uit, want zij verbieden de toestand al en dan is dit slot niet te toetsen.
 */
function metOpenPoort(
  kijker: string,
  groep: string,
  start: string,
  { vooraf = '', sinds = `'2020-01-01'::timestamptz` }: { readonly vooraf?: string; readonly sinds?: string } = {},
): string[] {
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
    select 'R:' || user_id || ':' || bezig from public.groep_deze_week('${groep}', '${start}');
    rollback;
  `)
    .split('\n')
    .filter((r) => r.startsWith('R:'))
    .map((r) => r.slice(2));
}

/** Een groepsklok waarin de lopende week `dagenOud` dagen geleden begon. */
function klokMetWeekVan(tz: string, dagenOud: number): { readonly klok: GroupClock; readonly start: IsoDate } {
  const start = addDays(localDateIn(tz, now()), -dagenOud);
  const dag = Number(psql(`select extract(dow from '${start}'::date)::int`)) as Weekday;
  return { klok: { huddleDay: dag, tz }, start };
}

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'groep-deze-week'))(
  'wie is deze week al bezig (QS8-927)',
  () => {
    let anna: TestUser; // maakt de groep en kijkt
    let bram: TestUser; // het lid waar het over gaat
    let cor: TestUser; // lid, zonder ja
    let eva: TestUser; // nergens lid
    let groep: string;
    let doel: string;
    let corsDoel: string;
    let start: IsoDate;

    /** Zet de groepsklok, wist de voltooiingen van Bram en geeft hem een ja van `sinds`. */
    function stel(tz: string, dagenOud: number, sinds = '2020-01-01'): IsoDate {
      const w = klokMetWeekVan(tz, dagenOud);
      // De week die de app zelf uitrekent is dezelfde die de database accepteert: dat is de naad.
      expect(groupPeriod(w.klok, now()).startDate).toBe(w.start);
      psql(`update groups set huddle_day = ${w.klok.huddleDay}, tz = '${tz}' where id = '${groep}'`);
      psql(`delete from completions where user_id in ('${bram.id}', '${cor.id}')`);
      psql(`delete from day_checkins where weekly_goal_id in (select id from weekly_goals where goal_id = '${doel}')`);
      psql(`update groep_toestemming set beantwoord_op = '${sinds}' where user_id = '${bram.id}'`);
      return w.start;
    }

    /** Dient voor Bram in op een SQL-tijdstip. `cycle` is de persoonlijke week, die hier niet mee mag tellen. */
    function dienIn(moment: string, goalId = doel, cycle = '2024-01-01', wie = bram): string {
      const week = psql(
        `insert into weekly_goals (goal_id, title, cycle_start_date) values ('${goalId}', 'DW ${Math.random()}', '${cycle}') returning id`,
      ).split('\n')[0];
      return psql(
        `insert into completions (weekly_goal_id, user_id, achieved_level, note, cycle_start_date, submitted_at)
         values ('${week}', '${wie.id}', 'ceiling', 'x', '${cycle}', ${moment}) returning id`,
      ).split('\n')[0] as string;
    }

    /** Een dagvinkje van Bram: de dag ligt in de persoonlijke week van `cycle`, het moment is wat telt. */
    function vinkAf(moment: string, cycle: string, goalId = doel): void {
      const week = psql(
        `insert into weekly_goals (goal_id, title, cycle_start_date) values ('${goalId}', 'DW ${Math.random()}', '${cycle}') returning id`,
      ).split('\n')[0];
      psql(`insert into day_checkins (weekly_goal_id, local_date, created_at) values ('${week}', '${cycle}', ${moment})`);
    }

    async function maakDoel(wie: TestUser, titel: string): Promise<string> {
      const r = await adminDb()
        .from('goals')
        .insert({ owner_id: wie.id, title: titel, target_date: '2030-01-01' })
        .select('id')
        .single();
      if (r.error) throw new Error(`doel: ${r.error.message}`);
      return r.data.id;
    }

    const vanBram = async (kijker = anna, week = start) =>
      (await dezeWeek(kijker, groep, week)).filter((r) => r.user_id === bram.id);

    beforeAll(async () => {
      [anna, bram, cor, eva] = await Promise.all([
        createTestUser('dw-anna'),
        createTestUser('dw-bram'),
        createTestUser('dw-cor'),
        createTestUser('dw-eva'),
      ]);
      const g = (await rpc(anna, 'create_group', { group_name: 'Deze week', zichtbaarheid: 'beschermd' })).data as {
        group: { id: string; invite_code: string };
      };
      groep = g.group.id;
      registreerGroep(groep);
      for (const lid of [bram, cor]) await rpc(lid, 'join_group_with_code', { code: g.group.invite_code });
      doel = await maakDoel(bram, 'Bram zijn doel');
      corsDoel = await maakDoel(cor, 'Cor zijn doel');
      psql(`${ANTWOORD_NEE} insert into goal_group_links (goal_id, group_id) values ('${doel}', '${groep}'), ('${corsDoel}', '${groep}')`);
      psql(`update goal_group_links set linked_at = '2020-01-01' where group_id = '${groep}'`);
      const ja = await rpc(bram, 'zet_groepstoestemming', { p_group_id: groep, p_antwoord: 'ja', p_tekstversie: 1 });
      expect(ja.data).toEqual({ ok: true, antwoord: 'ja' });
    }, SETUP_TIMEOUT);

    beforeEach(() => {
      start = stel('Europe/Amsterdam', 3);
    });

    afterAll(async () => {
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    it('zegt "nog niet" zonder indiening en "bezig" erna, in precies twee kolommen', async () => {
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: false }]);
      dienIn('now()');
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: true }]);
    }, TEST_TIMEOUT);

    it('geeft geen rij over een lid zonder ja, ook niet als het iets deed', async () => {
      dienIn('now()', corsDoel, '2024-01-01', cor);
      const alle = await dezeWeek(anna, groep, start);
      expect(alle.map((r) => r.user_id)).toEqual([bram.id]);
      expect((await dezeWeek(cor, groep, start)).map((r) => r.user_id)).toEqual([bram.id]);
    }, TEST_TIMEOUT);

    it('is na intrekken meteen weg', async () => {
      const zet = (a: string) => rpc(bram, 'zet_groepstoestemming', { p_group_id: groep, p_antwoord: a, p_tekstversie: 1 });
      await zet('nee');
      expect(await vanBram()).toEqual([]);
      await zet('ja');
      // Een nieuw ja: deze week begon ervoor, dus er is nog geen "nog niet".
      expect(await vanBram()).toEqual([]);
    }, TEST_TIMEOUT);

    it('geeft een buitenstaander en een uitgezet lid niets, en laat anon er niet bij', async () => {
      expect(await dezeWeek(eva, groep, start)).toEqual([]);
      psql(`update group_members set status = 'inactive' where group_id = '${groep}' and user_id = '${cor.id}'`);
      expect(await dezeWeek(cor, groep, start)).toEqual([]);
      psql(`update group_members set status = 'active' where group_id = '${groep}' and user_id = '${cor.id}'`);
      const uit = await rpc(null, 'groep_deze_week', { p_group_id: groep, p_period_start: start });
      expect(uit.error?.code).toBe('42501');
    }, TEST_TIMEOUT);

    it('heeft zijn eigen slot op team, automatisch, vindbaar, archief, lidmaatschap en een lege sinds', () => {
      const stand = (vooraf = '') => metOpenPoort(anna.id, groep, start, { vooraf });
      // Tegenproef: met de poort open ziet Anna ook Cor. Zonder deze regel bewijzen de nullen hieronder niets.
      expect(stand().sort()).toEqual([`${bram.id}:false`, `${cor.id}:false`].sort());

      const groepWordt = (zet: string) => stand(`update groups set ${zet} where id = '${groep}';`);
      expect(groepWordt('organization_id = gen_random_uuid()'), 'teamgroep').toEqual([]);
      expect(groepWordt('automatisch = true'), 'automatisch').toEqual([]);
      expect(groepWordt('ontdekbaar = true'), 'vindbaar').toEqual([]);
      expect(groepWordt('ooit_vindbaar = true'), 'ooit vindbaar').toEqual([]);
      expect(groepWordt(`status = 'archived'`), 'gearchiveerd').toEqual([]);

      expect(metOpenPoort(eva.id, groep, start), 'buitenstaander').toEqual([]);
      expect(metOpenPoort(anna.id, groep, start, { sinds: 'null::timestamptz' }), 'lege sinds').toEqual([]);
      expect(
        stand(`update group_members set status = 'inactive' where group_id = '${groep}' and user_id = '${cor.id}';`),
        'uitgezet lid',
      ).toEqual([`${bram.id}:false`]);
    }, TEST_TIMEOUT);

    it('telt een aandeel in een teamdoel nooit mee', () => {
      dienIn('now()');
      expect(metOpenPoort(anna.id, groep, start)).toContain(`${bram.id}:true`);
      const aandeel = `insert into team_goal_shares (team_goal_id, goal_id, user_id) values (gen_random_uuid(), '${doel}', '${bram.id}');`;
      // Ook op je eigen rij niet: die toont wat de groep van je ziet.
      for (const kijker of [anna.id, bram.id]) {
        expect(metOpenPoort(kijker, groep, start, { vooraf: aandeel })).toEqual([`${cor.id}:false`]);
      }
    }, TEST_TIMEOUT);

    it('laat zich niet terug of vooruit bladeren', async () => {
      for (const dagen of [-14, -7, 7, -1, 1]) expect(await vanBram(anna, addDays(start, dagen)), `${dagen}`).toEqual([]);
      expect(await dezeWeek(anna, groep, null)).toEqual([]);
      expect((await vanBram()).length).toBe(1);
    }, TEST_TIMEOUT);

    // Twee huddledagen en twee tijdzones die samen altijd in verschillende kalenderdagen of -uren zitten.
    it.each([
      ['Etc/GMT-14', 0],
      ['Etc/GMT-14', 6],
      ['Etc/GMT+12', 0],
      ['Etc/GMT+12', 6],
    ] as const)('telt vanaf de groepsgrens in %s, week van %i dagen oud', async (tz, oud) => {
      start = stel(tz, oud);
      const grens = `('${start}'::timestamp at time zone '${tz}')`;
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: false }]);
      dienIn(`${grens} - interval '1 second'`);
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: false }]);
      dienIn(grens);
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: true }]);
    }, TEST_TIMEOUT);

    it('telt een dagvinkje, op het moment van afvinken, en verraadt geen dag of aantal', async () => {
      const grens = `('${start}'::timestamp at time zone 'Europe/Amsterdam')`;
      vinkAf(`${grens} - interval '1 second'`, addDays(start, -7));
      expect(await vanBram(), 'voor de groepsweek afgevinkt').toEqual([{ user_id: bram.id, bezig: false }]);
      vinkAf(grens, start);
      const na = await vanBram();
      expect(na).toEqual([{ user_id: bram.id, bezig: true }]);
      vinkAf('now()', addDays(start, 1));
      expect(await vanBram(), 'een tweede vinkje verandert niets').toEqual(na);
      // De dagen zelf blijven van Bram.
      const dagen = await (anna.db as SupabaseClient).from('day_checkins').select('local_date, weekly_goals!inner(goal_id)').eq('weekly_goals.goal_id', doel);
      expect(dagen.error).toBeNull();
      expect(dagen.data).toEqual([]);
    }, TEST_TIMEOUT);

    it('telt een dagvinkje van vóór het ja of op een ander doel niet', async () => {
      const grens = `('${start}'::timestamp at time zone 'Europe/Amsterdam')`;
      vinkAf('now()', start, await maakDoel(bram, 'Nog een privé'));
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: false }]);
      vinkAf(`${grens} + interval '1 hour'`, start);
      psql(`update groep_toestemming set beantwoord_op = ${grens} + interval '1 day' where user_id = '${bram.id}'`);
      expect(await vanBram()).toEqual([]);
    }, TEST_TIMEOUT);

    it('kijkt naar het moment van indienen en niet naar de persoonlijke week', async () => {
      // Persoonlijke week van lang geleden, nu ingediend: dat is deze groepsweek iets doen.
      dienIn('now()', doel, '2024-01-07');
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: true }]);
      // En andersom: een persoonlijke week die nu loopt, ingediend vóór de groepsgrens.
      start = stel('Europe/Amsterdam', 0);
      dienIn(`('${start}'::timestamp at time zone 'Europe/Amsterdam') - interval '1 hour'`, doel, addDays(start, -1));
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: false }]);
    }, TEST_TIMEOUT);

    it('laat het ja niet terugwerken, en zegt in die week nooit "nog niet"', async () => {
      const grens = `('${start}'::timestamp at time zone 'Europe/Amsterdam')`;
      psql(`update groep_toestemming set beantwoord_op = ${grens} + interval '1 day' where user_id = '${bram.id}'`);
      expect(await vanBram(), 'net ja, niets gedaan').toEqual([]);
      dienIn(`${grens} + interval '1 hour'`);
      expect(await vanBram(), 'alleen vóór het ja iets gedaan').toEqual([]);
      dienIn(`${grens} + interval '25 hours'`);
      expect(await vanBram(), 'na het ja iets gedaan').toEqual([{ user_id: bram.id, bezig: true }]);

      start = stel('Europe/Amsterdam', 3);
      psql(`update groep_toestemming set beantwoord_op = ('${start}'::timestamp at time zone 'Europe/Amsterdam') where user_id = '${bram.id}'`);
      expect(await vanBram(), 'ja precies op de weekgrens').toEqual([{ user_id: bram.id, bezig: false }]);
    }, TEST_TIMEOUT);

    it('verraadt geen vraag om meer info en geen ingetrokken goedkeuring', async () => {
      const id = dienIn('now()');
      for (const status of ['approved', 'more_info']) {
        psql(
          `insert into completion_approvals (completion_id, approver_id, subject_id, group_id, status, comment)
           values ('${id}', '${anna.id}', '${bram.id}', '${groep}', '${status}', 'x')`,
        );
        expect(await vanBram(), status).toEqual([{ user_id: bram.id, bezig: true }]);
        psql(`delete from completion_approvals where completion_id = '${id}'`);
        expect(await vanBram(), `${status} weg`).toEqual([{ user_id: bram.id, bezig: true }]);
      }
    }, TEST_TIMEOUT);

    it('zegt niets over een doel buiten deze groep, en niets zonder gekoppeld doel', async () => {
      dienIn('now()', await maakDoel(bram, 'Privé'));
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: false }]);
      psql(`delete from goal_group_links where goal_id = '${doel}'`);
      expect(await vanBram()).toEqual([]);
      psql(`${ANTWOORD_NEE} insert into goal_group_links (goal_id, group_id) values ('${doel}', '${groep}')`);
      expect(await vanBram(), 'pas deze week gekoppeld').toEqual([]);
      psql(`update goal_group_links set linked_at = '2020-01-01' where goal_id = '${doel}'`);
      expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: false }]);
    }, TEST_TIMEOUT);

    it('zegt over iemand met een lopende pauze niets, ook niet als er toch iets gebeurde', async () => {
      const pauze = (van: IsoDate) =>
        psql(`insert into breathers (user_id, goal_id, starts_cycle, ends_cycle) values ('${bram.id}', '${doel}', '${van}', '${van}')`);
      try {
        pauze(addDays(start, -14)); // voorbij
        expect(await vanBram()).toEqual([{ user_id: bram.id, bezig: false }]);
        pauze(addDays(start, -3)); // een persoonlijke week die in deze groepsweek doorloopt
        expect(await vanBram()).toEqual([]);
        dienIn('now()');
        // Besluit V3 van 22-12-2026 (QS8-958, 0375): dan staat er alleen "Adempauze". Tot dan stond hier `bezig: true`.
        expect(await vanBram()).toEqual([]);
      } finally {
        psql(`delete from breathers where goal_id = '${doel}'`);
      }
    }, TEST_TIMEOUT);

    it('leest een afgesloten week niet terug nadat de huddledag verzet is', async () => {
      start = stel('Europe/Amsterdam', 0);
      const terug = addDays(start, -6);
      dienIn("now() - interval '4 days'"); // hoort bij de week die al dicht is
      const dag = Number(psql(`select extract(dow from '${terug}'::date)::int`));
      const uit = await rpc(anna, 'zet_huddledag', {
        p_group_id: groep, p_dag: dag, p_oude_start: start, p_nieuwe_start: terug, p_bevestigd: true,
      });
      expect(uit.data).toMatchObject({ ok: true });
      // De week is nu geldig, maar elk antwoord zou over de vorige gaan. Ook "wel": dan zegt een ontbrekende rij "niet".
      expect(await vanBram(anna, terug), 'met een indiening van vier dagen terug').toEqual([]);
      psql(`delete from completions where user_id = '${bram.id}'`);
      expect(await vanBram(anna, terug), 'zonder').toEqual([]);
      // Twee keer verzet: de laatste keer telt, dus ook niets van tussen de twee momenten in.
      psql(`insert into group_events (group_id, event_type, created_at) values ('${groep}', 'huddle_day_changed', now() - interval '2 days')`);
      dienIn("now() - interval '1 day'");
      expect(await vanBram(anna, terug), 'tussen twee keer verzetten in').toEqual([]);
      psql(`delete from completions where user_id = '${bram.id}'`);
      dienIn('now()');
      expect(await vanBram(anna, terug)).toEqual([{ user_id: bram.id, bezig: true }]);
      psql(`delete from group_events where group_id = '${groep}'`);
    }, TEST_TIMEOUT);

    it('kent maar één functie die de groepsklok van een bestaande groep wijzigt', () => {
      // `verzet_op` leunt op het spoor dat `zet_huddledag()` achterlaat. Een tweede schrijver zonder dat spoor opent de
      // afgesloten week weer, en daar wordt verder niets rood van.
      const schrijvers = psql(`
        select string_agg(distinct p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and regexp_replace(p.prosrc, '--[^\\n]*', '', 'g') ~* 'update\\s+(public\\.)?groups\\M[^;]*\\m(huddle_day|tz)\\s*='`);
      expect(schrijvers).toBe('zet_huddledag');
    });

    it('zegt niets over en tegen wie geblokkeerd is', async () => {
      psql(`insert into user_blocks (blocker_id, blocked_id) values ('${bram.id}', '${anna.id}')`);
      expect(await vanBram(anna)).toEqual([]);
      expect((await vanBram(cor)).length).toBe(1);
      psql(`delete from user_blocks where blocker_id = '${bram.id}'`);
    }, TEST_TIMEOUT);
  },
);
