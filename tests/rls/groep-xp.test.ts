import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { anonDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * XP en niveau van wie dat deelt — QS8-957, migratie 0370.
 *
 * ⚠️ **De belofte is tweeledig:** de groep krijgt een totaal en een niveau van wie ja zei, en het grootboek erachter blijft
 *    dicht. Met één losse rij is per week af te lezen of ze gehaald is, en of het de vloer of het plafond was.
 *
 * ⚠️ `metOpenPoort()` toetst het eigen slot achter `groep_deelleden()`, zoals in `groep-deze-week.test.ts`. Zonder die
 *    omweg vangt de helper elk geval al af en bewaakt de toets niets.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;

interface Rij {
  readonly user_id: string;
  readonly totaal: number;
  readonly niveau: number;
}

const rpc = (wie: TestUser | null, naam: string, args: Record<string, unknown>) =>
  ((wie === null ? anonDb() : wie.db) as SupabaseClient).rpc(naam, args);

async function xp(kijker: TestUser, groep: string, pagina: Record<string, number> = {}): Promise<readonly Rij[]> {
  const { data, error } = await rpc(kijker, 'groep_xp', { p_group_id: groep, ...pagina });
  if (error) throw new Error(`groep_xp: ${error.message}`);
  return data as readonly Rij[];
}

function metOpenPoort(kijker: string, groep: string, vooraf = ''): string[] {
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
      as $f$ select m.user_id, now() from group_members m where m.group_id = p_group_id $f$;
    select set_config('request.jwt.claims', json_build_object('sub', '${kijker}')::text, true);
    set local role authenticated;
    select 'R:' || user_id || ':' || totaal from public.groep_xp('${groep}');
    rollback;
  `)
    .split('\n')
    .filter((r) => r.startsWith('R:'))
    .map((r) => r.slice(2));
}

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'groep-xp'))('XP en niveau van een groepsgenoot (QS8-957)', () => {
  let anna: TestUser; // maakt de groep en kijkt; zei ja, maar zit met 10 XP onder de eerste drempel
  let bram: TestUser; // zei ja
  let cor: TestUser; // zei niets, heeft wel XP
  let dee: TestUser; // zei ja, één week
  let eva: TestUser; // nergens lid
  let groep: string;

  /** Boekt een gehaalde week langs de echte bron: de trigger op `points_ledger` maakt er XP van. */
  const boekWeek = (wie: TestUser, soort: 'ceiling' | 'floor') =>
    psql(`insert into points_ledger (user_id, delta, reason, ref_type, ref_id)
          values ('${wie.id}', ${soort === 'ceiling' ? 2 : 1}, 'completion_approved_${soort}', 'weekly_goal', gen_random_uuid())`);
  const zeg = async (wie: TestUser, antwoord: 'ja' | 'nee', groupId = groep) => {
    const { data } = await rpc(wie, 'zet_groepstoestemming', { p_group_id: groupId, p_antwoord: antwoord, p_tekstversie: 1 });
    expect(data).toEqual({ ok: true, antwoord });
  };
  const opVolgorde = (rijen: readonly Rij[]) => [...rijen].sort((a, b) => a.user_id.localeCompare(b.user_id));

  beforeAll(async () => {
    [anna, bram, cor, dee, eva] = (await Promise.all(['gx-anna', 'gx-bram', 'gx-cor', 'gx-dee', 'gx-eva'].map((n) => createTestUser(n)))) as [
      TestUser, TestUser, TestUser, TestUser, TestUser,
    ];
    const g = (await rpc(anna, 'create_group', { group_name: 'XP', zichtbaarheid: 'beschermd' })).data as {
      group: { id: string; invite_code: string };
    };
    groep = g.group.id;
    registreerGroep(groep);
    for (const lid of [bram, cor, dee]) await rpc(lid, 'join_group_with_code', { code: g.group.invite_code });
    for (const lid of [anna, bram, dee]) await zeg(lid, 'ja');
    for (const soort of ['ceiling', 'ceiling', 'floor'] as const) boekWeek(bram, soort);
    for (const lid of [cor, dee]) boekWeek(lid, 'ceiling');
    boekWeek(anna, 'floor');
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('geeft van wie ja zei precies drie kolommen, en van wie zweeg geen rij', async () => {
    const verwacht = opVolgorde([
      { user_id: bram.id, totaal: 50, niveau: 2 },
      { user_id: dee.id, totaal: 20, niveau: 1 },
    ]);
    expect(await xp(anna, groep)).toEqual(verwacht);
    expect(await xp(cor, groep), 'Cor mist zichzelf ook: je eigen rij toont wat de groep ziet').toEqual(verwacht);
  }, TEST_TIMEOUT);

  it('zwijgt over wie ja zei en nog geen niveau heeft: dat antwoord is anders uit de API te lezen', async () => {
    const eigen = ((await rpc(anna, 'mijn_xp', {})).data as Rij[])[0]!;
    expect({ totaal: eigen.totaal, niveau: eigen.niveau }, 'tegenproef').toEqual({ totaal: 10, niveau: 0 });
    expect((await xp(bram, groep)).map((r) => r.user_id)).not.toContain(anna.id);
    // Ook een bladerende kijker telt haar niet mee.
    expect(await xp(bram, groep, { p_limit: 1, p_offset: 2 })).toEqual([]);
  }, TEST_TIMEOUT);

  it('is hetzelfde getal en niveau als op het eigen scherm', async () => {
    const eigen = ((await rpc(bram, 'mijn_xp', {})).data as Rij[])[0]!;
    const inGroep = (await xp(anna, groep)).find((r) => r.user_id === bram.id);
    expect(inGroep).toEqual({ user_id: bram.id, totaal: eigen.totaal, niveau: eigen.niveau });
  }, TEST_TIMEOUT);

  it('telt werk niet mee: geen week op een aandeel en geen teambonus, op het eigen scherm wel', () => {
    const [doel, teamdoel, week] = Array.from({ length: 3 }, () => crypto.randomUUID());
    const regels = psqlMetInvoer(`
      begin;
      set local session_replication_role = replica;
      insert into goals (id, owner_id, title, target_date) values ('${doel}', '${bram.id}', 'Omzet', current_date + 90);
      insert into weekly_goals (id, goal_id, title, cycle_start_date, points_ceiling) values ('${week}', '${doel}', 'Bellen', current_date, 2);
      insert into team_goal_shares (team_goal_id, goal_id, user_id) values ('${teamdoel}', '${doel}', '${bram.id}');
      set local session_replication_role = origin;
      insert into points_ledger (user_id, delta, reason, ref_type, ref_id, seizoen) values
        ('${bram.id}', 2, 'completion_approved_ceiling', 'weekly_goal', '${week}', null),
        ('${bram.id}', 2, 'team_goal_bonus', 'team_goal', '${teamdoel}', '2020-01-01');
      select set_config('request.jwt.claims', json_build_object('sub', '${bram.id}')::text, true);
      set local role authenticated;
      select 'eigen:' || totaal from public.mijn_xp();
      select 'groep:' || totaal || ':' || niveau from public.groep_xp('${groep}') where user_id = '${bram.id}';
      rollback;
    `).split('\n');
    expect(regels.filter((r) => /^(eigen|groep):/.test(r))).toEqual(['eigen:90', 'groep:50:2']);
  }, TEST_TIMEOUT);

  it('daalt niet van een gemiste week', async () => {
    const voor = await xp(anna, groep);
    psql(`insert into points_ledger (user_id, delta, reason, ref_type, ref_id)
          values ('${bram.id}', -1, 'cycle_missed', 'weekly_goal', gen_random_uuid())`);
    expect(await xp(anna, groep)).toEqual(voor);
  }, TEST_TIMEOUT);

  it('laat het grootboek en de punten zelf dicht, ook van wie ja zei', async () => {
    for (const tabel of ['xp_grootboek', 'points_ledger'] as const) {
      const lees = (wie: TestUser) => (wie.db as SupabaseClient).from(tabel).select('id').eq('user_id', bram.id);
      expect((await lees(bram)).data?.length, `${tabel} eigenaar`).toBeGreaterThan(0);
      const ander = await lees(anna);
      expect(ander.error).toBeNull();
      expect(ander.data, `${tabel} groepsgenoot`).toEqual([]);
    }
  }, TEST_TIMEOUT);

  it('verdwijnt na intrekken en komt terug na een nieuw ja', async () => {
    await zeg(bram, 'nee');
    expect((await xp(anna, groep)).map((r) => r.user_id)).toEqual([dee.id]);
    await zeg(bram, 'ja');
    expect((await xp(anna, groep)).map((r) => r.user_id).sort()).toEqual([bram.id, dee.id].sort());
  }, TEST_TIMEOUT);

  it('geldt per groep: een ja hier opent niets in een andere groep', async () => {
    const elders = (await rpc(anna, 'create_group', { group_name: 'Elders', zichtbaarheid: 'beschermd' })).data as {
      group: { id: string; invite_code: string };
    };
    registreerGroep(elders.group.id);
    await rpc(bram, 'join_group_with_code', { code: elders.group.invite_code });
    expect(await xp(anna, elders.group.id)).toEqual([]);
  }, TEST_TIMEOUT);

  it('zwijgt over iemand die je blokkeerde of die jou blokkeerde', async () => {
    for (const [wie, wat] of [[anna, bram], [bram, anna]] as const) {
      psql(`insert into user_blocks (blocker_id, blocked_id) values ('${wie.id}', '${wat.id}')`);
      expect((await xp(anna, groep)).map((r) => r.user_id)).toEqual([dee.id]);
      psql(`delete from user_blocks where blocker_id = '${wie.id}'`);
    }
  }, TEST_TIMEOUT);

  it('bladert, met een plafond en zonder fout op een onzinnige grens', async () => {
    const alles = await xp(anna, groep);
    expect(alles).toHaveLength(2);
    expect(await xp(anna, groep, { p_limit: 1 })).toEqual([alles[0]]);
    expect(await xp(anna, groep, { p_limit: 1, p_offset: 1 })).toEqual([alles[1]]);
    expect(await xp(anna, groep, { p_limit: -5 })).toEqual([]);
    expect(await xp(anna, groep, { p_limit: 100_000, p_offset: -1 })).toEqual(alles);
    expect(psql(`select pg_get_functiondef('public.groep_xp(uuid,integer,integer)'::regprocedure)`)).toMatch(/least\(coalesce\(p_limit, 20\), 50\)/);
  }, TEST_TIMEOUT);

  it('geeft een buitenstaander en een uitgezet lid niets, en laat anon er niet bij', async () => {
    expect(await xp(eva, groep)).toEqual([]);
    const corWordt = (status: string) => psql(`update group_members set status = '${status}' where group_id = '${groep}' and user_id = '${cor.id}'`);
    corWordt('inactive');
    expect(await xp(cor, groep)).toEqual([]);
    corWordt('active');
    expect(await xp(cor, groep)).toHaveLength(2);
    expect((await rpc(null, 'groep_xp', { p_group_id: groep })).error?.code).toBe('42501');
  }, TEST_TIMEOUT);

  it('heeft zijn eigen slot op team, automatisch, vindbaar, archief en lidmaatschap', () => {
    const drie = [`${bram.id}:50`, `${cor.id}:20`, `${dee.id}:20`].sort();
    expect(metOpenPoort(anna.id, groep).sort(), 'tegenproef').toEqual(drie);
    const groepWordt = (zet: string) => metOpenPoort(anna.id, groep, `update groups set ${zet} where id = '${groep}';`);
    expect(groepWordt('organization_id = gen_random_uuid()'), 'teamgroep').toEqual([]);
    expect(groepWordt('automatisch = true'), 'automatisch').toEqual([]);
    expect(groepWordt('ontdekbaar = true'), 'vindbaar').toEqual([]);
    expect(groepWordt('ooit_vindbaar = true'), 'ooit vindbaar').toEqual([]);
    expect(groepWordt(`status = 'archived'`), 'gearchiveerd').toEqual([]);
    expect(metOpenPoort(eva.id, groep), 'buitenstaander').toEqual([]);
    expect(
      metOpenPoort(anna.id, groep, `update group_members set status = 'inactive' where group_id = '${groep}' and user_id = '${cor.id}';`).sort(),
      'uitgezet lid',
    ).toEqual(drie.filter((r) => !r.startsWith(cor.id)));
  }, TEST_TIMEOUT);
});
