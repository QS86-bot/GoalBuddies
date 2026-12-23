import { spawn, type ChildProcess } from 'node:child_process';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { PSQL_OMGEVING, psql, psqlBasisArgumenten } from './psql-stack';

/**
 * Intrekken en goedkeuren tegelijk: wie als tweede komt, ziet de stand van de eerste — QS8-887 (regel 18, de naad).
 *
 * De kop van 0360 belooft het: `trek_teamdoel_afronding_in()` en `keur_teamdoel_goed()` nemen allebei het teamdoel
 * `for update`, dus na een goedkeuring krijgt de intrekking `niet_actief` en na een intrekking krijgt de goedkeuring
 * `niet_gevraagd`. Tot dit bestand werd dat nergens met twee gelijktijdige sessies gemeten (securityreview QS8-884,
 * Laag 3); haalde een refactor `for update` uit een van de twee, dan bleef de suite groen.
 *
 * ⚠️ **De volgorde wordt niet aan de klok overgelaten.** Sessie C houdt het teamdoel `for update` vast. Eerst gaat de
 *    ene aanroep in de rij staan, dan de andere; laat C los, dan krijgt Postgres ze in die volgorde. Zo meet elke run
 *    hetzelfde.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 13-12-2026, lokale stack): zonder `for update` in
 *    `trek_teamdoel_afronding_in()` leest de intrekking de aanvraag zonder te wachten, wacht pas bij haar `update`, en
 *    meldt daarna `ok` over een teamdoel dat al afgerond is; het eerste geval wordt rood ("expected { ok: true } to
 *    deeply equal { ok: false, reason: 'niet_actief' }").
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
const MERK = 'qs8887-teamdoelslot';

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

/** Wacht er een sessie met `functie` in haar verzoek op een lock? */
function wachtOpLock(functie: string): boolean {
  return (
    psql(
      `select count(*) from pg_stat_activity where query like '%${functie}%' and cardinality(pg_blocking_pids(pid)) > 0 and pid <> pg_backend_pid()`,
    ) !== '0'
  );
}

const groepen: string[] = [];
const orgs: string[] = [];
let houder: ChildProcess | undefined;

function laatLos(): void {
  psql(`select pg_terminate_backend(pid) from pg_stat_activity where query like '%${MERK}%' and pid <> pg_backend_pid()`);
  houder?.kill('SIGKILL');
  houder = undefined;
}

async function houdVast(teamdoel: string): Promise<void> {
  houder = spawn('psql', psqlBasisArgumenten(), { env: PSQL_OMGEVING });
  houder.stdin?.write(
    `begin; select 1 from public.team_goals where id = '${teamdoel}' for update; select pg_sleep(30) /* ${MERK} */; rollback;\n`,
  );
  const houdt = await wachtTot(
    () => psql(`select count(*) from pg_stat_activity where query like '%${MERK}%' and state = 'active' and pid <> pg_backend_pid()`) !== '0',
    15_000,
  );
  expect(houdt, 'sessie C houdt het teamdoel niet vast; deze test meet dan niets').toBe(true);
}

