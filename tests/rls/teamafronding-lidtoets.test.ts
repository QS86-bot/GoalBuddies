import { spawn, type ChildProcess } from 'node:child_process';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { PSQL_OMGEVING, psql, psqlBasisArgumenten } from './psql-stack';

/**
 * Een niet-lid neemt geen lock op een teamdoel — QS8-886 (0354), en 0353 voor de goedkeuring.
 *
 * De belofte: wie geen lid van de teamgroep is, krijgt `niet_toegestaan` zonder op het teamdoel te wachten. Anders
 * kan hij met een bekend id rijvergrendelingen nemen, en verraadt de wachttijd dat het id bestaat (securityreview
 * QS8-884, Laag 1).
 *
 * ⚠️ **Gemeten met een lock die een andere sessie vasthoudt**, en niet met een stopwatch op een vrije rij. Sessie C houdt
 *    het teamdoel `for update`. Een aanroep die eerst vergrendelt en dan pas toetst, wacht dan tot de `lock_timeout`
 *    van PostgREST (3 s, `55P03`); een aanroep die eerst toetst, antwoordt meteen. Zo hangt de uitslag niet van timing
 *    af.
 *
 * ⚠️ **De tegenproef staat erbij**: een lid dat intrekt wacht wél op C. Zonder die toets kon de lock er niet zijn en
 *    was elk "direct antwoord" groen zonder iets te meten.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 13-12-2026, lokale stack): zonder 0354 vallen de gevallen
 *    voor aanvragen en intrekken om met `55P03` na drie seconden; de goedkeuring (0353) blijft groen.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
const MERK = 'qs8886-teamdoelslot';
/** Ruim onder de `lock_timeout` van 3 s in `scripts/lokale-stack.sh`, ruim boven een gewone aanroep. */
const DIRECT_MS = 1_500;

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

const groepen: string[] = [];
const orgs: string[] = [];
let houder: ChildProcess | undefined;

function laatLos(): void {
  psql(`select pg_terminate_backend(pid) from pg_stat_activity where query like '%${MERK}%' and pid <> pg_backend_pid()`);
  houder?.kill('SIGKILL');
  houder = undefined;
}

/** Sessie C neemt het teamdoel `for update` en houdt het vast; geeft haar pid. */
async function houdVast(teamdoel: string): Promise<string> {
  houder = spawn('psql', psqlBasisArgumenten(), { env: PSQL_OMGEVING });
  houder.stdin?.write(
    `begin; select 1 from public.team_goals where id = '${teamdoel}' for update; select pg_sleep(30) /* ${MERK} */; rollback;\n`,
  );
  const houdt = await wachtTot(
    () => psql(`select count(*) from pg_stat_activity where query like '%${MERK}%' and state = 'active' and pid <> pg_backend_pid()`) !== '0',
    15_000,
  );
  expect(houdt, 'sessie C houdt het teamdoel niet vast; deze test meet dan niets').toBe(true);
  return psql(`select pid from pg_stat_activity where query like '%${MERK}%' and state = 'active' and pid <> pg_backend_pid() limit 1`);
}

describe.runIf(rlsTestsConfigured)('een niet-lid neemt geen lock op een teamdoel (QS8-886)', () => {
  let anna: TestUser; // organisatiebeheerder, geen lid van de teamgroep
  let bert: TestUser; // lid
  let xavi: TestUser; // lid, vraagt aan
  let vera: TestUser; // buitenstaander: geen organisatie, geen groep
  let doel: string;

  beforeAll(async () => {
    [anna, bert, xavi, vera] = await Promise.all([
      createTestUser('tglt-anna'),
      createTestUser('tglt-bert'),
      createTestUser('tglt-xavi'),
      createTestUser('tglt-vera'),
    ]);
    await laatOrganisatieAanmaken(anna);
    const org = ((await rpc(anna, 'maak_organisatie', { p_naam: 'Lidtoets BV' })).data as { organization_id: string }).organization_id;
    orgs.push(org);
    const code = ((await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string }).code;
    const team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Lidtoets' })).data as { group_id: string })
      .group_id;
    groepen.push(team);
    registreerGroep(team);
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', team).single();
    for (const wie of [bert, xavi]) {
      expect(okVan(await rpc(wie, 'word_organisatielid', { p_code: code }))).toBe(true);
      expect(okVan(await rpc(wie, 'join_group_with_code', { code: (g as { invite_code: string }).invite_code }))).toBe(true);
    }
    // anna maakte de teamgroep als organisatiebeheerder en is er geen lid van (zoals in QS8-891).

    const td = await rpc(bert, 'maak_teamdoel', { p_group_id: team, p_titel: 'Lidtoets', p_streefdatum: datum(90) });
    doel = (td.data as { team_goal_id: string }).team_goal_id;
    const aandeel = ((await rpc(xavi, 'neem_aandeel', { p_team_goal_id: doel })).data as { goal_id: string }).goal_id;
    const { data: m, error } = await xavi.db.from('milestones').insert({ goal_id: aandeel, title: 'Stap', order_index: 0 } as never).select('id').single();
    expect(error).toBeNull();
    expect((await xavi.db.from('milestones').update({ status: 'done' } as never).eq('id', (m as { id: string }).id)).error).toBeNull();
    expect(okVan(await rpc(xavi, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);
  }, SETUP_TIMEOUT);

  afterEach(() => {
    laatLos();
  });

  afterAll(async () => {
    laatLos();
    const admin = adminDb();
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

  const gevallen = [
    ['vraag_teamdoel_afronding', '0354'],
    ['trek_teamdoel_afronding_in', '0354'],
    ['keur_teamdoel_goed', '0353'],
  ] as const;

  for (const [functie, migratie] of gevallen) {
    it(`${functie} antwoordt een niet-lid direct, terwijl een ander het teamdoel vasthoudt (${migratie})`, async () => {
      await houdVast(doel);
      for (const wie of [vera, anna]) {
        const begin = Date.now();
        const a = await rpc(wie, functie, { p_team_goal_id: doel });
        const duur = Date.now() - begin;
        expect(a.error, `${functie} als ${wie === vera ? 'buitenstaander' : 'organisatiebeheerder'}: ${JSON.stringify(a)}`).toBeNull();
        expect(a.data).toEqual({ ok: false, reason: 'niet_toegestaan' });
        expect(duur, `${functie} wachtte ${duur} ms op de lock`).toBeLessThan(DIRECT_MS);
      }
    }, TEST_TIMEOUT);
  }

  it('tegenproef: een lid wacht wél op het teamdoel dat sessie C vasthoudt', async () => {
    const pidC = await houdVast(doel);
    // ⚠️ `.then()`: een verzoek van supabase-js vertrekt pas als iemand erop wacht (QS8-888).
    const intrekking = bert.db.rpc('trek_teamdoel_afronding_in' as never, { p_team_goal_id: doel } as never).then((r) => r);
    const wacht = await wachtTot(
      () =>
        psql(
          `select count(*) from pg_stat_activity where query like '%trek_teamdoel_afronding_in%' and ${pidC} = any(pg_blocking_pids(pid)) and pid <> pg_backend_pid()`,
        ) !== '0',
      10_000,
    );
    expect(wacht, 'het lid wacht niet op sessie C; dan bewijst een direct antwoord hierboven niets').toBe(true);
    laatLos();
    const r = await intrekking;
    // bert is lid maar niet de aanvrager.
    expect(r.error).toBeNull();
    expect(r.data).toEqual({ ok: false, reason: 'niet_eigen_aanvraag' });
  }, TEST_TIMEOUT);
});
