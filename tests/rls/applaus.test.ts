import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  APPLAUS_PLAFOND,
  APPLAUS_SOORTEN,
  APPLAUS_WEIGERGRONDEN,
} from '../../src/modules/completions/applaus-schemas';

import {
  adminDb,
  anonDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { ANTWOORD_NEE, psql as psqlKaal, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Applaus op een goedgekeurde voltooiing — QS8-932, migratie 0382, rij 71 in 002.
 *
 * ⚠️ **Elke aanroep loopt met een echt JWT via PostgREST**, dezelfde weg als de
 *    knop in de chat. Alleen opbouw en controle van wat er fysiek staat gaan via
 *    psql als superuser.
 *
 * ⚠️ **De bevestigende toets staat eerst.** Elke weigering hieronder is gratis
 *    groen op een RPC die altijd `not_found` zegt; zonder `ok: true` vooraf
 *    bewijst de rest niets (regel 18, vraag 3).
 *
 * De belofte is een eigenschap van het geheel: *een derde lid kan met geen enkel
 *    verzoek zien wie wie applaus gaf, en applaus bestaat alleen op een positief
 *    signaal*. De naad is RPC → tabel → RLS-lezing, en de push-grens is
 *    tabel → `applaus_melding_voor()` → unieke index → trigger.
 */

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 30_000;

const psql = (sql: string) => psqlKaal(sql, { verbose: true });

const beschikbaar =
  rlsTestsConfigured &&
  stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'geef_applaus'", import.meta.url);

interface Antwoord {
  readonly data: unknown;
  readonly error: { readonly code?: string; readonly message: string } | null;
}

async function rpc(wie: TestUser, naam: string, args: Record<string, unknown> = {}): Promise<Antwoord> {
  const { data, error } = await wie.db.rpc(naam as never, args as never);
  return { data, error };
}

function uitkomst(a: Antwoord): string {
  if (a.error) return `fout ${a.error.code ?? '?'}`;
  const d = a.data as { ok?: boolean; reason?: string } | null;
  return d?.ok ? 'ok' : (d?.reason ?? 'null');
}

function applaus(wie: TestUser, completion: string, groep: string, soort: string): Promise<Antwoord> {
  return rpc(wie, 'geef_applaus', { p_completion_id: completion, p_group_id: groep, p_soort: soort });
}

async function maakGroep(eigenaar: TestUser, naam: string): Promise<{ id: string; code: string }> {
  const { data, error } = await eigenaar.db.rpc('create_group', { group_name: naam });
  if (error) throw new Error(`groep ${naam}: ${error.message}`);
  const uit = data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (uit.ok !== true || uit.group === undefined) throw new Error(`groep ${naam}: ${JSON.stringify(data)}`);
  registreerGroep(uit.group.id);
  return { id: uit.group.id, code: uit.group.invite_code };
}

async function doeMee(wie: TestUser, code: string): Promise<void> {
  expect(uitkomst(await rpc(wie, 'join_group_with_code', { code }))).toBe('ok');
}

/** Een doel in deze groep met één ingediende voltooiing (status `pending`). */
function maakVoltooiing(eigenaar: TestUser, groep: string, titel: string): string {
  const doel = psql(
    `insert into public.goals (owner_id, title, target_date)
     values ('${eigenaar.id}', '${titel}', current_date + 60) returning id`,
  );
  psql(`${ANTWOORD_NEE} insert into public.goal_group_links (goal_id, group_id) values ('${doel}', '${groep}')`);
  const week = psql(
    `insert into public.weekly_goals (goal_id, title, cycle_start_date)
     values ('${doel}', 'Week van ${titel}', current_date) returning id`,
  );
  return psql(
    `insert into public.completions (weekly_goal_id, user_id, achieved_level, note, cycle_start_date)
     values ('${week}', '${eigenaar.id}', 'ceiling', 'gedaan', current_date) returning id`,
  );
}

/** De buddy keurt goed met zijn eigen JWT; geeft de id van de goedkeuring. */
async function keurGoed(buddy: TestUser, completion: string, groep: string, eigenaar: TestUser): Promise<string> {
  const { data, error } = await buddy.db
    .from('completion_approvals')
    .insert({ completion_id: completion, approver_id: buddy.id, subject_id: eigenaar.id, group_id: groep, status: 'approved' } as never)
    .select('id')
    .single();
  if (error || data === null) throw new Error(`goedkeuren: ${error?.message}`);
  const stand = psql(
    `select w.status from public.completions c join public.weekly_goals w on w.id = c.weekly_goal_id where c.id = '${completion}'`,
  );
  expect(stand, 'de goedkeuring hoort het weekdoel op approved te zetten').toBe('approved');
  return (data as { id: string }).id;
}

/** Wat deze gebruiker leest, langs dezelfde RPC als het chatscherm. */
async function leesApplaus(wie: TestUser, completion: string): Promise<{ giver_id: string; soort: string }[]> {
  const a = await rpc(wie, 'applaus_bij', { p_completion_ids: [completion] });
  expect(a.error).toBeNull();
  return (a.data ?? []) as { giver_id: string; soort: string }[];
}

function telApplaus(waar: string): number {
  return Number(psql(`select count(*) from public.completion_applause where ${waar}`));
}

describe.skipIf(!beschikbaar)('applaus op een goedgekeurde voltooiing', () => {
  let alice: TestUser; // eigenaar
  let bob: TestUser; // gever
  let carol: TestUser; // derde lid
  let dave: TestUser; // buitenstaander
  let eve: TestUser; // lid, geblokkeerd door alice
  let frank: TestUser; // lid op zijn plafond
  let groep: string;
  let goedgekeurd: string; // alice, approved
  let wachtend: string; // alice, pending
  let ingetrokken: string; // alice, approved en daarna ingetrokken
  const organisaties: string[] = [];
  const groepen: string[] = [];

  beforeAll(async () => {
    [alice, bob, carol, dave, eve, frank] = await Promise.all([
      createTestUser('applaus-alice'),
      createTestUser('applaus-bob'),
      createTestUser('applaus-carol'),
      createTestUser('applaus-dave'),
      createTestUser('applaus-eve'),
      createTestUser('applaus-frank'),
    ]);
    const g = await maakGroep(alice, 'Applausgroep');
    groep = g.id;
    groepen.push(groep);
    for (const wie of [bob, carol, eve, frank]) await doeMee(wie, g.code);
    groepen.push((await maakGroep(dave, 'Andere groep')).id);

    goedgekeurd = maakVoltooiing(alice, groep, 'Goedgekeurd');
    await keurGoed(bob, goedgekeurd, groep, alice);
    wachtend = maakVoltooiing(alice, groep, 'Wachtend');
    ingetrokken = maakVoltooiing(alice, groep, 'Ingetrokken');
    const goedkeuring = await keurGoed(bob, ingetrokken, groep, alice);
    expect(uitkomst(await applaus(carol, ingetrokken, groep, 'sterk'))).toBe('ok');
    expect(uitkomst(await rpc(bob, 'trek_goedkeuring_in', { p_approval_id: goedkeuring }))).toBe('ok');

    expect(uitkomst(await rpc(alice, 'blokkeer', { p_user: eve.id }))).toBe('ok');
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    const admin = adminDb();
    if (groepen.length > 0) {
      await admin.from('group_members').delete().in('group_id', groepen);
      await admin.from('groups').delete().in('id', groepen);
    }
    if (organisaties.length > 0) {
      await admin.from('organization_members' as never).delete().in('organization_id' as never, organisaties as never);
      await admin.from('organizations' as never).delete().in('id' as never, organisaties as never);
    }
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('een lid geeft applaus op een goedgekeurde voltooiing, één keer per soort', async () => {
    expect(uitkomst(await applaus(bob, goedgekeurd, groep, 'applaus'))).toBe('ok');
    expect(uitkomst(await applaus(bob, goedgekeurd, groep, 'applaus'))).toBe('already');
    expect(uitkomst(await applaus(bob, goedgekeurd, groep, 'top'))).toBe('ok');
    expect(telApplaus(`completion_id = '${goedgekeurd}' and giver_id = '${bob.id}'`)).toBe(2);
    // De ontvanger is de eigenaar van het doel, gevuld door de RPC en niet door de client.
    expect(psql(`select distinct receiver_id from public.completion_applause where completion_id = '${goedgekeurd}'`)).toBe(alice.id);
  }, TEST_TIMEOUT);

  it('weigert een soort buiten de lijst; geen vrije invoer', async () => {
    expect(uitkomst(await applaus(bob, goedgekeurd, groep, 'bravo'))).toBe('onbekende_soort');
    expect(uitkomst(await applaus(bob, goedgekeurd, groep, '👏'))).toBe('onbekende_soort');
  }, TEST_TIMEOUT);

  it('weigert applaus op je eigen voltooiing, ook buiten de RPC om', async () => {
    expect(uitkomst(await applaus(alice, goedgekeurd, groep, 'sterk'))).toBe('eigen_voltooiing');
    expect(() =>
      psql(`insert into public.completion_applause (completion_id, giver_id, receiver_id, group_id, soort)
            values ('${goedgekeurd}', '${alice.id}', '${alice.id}', '${groep}', 'sterk')`),
    ).toThrow(/completion_applause_niet_jezelf/);
  }, TEST_TIMEOUT);

  it('bestaat alleen op een positief signaal: niet op pending en niet na een intrekking', async () => {
    expect(uitkomst(await applaus(bob, wachtend, groep, 'applaus'))).toBe('not_found');
    expect(uitkomst(await applaus(carol, ingetrokken, groep, 'top'))).toBe('not_found');
  }, TEST_TIMEOUT);

  it('eist de stand approved én de gehaalde drempel, elk op zich', async () => {
    // ⚠️ Twee grendels die elkaar overlappen bij pending en een intrekking; hier staat de een
    //    zonder de ander, zodat de ijking elk apart rood ziet (M5a en M5b).
    const zonderStand = maakVoltooiing(alice, groep, 'Drempel zonder stand');
    await keurGoed(bob, zonderStand, groep, alice);
    psql(`update public.weekly_goals set status = 'cancelled'
          where id = (select weekly_goal_id from public.completions where id = '${zonderStand}')`);
    expect(uitkomst(await applaus(carol, zonderStand, groep, 'applaus'))).toBe('not_found');

    const zonderDrempel = maakVoltooiing(alice, groep, 'Stand zonder drempel');
    psql(`update public.weekly_goals set status = 'approved'
          where id = (select weekly_goal_id from public.completions where id = '${zonderDrempel}')`);
    expect(uitkomst(await applaus(carol, zonderDrempel, groep, 'applaus'))).toBe('not_found');
  }, TEST_TIMEOUT);

  it('laat applaus op een ingetrokken goedkeuring staan, zonder statusinformatie', async () => {
    // Punt 2 van B: de rij blijft, en wat de gever leest varieert niet op de intrekking.
    const rijen = (await leesApplaus(carol, ingetrokken)) as unknown as Record<string, unknown>[];
    expect(rijen).toHaveLength(1);
    expect(Object.keys(rijen[0]!).sort()).toEqual(['completion_id', 'giver_id', 'receiver_id', 'soort']);
  }, TEST_TIMEOUT);

  it('weigert een niet-lid', async () => {
    expect(uitkomst(await applaus(dave, goedgekeurd, groep, 'applaus'))).toBe('not_member');
  }, TEST_TIMEOUT);

  it('verraadt een blokkade niet: de gever krijgt ok, de ontvanger ziet het niet', async () => {
    // ⚠️ 0145: een blokkade zegt het nooit. Een eigen weigering zou eve vertellen dat alice
    //    haar blokkeerde (security-review H1).
    expect(uitkomst(await applaus(eve, goedgekeurd, groep, 'sterk'))).toBe('ok');
    expect((await leesApplaus(eve, goedgekeurd)).map((r) => r.soort)).toEqual(['sterk']);
    expect((await leesApplaus(alice, goedgekeurd)).map((r) => r.giver_id)).not.toContain(eve.id);
    // En direct op de tabel leest de ontvanger niets: alleen de gever heeft daar een tak.
    const direct = await alice.db.from('completion_applause' as never).select('giver_id');
    expect((direct.data ?? []) as unknown[]).toEqual([]);
  }, TEST_TIMEOUT);

  it('laat al ontvangen applaus staan als de gever de ontvanger later blokkeert', async () => {
    // ⚠️ Security-review N1: de rij is append-only, dus verdwijnt hij, dan zegt dat
    //    "je bent geblokkeerd" (0145). Alleen de eigen blokkade van de ontvanger verbergt.
    const voor = (await leesApplaus(alice, goedgekeurd)).filter((r) => r.giver_id === bob.id);
    expect(voor.length).toBeGreaterThan(0);
    expect(uitkomst(await rpc(bob, 'blokkeer', { p_user: alice.id }))).toBe('ok');
    try {
      const na = (await leesApplaus(alice, goedgekeurd)).filter((r) => r.giver_id === bob.id);
      expect(na).toEqual(voor);
    } finally {
      await adminDb().from('user_blocks' as never).delete().eq('blocker_id' as never, bob.id as never);
    }
  }, TEST_TIMEOUT);

  it('laat een intrekking in één van twee gekoppelde groepen niet uitlekken', async () => {
    // ⚠️ Security-review M1: met een drempel per groep zou carol hier `not_found` krijgen
    //    terwijl het bericht in zijn chat blijft staan, en zo de intrekking (oppervlak 17,
    //    dicht) afleiden. De poort is die van het bericht: de drempel in een willekeurige groep.
    const tweede = await maakGroep(alice, 'Tweede applausgroep');
    groepen.push(tweede.id);
    await doeMee(carol, tweede.code);
    const v = maakVoltooiing(alice, groep, 'Twee groepen');
    psql(`${ANTWOORD_NEE} insert into public.goal_group_links (goal_id, group_id)
          select w.goal_id, '${tweede.id}' from public.completions c
          join public.weekly_goals w on w.id = c.weekly_goal_id where c.id = '${v}'`);
    const inEerste = await keurGoed(bob, v, groep, alice);
    await keurGoed(carol, v, tweede.id, alice);
    expect(uitkomst(await applaus(carol, v, groep, 'top'))).toBe('ok');
    expect(uitkomst(await rpc(bob, 'trek_goedkeuring_in', { p_approval_id: inEerste }))).toBe('ok');
    expect(uitkomst(await applaus(carol, v, groep, 'sterk'))).toBe('ok');
  }, TEST_TIMEOUT);

  it('weigert een lid dat ontkoppeld is (de bestaande helper)', async () => {
    psql(`insert into public.group_members (group_id, user_id, status) values ('${groep}', '${dave.id}', 'inactive')
          on conflict do nothing`);
    expect(uitkomst(await applaus(dave, goedgekeurd, groep, 'top'))).toBe('not_member');
  }, TEST_TIMEOUT);

  it('laat een derde lid en anon niets lezen; de ontvanger ziet wie, de gever alleen zichzelf', async () => {
    const gevers = async (wie: TestUser) => (await leesApplaus(wie, goedgekeurd)).map((r) => r.giver_id);
    expect(await gevers(alice)).toEqual([bob.id, bob.id]);
    expect(await gevers(bob)).toEqual([bob.id, bob.id]);
    expect(await gevers(carol)).toEqual([]);
    expect(await gevers(dave)).toEqual([]);
    // Op de tabel zelf leest een derde lid ook niets.
    const direct = await carol.db.from('completion_applause' as never).select('id').eq('completion_id' as never, goedgekeurd as never);
    expect((direct.data ?? []) as unknown[]).toEqual([]);
    const anon = await anonDb().from('completion_applause' as never).select('id');
    expect((anon.data ?? []) as unknown[]).toEqual([]);
    const anonRpc = await anonDb().rpc('applaus_bij' as never, { p_completion_ids: [goedgekeurd] } as never);
    expect(anonRpc.error?.code).toBe('42501');
  }, TEST_TIMEOUT);

  it('laat de client niet rechtstreeks schrijven, wijzigen of wissen', async () => {
    const insert = await bob.db
      .from('completion_applause' as never)
      .insert({ completion_id: goedgekeurd, giver_id: bob.id, receiver_id: alice.id, group_id: groep, soort: 'sterk' } as never);
    expect(insert.error?.code).toBe('42501');
    const voor = telApplaus(`completion_id = '${goedgekeurd}'`);
    const update = await bob.db.from('completion_applause' as never).update({ soort: 'sterk' } as never).eq('giver_id' as never, bob.id as never);
    const wis = await bob.db.from('completion_applause' as never).delete().eq('giver_id' as never, bob.id as never);
    expect(update.error?.code).toBe('42501');
    expect(wis.error?.code).toBe('42501');
    expect(telApplaus(`completion_id = '${goedgekeurd}'`)).toBe(voor);
    expect(telApplaus(`completion_id = '${goedgekeurd}' and giver_id = '${bob.id}' and soort = 'sterk'`)).toBe(0);
  }, TEST_TIMEOUT);

  it('begrenst applaus per gever per etmaal (regel 5)', async () => {
    // Twintig goedgekeurde voltooiingen van bob, en frank geeft er alle drie de soorten op.
    psql(`
      with d as (insert into public.goals (owner_id, title, target_date)
                 select '${bob.id}', 'Plafond ' || i, current_date + 60 from generate_series(1, 20) i returning id),
           w as (insert into public.weekly_goals (goal_id, title, cycle_start_date, status)
                 select id, 'Week', current_date, 'approved' from d returning id),
           c as (insert into public.completions (weekly_goal_id, user_id, achieved_level, cycle_start_date)
                 select id, '${bob.id}', 'ceiling', current_date from w returning id)
      insert into public.completion_applause (completion_id, giver_id, receiver_id, group_id, soort)
      select c.id, '${frank.id}', '${bob.id}', '${groep}', s
      from c cross join unnest(array['applaus','top','sterk']) s`);
    expect(telApplaus(`giver_id = '${frank.id}'`)).toBe(APPLAUS_PLAFOND);
    expect(uitkomst(await applaus(frank, goedgekeurd, groep, 'applaus'))).toBe('rate_limited');
    expect(telApplaus(`giver_id = '${frank.id}'`)).toBe(APPLAUS_PLAFOND);
  }, TEST_TIMEOUT);

  it('staat uit in een teamgroep', async () => {
    await laatOrganisatieAanmaken(alice);
    const o = await rpc(alice, 'maak_organisatie', { p_naam: 'Applaus BV' });
    const org = (o.data as { organization_id: string }).organization_id;
    organisaties.push(org);
    const t = await rpc(alice, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Applausteam', p_zichtbaarheid: 'beschermd' });
    expect(uitkomst(t)).toBe('ok');
    const team = (t.data as { group_id: string }).group_id;
    groepen.push(team);
    registreerGroep(team);
    // De beheerder is niet vanzelf lid van het team; met de code wordt hij dat wel.
    const code = psql(`select invite_code from public.groups where id = '${team}'`);
    await doeMee(alice, code);
    expect(uitkomst(await applaus(alice, goedgekeurd, team, 'applaus'))).toBe('team_off');
  }, TEST_TIMEOUT);

  it('de lijst in de app is gelijk aan de allowlist in de database, in beide richtingen', () => {
    const check = psql(
      `select pg_get_constraintdef(oid) from pg_constraint where conname = 'completion_applause_soort_bekend'`,
    );
    const inCheck = [...check.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort();
    expect(inCheck).toEqual([...APPLAUS_SOORTEN].sort());
    expect(psql('select array_to_string(public.applaus_soorten(), \',\')').split(',').sort()).toEqual([...APPLAUS_SOORTEN].sort());
    expect(Number(psql('select public.applaus_plafond()'))).toBe(APPLAUS_PLAFOND);

    const def = psql(`select pg_get_functiondef('public.geef_applaus(uuid,uuid,text)'::regprocedure)`);
    const redenen = [...new Set([...def.matchAll(/'reason', '([a-z_]+)'/g)].map((m) => m[1]))].sort();
    expect(redenen).toEqual([...APPLAUS_WEIGERGRONDEN].sort());
  });

  it('staat niet in de realtime-publicatie', () => {
    expect(psql(`select count(*) from pg_publication_tables where tablename = 'completion_applause'`)).toBe('0');
  });
});

describe.skipIf(!beschikbaar)('applaus en het wisrecht', () => {
  let eigenaar: TestUser;
  let buddy: TestUser;
  let gever: TestUser;
  const groepen: string[] = [];

  beforeAll(async () => {
    [eigenaar, buddy, gever] = await Promise.all([
      createTestUser('applaus-wis-eigenaar'),
      createTestUser('applaus-wis-buddy'),
      createTestUser('applaus-wis-gever'),
    ]);
    const g = await maakGroep(buddy, 'Wisgroep');
    groepen.push(g.id);
    await doeMee(eigenaar, g.code);
    await doeMee(gever, g.code);
    const v = maakVoltooiing(eigenaar, g.id, 'Wis');
    await keurGoed(buddy, v, g.id, eigenaar);
    expect(uitkomst(await applaus(gever, v, g.id, 'applaus'))).toBe('ok');
    expect(uitkomst(await applaus(buddy, v, g.id, 'sterk'))).toBe('ok');
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await adminDb().from('group_members').delete().in('group_id', groepen);
    await adminDb().from('groups').delete().in('id', groepen);
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('verwijder_mijn_account() neemt het applaus van de gever mee', async () => {
    expect(telApplaus(`giver_id = '${gever.id}'`)).toBe(1);
    expect(uitkomst(await rpc(gever, 'verwijder_mijn_account'))).toBe('ok');
    expect(telApplaus(`giver_id = '${gever.id}'`)).toBe(0);
  }, TEST_TIMEOUT);

  it('verwijder_mijn_account() neemt het applaus aan de ontvanger mee', async () => {
    expect(telApplaus(`receiver_id = '${eigenaar.id}'`)).toBe(1);
    expect(uitkomst(await rpc(eigenaar, 'verwijder_mijn_account'))).toBe('ok');
    expect(telApplaus(`receiver_id = '${eigenaar.id}'`)).toBe(0);
  }, TEST_TIMEOUT);
});

describe.skipIf(!beschikbaar)('de gebundelde applausmelding: hoogstens één per lokale dag', () => {
  let amsterdam: TestUser; // ontvanger in Europe/Amsterdam
  let auckland: TestUser; // ontvanger in Pacific/Auckland
  let gever: TestUser;
  let ingetrokkenOntvanger: TestUser; // heeft alleen applaus op een ingetrokken goedkeuring
  let doorGeverGeblokkeerd: TestUser; // de gever blokkeert hem ná het applaus
  let blokkeertGever: TestUser; // blokkeert zelf de gever ná het applaus
  const groepen: string[] = [];
  const vlag = (aan: boolean) =>
    psql(`create or replace function public.applaus_melding_aan() returns boolean language sql stable
          set search_path = public, pg_temp as $$ select ${aan} $$`);
  const melding = (wie: TestUser, datum = `public.eigenaarsdatum('${wie.id}')`) =>
    psql(`select public.applaus_melding_voor('${wie.id}', ${datum})`);
  const verstuur = (wie: TestUser, datum = `public.eigenaarsdatum('${wie.id}')`) =>
    psql(`insert into public.notifications_sent (user_id, kind, local_date) values ('${wie.id}', 'applause_digest', ${datum})`);

  beforeAll(async () => {
    [amsterdam, auckland, gever, ingetrokkenOntvanger, doorGeverGeblokkeerd, blokkeertGever] = await Promise.all([
      createTestUser('applaus-ams'),
      createTestUser('applaus-akl'),
      createTestUser('applaus-gever'),
      createTestUser('applaus-ingetrokken'),
      createTestUser('applaus-geblokkeerd'),
      createTestUser('applaus-blokkeerder'),
    ]);
    psql(`update public.profiles set tz = 'Europe/Amsterdam' where id = '${amsterdam.id}'`);
    psql(`update public.profiles set tz = 'Pacific/Auckland' where id = '${auckland.id}'`);
    const g = await maakGroep(gever, 'Meldgroep');
    groepen.push(g.id);
    for (const wie of [amsterdam, auckland, ingetrokkenOntvanger, doorGeverGeblokkeerd, blokkeertGever]) {
      await doeMee(wie, g.code);
    }
    for (const wie of [amsterdam, auckland, doorGeverGeblokkeerd, blokkeertGever]) {
      const v = maakVoltooiing(wie, g.id, `Meld ${wie.id.slice(0, 4)}`);
      await keurGoed(gever, v, g.id, wie);
      for (const soort of APPLAUS_SOORTEN) expect(uitkomst(await applaus(gever, v, g.id, soort))).toBe('ok');
    }
    const v = maakVoltooiing(ingetrokkenOntvanger, g.id, 'Meld ingetrokken');
    const goedkeuring = await keurGoed(amsterdam, v, g.id, ingetrokkenOntvanger);
    expect(uitkomst(await applaus(gever, v, g.id, 'top'))).toBe('ok');
    expect(uitkomst(await rpc(amsterdam, 'trek_goedkeuring_in', { p_approval_id: goedkeuring }))).toBe('ok');
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    // ⚠️ Terug naar de stand van 0382: aan (besluit Quinten 22-12-2026).
    vlag(true);
    psql(`delete from public.user_blocks where blocker_id in ('${gever.id}', '${blokkeertGever.id}')`);
    await adminDb().from('group_members').delete().in('group_id', groepen);
    await adminDb().from('groups').delete().in('id', groepen);
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('staat aan zoals 0382 hem uitrolt (besluit Quinten 22-12-2026)', () => {
    // ⚠️ Vóór de eerste `vlag()`-aanroep: dit leest de migratie en niet een override.
    expect(psql(`select public.applaus_melding_aan()`)).toBe('t');
  });

  it('stuurt niets aan wie de voorkeur heeft uitgezet, ook met de vlag aan (naad vlag × voorkeur)', () => {
    // ⚠️ De vlag zet de stroom aan, de voorkeur blijft per persoon het laatste woord.
    //    Zonder de toets op `notify_approval_received` zou de RPC hier ja zeggen.
    vlag(true);
    expect(melding(amsterdam), 'de voorkeur staat aan: wel een melding').toBe('t');
    psql(`update public.profiles set notify_approval_received = false where id = '${amsterdam.id}'`);
    try {
      expect(melding(amsterdam)).toBe('f');
      // En de database weigert de rij ook als een schrijver de job omzeilt.
      expect(() => verstuur(amsterdam)).toThrow(/applause_digest_geweigerd/);
    } finally {
      psql(`update public.profiles set notify_approval_received = true where id = '${amsterdam.id}'`);
    }
  });

  it('stuurt niets zolang de vlag uit staat, en de trigger weigert ook een handmatige rij', () => {
    vlag(false);
    expect(melding(amsterdam)).toBe('f');
    expect(() => verstuur(amsterdam)).toThrow(/applause_digest_geweigerd/);
  });

  it('geeft met de vlag aan per ontvanger één keer ja, op zijn eigen kalenderdag', () => {
    vlag(true);
    const dagen = psql(
      `select public.eigenaarsdatum('${amsterdam.id}') || ' ' || public.eigenaarsdatum('${auckland.id}')`,
    );
    expect(dagen).toMatch(/^\d{4}-\d{2}-\d{2} \d{4}-\d{2}-\d{2}$/);
    for (const wie of [amsterdam, auckland]) {
      expect(melding(wie)).toBe('t');
      verstuur(wie);
      expect(melding(wie), 'na de eerste melding is er die dag geen tweede').toBe('f');
    }
    expect(Number(psql(`select count(*) from public.notifications_sent where kind = 'applause_digest'
      and user_id in ('${amsterdam.id}', '${auckland.id}')`))).toBe(2);
  });

  it('weigert een tweede melding op dezelfde lokale dag in de database', () => {
    expect(() => verstuur(amsterdam)).toThrow(/applause_digest_geweigerd|notifications_sent_per_dag/);
  });

  it('weigert een lokale datum die niet die van de ontvanger is', () => {
    expect(melding(auckland, `public.eigenaarsdatum('${auckland.id}') + 1`)).toBe('f');
    // ⚠️ Op iemand zonder eerdere melding, anders weigert het vangnet al en bewijst dit de
    //    datumtoets niet (M8 van de ijking).
    expect(() => verstuur(gever, `public.eigenaarsdatum('${gever.id}') + 1`)).toThrow(/applause_digest_geweigerd/);
    expect(() => verstuur(gever, `public.eigenaarsdatum('${gever.id}') - 1`)).toThrow(/applause_digest_geweigerd/);
  });

  it('geeft na de melding van vandaag geen tweede, ook niet bij nieuw applaus', async () => {
    // ⚠️ Nieuw applaus ná de melding: zonder de dagtoets zou de RPC hier ja zeggen (M13).
    const v = maakVoltooiing(amsterdam, groepen[0]!, 'Na de melding');
    await keurGoed(gever, v, groepen[0]!, amsterdam);
    expect(uitkomst(await applaus(gever, v, groepen[0]!, 'top'))).toBe('ok');
    expect(melding(amsterdam)).toBe('f');
  }, TEST_TIMEOUT);

  it('houdt het vangnet van twintig uur, ook als de tijdzone verspringt', () => {
    // ⚠️ Een zone waarvan de kalenderdag nú anders is dan die van Amsterdam; anders vangt de
    //    unieke index het al en bewijst deze toets het vangnet niet. Op elk UTC-moment is dat
    //    Kiritimati (+14) of Pago Pago (−11).
    const sprong = psql(`select z from unnest(array['Pacific/Kiritimati', 'Pacific/Pago_Pago']) z
      where (now() at time zone z)::date <> (now() at time zone 'Europe/Amsterdam')::date limit 1`);
    expect(sprong).not.toBe('');
    psql(`update public.profiles set tz = '${sprong}' where id = '${amsterdam.id}'`);
    expect(melding(amsterdam)).toBe('f');
    expect(() => verstuur(amsterdam)).toThrow(/applause_digest_geweigerd/);
    psql(`update public.profiles set tz = 'Europe/Amsterdam' where id = '${amsterdam.id}'`);
  });

  it('telt applaus op een ingetrokken goedkeuring niet mee voor de melding', () => {
    expect(telApplaus(`receiver_id = '${ingetrokkenOntvanger.id}'`)).toBe(1);
    expect(melding(ingetrokkenOntvanger)).toBe('f');
  });

  it('laat een blokkade alleen in de richting van de ontvanger tellen (security-review N1, ronde 3)', () => {
    // ⚠️ Blokkeert de gever de ontvanger, dan blijft de melding: anders zou het uitblijven ervan de
    //    blokkade verraden (0145). Blokkeert de ontvanger zelf de gever, dan telt diens applaus niet.
    vlag(true);
    psql(`insert into public.user_blocks (blocker_id, blocked_id) values
          ('${gever.id}', '${doorGeverGeblokkeerd.id}'), ('${blokkeertGever.id}', '${gever.id}')`);
    expect(melding(doorGeverGeblokkeerd)).toBe('t');
    expect(melding(blokkeertGever)).toBe('f');
  });

  it('staat geen ref_id toe, zodat de index "één per dag" van toepassing blijft', () => {
    expect(() =>
      psql(`insert into public.notifications_sent (user_id, kind, local_date, ref_type, ref_id)
            values ('${gever.id}', 'applause_digest', public.eigenaarsdatum('${gever.id}'), 'group', gen_random_uuid())`),
    ).toThrow(/notifications_sent_applaus_zonder_ref/);
  });

  it('is niet aanroepbaar voor een gewone gebruiker', async () => {
    const a = await rpc(gever, 'applaus_melding_voor', { p_user_id: gever.id, p_lokale_datum: '2026-12-22' });
    expect(a.error?.code).toBe('42501');
  }, TEST_TIMEOUT);
});