describe.runIf(rlsTestsConfigured)('intrekken en goedkeuren tegelijk (QS8-887)', () => {
  let anna: TestUser; // organisatiebeheerder, geen lid
  let bert: TestUser; // keurt goed
  let xavi: TestUser; // vraagt aan en trekt in
  let team: string;

  /** Een teamdoel met een stap van xavi en een open aanvraag van xavi. */
  async function teamdoelMetAanvraag(titel: string): Promise<string> {
    const td = await rpc(bert, 'maak_teamdoel', { p_group_id: team, p_titel: titel, p_streefdatum: datum(90) });
    const doel = (td.data as { team_goal_id: string }).team_goal_id;
    const aandeel = ((await rpc(xavi, 'neem_aandeel', { p_team_goal_id: doel, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    const { data: m, error } = await xavi.db.from('milestones').insert({ goal_id: aandeel, title: 'Stap', order_index: 0 } as never).select('id').single();
    expect(error).toBeNull();
    expect((await xavi.db.from('milestones').update({ status: 'done' } as never).eq('id', (m as { id: string }).id)).error).toBeNull();
    expect(okVan(await rpc(xavi, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);
    return doel;
  }

  async function stand(doel: string): Promise<unknown> {
    const { data } = await adminDb()
      .from('team_goals' as never)
      .select('status, afronding_gevraagd_door, afronding_goedgekeurd_door')
      .eq('id' as never, doel as never)
      .single();
    return data;
  }

  beforeAll(async () => {
    [anna, bert, xavi] = await Promise.all([createTestUser('tgr-anna'), createTestUser('tgr-bert'), createTestUser('tgr-xavi')]);
    await laatOrganisatieAanmaken(anna);
    const org = ((await rpc(anna, 'maak_organisatie', { p_naam: 'Race BV' })).data as { organization_id: string }).organization_id;
    orgs.push(org);
    const code = ((await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string }).code;
    team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Race' })).data as { group_id: string }).group_id;
    groepen.push(team);
    registreerGroep(team);
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', team).single();
    for (const wie of [bert, xavi]) {
      expect(okVan(await rpc(wie, 'word_organisatielid', { p_code: code }))).toBe(true);
      expect(okVan(await rpc(wie, 'join_group_with_code', { code: (g as { invite_code: string }).invite_code }))).toBe(true);
    }
  }, SETUP_TIMEOUT);

  afterEach(() => {
    laatLos();
  });

  afterAll(async () => {
    laatLos();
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

  it('de goedkeuring eerst: de intrekking krijgt niet_actief en het teamdoel blijft af', async () => {
    const doel = await teamdoelMetAanvraag('Race goedkeuring eerst');
    await houdVast(doel);
    // ⚠️ `.then()`: een verzoek van supabase-js vertrekt pas als iemand erop wacht (QS8-888).
    const goedkeuring = bert.db.rpc('keur_teamdoel_goed' as never, { p_team_goal_id: doel } as never).then((r) => r);
    expect(await wachtTot(() => wachtOpLock('keur_teamdoel_goed'), 10_000), 'de goedkeuring staat niet in de rij').toBe(true);
    const intrekking = xavi.db.rpc('trek_teamdoel_afronding_in' as never, { p_team_goal_id: doel } as never).then((r) => r);
    expect(await wachtTot(() => wachtOpLock('trek_teamdoel_afronding_in'), 10_000), 'de intrekking staat niet in de rij').toBe(true);
    laatLos();

    const [k, t] = await Promise.all([goedkeuring, intrekking]);
    expect(k.error, JSON.stringify(k)).toBeNull();
    expect(k.data).toEqual({ ok: true });
    expect(t.error, JSON.stringify(t)).toBeNull();
    expect(t.data).toEqual({ ok: false, reason: 'niet_actief' });
    expect(await stand(doel)).toEqual({ status: 'completed', afronding_gevraagd_door: xavi.id, afronding_goedgekeurd_door: bert.id });
  }, TEST_TIMEOUT);

  it('de intrekking eerst: de goedkeuring krijgt niet_gevraagd en het teamdoel blijft open', async () => {
    const doel = await teamdoelMetAanvraag('Race intrekking eerst');
    await houdVast(doel);
    const intrekking = xavi.db.rpc('trek_teamdoel_afronding_in' as never, { p_team_goal_id: doel } as never).then((r) => r);
    expect(await wachtTot(() => wachtOpLock('trek_teamdoel_afronding_in'), 10_000), 'de intrekking staat niet in de rij').toBe(true);
    const goedkeuring = bert.db.rpc('keur_teamdoel_goed' as never, { p_team_goal_id: doel } as never).then((r) => r);
    expect(await wachtTot(() => wachtOpLock('keur_teamdoel_goed'), 10_000), 'de goedkeuring staat niet in de rij').toBe(true);
    laatLos();

    const [t, k] = await Promise.all([intrekking, goedkeuring]);
    expect(t.error, JSON.stringify(t)).toBeNull();
    expect(t.data).toEqual({ ok: true });
    expect(k.error, JSON.stringify(k)).toBeNull();
    expect(k.data).toEqual({ ok: false, reason: 'niet_gevraagd' });
    expect(await stand(doel)).toEqual({ status: 'active', afronding_gevraagd_door: null, afronding_goedgekeurd_door: null });
    const { data: bonus } = await adminDb().from('points_ledger').select('id').eq('ref_id', doel);
    expect(bonus).toEqual([]);
  }, TEST_TIMEOUT);
});
