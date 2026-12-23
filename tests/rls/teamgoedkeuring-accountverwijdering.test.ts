import { spawn, type ChildProcess } from 'node:child_process';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { PSQL_OMGEVING, psql, psqlBasisArgumenten } from './psql-stack';

/**
 * Een accountverwijdering en een teamgoedkeuring wachten op elkaar, maar lopen niet vast — QS8-891 (regel 18, de naad).
 *
 * De naad: twee correcte functies, `keur_teamdoel_goed()` en `verwijder_mijn_account()`, die dezelfde twee rijen in
 * omgekeerde volgorde vergrendelden. De goedkeuring nam het teamdoel (`for update`) en daarna, bij de bonusrij in
 * `points_ledger`, `profiles` van de aanvrager (`for key share`, de foreign key). De verwijdering neemt eerst
 * `profiles` (de cascade vanuit `auth.users`) en daarna het teamdoel: `afronding_gevraagd_door … on delete set null`
 * en de trigger van 0361. Postgres brak er dan één af met `40P01` (securityreview QS8-888, herreview Laag 1).
 *
 * ⚠️ **Het venster wordt hier opengezet met het bonusslot.** `keur_teamdoel_goed()` neemt per persoon
 *    `pg_advisory_xact_lock('teambonus:' || user_id)` vóór de bonusrij. Houdt sessie C dat slot voor de aanvrager vast,
 *    dan staat de goedkeuring stil met het teamdoel in de hand, precies tussen de twee locks van de cyclus. Zo is de
 *    volgorde elke run dezelfde en hangt de test niet van timing af. Het venster bestaat ook zonder C; C maakt het
 *    alleen breed.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 10-12-2026, lokale stack): op 0361, zonder de lockvolgorde
 *    van 0362, valt de verwijdering om met `40P01` ("deadlock detected") en slaagt de goedkeuring. Met 0362 slagen ze
 *    allebei.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 90_000;
const MERK = 'qs8891-bonusslot';

interface Antwoord {
  readonly data: unknown;
  readonly error: { code?: string; message?: string } | null;
}

async function rpc(wie: TestUser, naam: string, args: Record<string, unknown>): Promise<Antwoord> {
  const { data, error } = await wie.db.rpc(naam as never, args as never);
  return { data, error };
}

function okVan(a: Antwoord): boolean {
  return a.error === null && (a.data as { ok?: boolean } | null)?.ok === true;
}

function datum(dagen: number): string {
  return new Date(Date.now() + dagen * 86_400_000).toISOString().slice(0, 10);
}

async function wachtTot(vraag: () => boolean, ms: number): Promise<boolean> {
  const tot = Date.now() + ms;
  while (Date.now() < tot) {
    if (vraag()) return true;
    await new Promise((klaar) => setTimeout(klaar, 50));
  }
  return false;
}

/**
 * De pid van de sessie die op een lock wacht van `blokkeerder`, en wier verzoek `fragment` bevat.
 *
 * ⚠️ **Op `pg_blocking_pids` en niet op "er wacht iets met deze naam"** (securityreview QS8-891, L2). De poort draait
 *    andere suites tegelijk, en een accountverwijdering uit een ándere test die toevallig op een lock wacht, maakte die
 *    voorwaarde waar terwijl de eigen verwijdering nog niet bij `profiles` was. Dan meet de test de cyclus niet.
 */
function wachtOp(fragment: string, blokkeerder: string): string | null {
  const pid = psql(
    `select pid from pg_stat_activity where query like '%${fragment}%' and ${blokkeerder} = any(pg_blocking_pids(pid)) and pid <> pg_backend_pid() limit 1`,
  );
  return pid === '' ? null : pid;
}

const groepen: string[] = [];
const orgs: string[] = [];
let houder: ChildProcess | undefined;

describe.runIf(rlsTestsConfigured)('een accountverwijdering loopt niet vast op een teamgoedkeuring (QS8-891)', () => {
  let anna: TestUser; // organisatiebeheerder, geen lid
  let bert: TestUser; // keurt goed
  let xavi: TestUser; // vraagt de afronding aan, heeft een aandeel, en verwijdert zijn account
  let team: string;

  beforeAll(async () => {
    [anna, bert, xavi] = await Promise.all([
      createTestUser('tgav-anna'),
      createTestUser('tgav-bert'),
      createTestUser('tgav-xavi'),
    ]);
    await laatOrganisatieAanmaken(anna);
    const org = ((await rpc(anna, 'maak_organisatie', { p_naam: 'Lockcyclus BV' })).data as { organization_id: string }).organization_id;
    orgs.push(org);
    const code = ((await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string }).code;
    team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Lockcyclus' })).data as { group_id: string }).group_id;
    groepen.push(team);
    registreerGroep(team);
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', team).single();
    for (const wie of [bert, xavi]) {
      expect(okVan(await rpc(wie, 'word_organisatielid', { p_code: code }))).toBe(true);
      expect(okVan(await rpc(wie, 'join_group_with_code', { code: (g as { invite_code: string }).invite_code }))).toBe(true);
    }
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    houder?.kill('SIGKILL');
    const admin = adminDb();
    for (const wie of [bert, xavi]) await admin.from('points_ledger').delete().eq('user_id', wie.id);
    if (groepen.length > 0) {
      await admin.from('team_goals' as never).delete().in('group_id' as never, groepen as never);
      await admin.from('chat_messages').delete().in('group_id', groepen);
      await admin.from('group_events' as never).delete().in('group_id' as never, groepen as never);
      await admin.from('group_members').delete().in('group_id', groepen);
      await admin.from('groups').delete().in('id', groepen);
    }
    if (orgs.length > 0) {
      await admin.from('organization_members' as never).delete().in('organization_id' as never, orgs as never);
      await admin.from('organizations' as never).delete().in('id' as never, orgs as never);
    }
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('de aanvrager verwijdert zijn account terwijl een teamgenoot goedkeurt: allebei slagen, geen 40P01', async () => {
    // Een teamdoel met een stap van xavi en een aanvraag van xavi. Bert keurt goed.
    const td = await rpc(bert, 'maak_teamdoel', { p_group_id: team, p_titel: 'Lockcyclus', p_streefdatum: datum(90) });
    const doel = (td.data as { team_goal_id: string }).team_goal_id;
    const aandeel = ((await rpc(xavi, 'neem_aandeel', { p_team_goal_id: doel, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    const { data: m, error } = await xavi.db.from('milestones').insert({ goal_id: aandeel, title: 'Stap', order_index: 0 } as never).select('id').single();
    expect(error).toBeNull();
    expect((await xavi.db.from('milestones').update({ status: 'done' } as never).eq('id', (m as { id: string }).id)).error).toBeNull();
    expect(okVan(await rpc(xavi, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);

    // Sessie C houdt het bonusslot van xavi vast.
    houder = spawn('psql', psqlBasisArgumenten(), { env: PSQL_OMGEVING });
    houder.stdin?.write(
      `begin; select pg_advisory_xact_lock(hashtextextended('teambonus:${xavi.id}', 0)); select pg_sleep(20) /* ${MERK} */; rollback;\n`,
    );
    const houdt = await wachtTot(
      () => psql(`select count(*) from pg_stat_activity where query like '%${MERK}%' and state = 'active' and pid <> pg_backend_pid()`) !== '0',
      15_000,
    );
    expect(houdt, 'sessie C houdt het bonusslot niet vast; deze test meet dan niets').toBe(true);
    const pidC = psql(`select pid from pg_stat_activity where query like '%${MERK}%' and state = 'active' and pid <> pg_backend_pid() limit 1`);

    // Sessie B: de goedkeuring. Ze neemt het teamdoel en wacht dan op het bonusslot.
    // ⚠️ `.then()`: een verzoek van supabase-js vertrekt pas als iemand erop wacht (QS8-888).
    const goedkeuring = bert.db.rpc('keur_teamdoel_goed' as never, { p_team_goal_id: doel } as never).then((r) => r);
    let pidB: string | null = null;
    expect(
      await wachtTot(() => (pidB = wachtOp('keur_teamdoel_goed', pidC)) !== null, 10_000),
      'de goedkeuring wacht niet op het bonusslot van sessie C',
    ).toBe(true);

    // Sessie A: de accountverwijdering, langs de RPC die de app gebruikt. Ze moet nu ergens op wachten.
    const verwijdering = xavi.db.rpc('verwijder_mijn_account' as never).then((r) => r);
    expect(
      await wachtTot(() => pidB !== null && wachtOp('verwijder_mijn_account', pidB) !== null, 10_000),
      'de verwijdering wacht niet op de goedkeuring; deze test meet dan niets',
    ).toBe(true);

    // C laat los. Zonder vaste volgorde wil B nu `profiles` van xavi, die A vasthoudt, terwijl A op het teamdoel wacht.
    psql(`select pg_terminate_backend(pid) from pg_stat_activity where query like '%${MERK}%' and pid <> pg_backend_pid()`);
    houder.kill('SIGKILL');
    houder = undefined;

    const [b, a] = await Promise.all([goedkeuring, verwijdering]);
    expect(b.error?.code, `goedkeuring: ${JSON.stringify(b)}`).toBeUndefined();
    expect(a.error?.code, `verwijdering: ${JSON.stringify(a)}`).toBeUndefined();
    expect((b.data as { ok?: boolean } | null)?.ok).toBe(true);
    expect((a.data as { ok?: boolean } | null)?.ok).toBe(true);

    // Het teamdoel is af en blijft af; xavi bestaat niet meer.
    const { data: rij } = await adminDb().from('team_goals' as never).select('status').eq('id' as never, doel as never).single();
    expect(rij).toEqual({ status: 'completed' });
    const { data: profiel } = await adminDb().from('profiles').select('id').eq('id', xavi.id);
    expect(profiel).toEqual([]);
  }, TEST_TIMEOUT);
});
