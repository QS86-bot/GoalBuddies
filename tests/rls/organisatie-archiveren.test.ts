import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { userCycle, type UserClock } from '../../src/shared/time';
import {
  koppelDoel,
  adminDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';

/**
 * Een organisatie archiveren — QS8-880, migratie 0364 (regel 18: de naad).
 *
 * Besluiten van Quinten (10-12-2026, V1–V5 telkens A): de teams gaan mee het archief in (V1); het aandeel blijft van
 * de eigenaar, de koppeling aan het team vervalt en een buddy kan de weken weer goedkeuren (V2); een openstaande
 * afrondaanvraag vervalt zonder teambonus (V3); definitief (V4); één systeembericht per team (V5).
 *
 * De handeling loopt langs de échte `archiveerOrganisatie()` uit de module (alleen de client is de testgebruiker), en
 * daarna kijkt de suite met de ogen van een lid, een buddy, een buitenstaander en een beheerder van een andere
 * organisatie.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 10-12-2026, lokale stack, telkens één mutatie in 0364
 *    opnieuw afgespeeld en daarna het origineel terug; per mutatie werd alleen de genoemde test rood):
 *
 *    1. `is_aandeel_van_een_ander()` zonder de toets op een gearchiveerd teamdoel → alleen V2 (dirk ziet het doel niet).
 *    2. `aandeel_blijft_in_teamgroep()` zonder die toets → alleen V2 (koppelen aan de vriendengroep: 23514).
 *    3. `archief_blijft_archief()` zonder de organisatietak → alleen V4.
 *    4. De `delete from goal_group_links` in de RPC uitgezet → alleen V2 (de koppeling aan het team blijft).
 *    5. De update van de teamdoelen uitgezet → V3, en V2 (het aandeel is dan niet los).
 *    6. De bevestiging vóór de autorisatie gezet → alleen "wie niets mag" (`niet_bevestigd` in plaats van
 *       `niet_toegestaan` voor een lid zonder vlag). De bevestigingstoets helemaal weg → die test en de volgende.
 *    7. Het systeembericht met een ander type → alleen V1 en V5.
 *
 *    Na de securityreview (H1, H2, M1, L3), zelfde werkwijze:
 *    8. `organisatie_is_gearchiveerd(t.organization_id)` overal door `false` vervangen → alleen "H1 en H2".
 *    9. De lus slaat al gearchiveerde teams weer over → alleen "H1 en H2".
 *    10. De inserttrigger op `groups` uitgezet → alleen "M1 en L3".
 *    11. De inserttak van `bewaak_teamdoel()` uitgezet → alleen "M1 en L3".
 *    12. De archieftoets in `aandeel_blijft_in_teamgroep()` uitgezet → alleen "M1 en L3".
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 90_000;
const KLOK: UserClock = { weekStartDay: 1, tz: 'Europe/Amsterdam' };

let actief: TestUser | null = null;

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => {
    const wie = actief;
    if (wie === null) throw new Error('organisatie-archiveren: geen actieve gebruiker');
    return wie.db;
  },
}));

async function als<T>(wie: TestUser, stap: () => Promise<T>): Promise<T> {
  const vorige = actief;
  actief = wie;
  try {
    return await stap();
  } finally {
    actief = vorige;
  }
}

const organisaties = await import('../../src/modules/organisaties');

interface Antwoord {
  readonly data: unknown;
  readonly error: { code?: string; message?: string } | null;
}

async function rpc(wie: TestUser, naam: string, args: Record<string, unknown>): Promise<Antwoord> {
  const { data, error } = await wie.db.rpc(naam as never, args as never);
  return { data, error };
}

function uitkomst(a: Antwoord): string {
  if (a.error) return `fout ${a.error.code ?? '?'}`;
  const d = a.data as { ok?: boolean; reason?: string } | null;
  return d?.ok ? 'ok' : (d?.reason ?? 'null');
}

function datum(dagen: number): string {
  return new Date(Date.now() + dagen * 86_400_000).toISOString().slice(0, 10);
}

async function tel(wie: TestUser, tabel: string, kolom: string, waarde: string): Promise<number> {
  const { data, error } = await wie.db.from(tabel as never).select('id').eq(kolom as never, waarde as never);
  expect(error).toBeNull();
  return (data as unknown[]).length;
}

const orgs: string[] = [];
const groepen: string[] = [];
const NERGENS = '00000000-0000-4000-8000-000000000000';

describe.runIf(rlsTestsConfigured)('een organisatie archiveren (QS8-880)', () => {
  let anna: TestUser; // organisatiebeheerder, geen teamlid
  let bert: TestUser; // teamlid met een aandeel en een wachtende week; ook groepsbeheerder van het team
  let cleo: TestUser; // teamlid, vraagt de afronding aan
  let dirk: TestUser; // bert's buddy, buiten de organisatie
  let eva: TestUser; // beheerder van een ándere organisatie
  let org: string;
  let code: string;
  let team: string;
  let tweedeTeam: string;
  let oudTeam: string; // al gearchiveerd vóór de organisatie (securityreview H2)
  let afgerondAandeel: string; // aandeel van een teamdoel dat al afgerond was (securityreview H1)
  let oudAandeel: string; // aandeel in het team dat al gearchiveerd was
  let vrienden: string;
  let teamdoel: string;
  let aandeel: string;
  let gewoon: string;
  let voltooiing: string;

  async function wordTeamlid(wie: TestUser, groep: string): Promise<void> {
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', groep).single();
    expect(uitkomst(await rpc(wie, 'join_group_with_code', { code: (g as { invite_code: string }).invite_code }))).toBe('ok');
  }

  beforeAll(async () => {
    [anna, bert, cleo, dirk, eva] = await Promise.all([
      createTestUser('orgarch-anna'),
      createTestUser('orgarch-bert'),
      createTestUser('orgarch-cleo'),
      createTestUser('orgarch-dirk'),
      createTestUser('orgarch-eva'),
    ]);
    await adminDb()
      .from('profiles')
      .update({ week_start_day: KLOK.weekStartDay, tz: KLOK.tz } as never)
      .eq('id', bert.id);

    await laatOrganisatieAanmaken(anna);
    await laatOrganisatieAanmaken(eva);
    org = ((await rpc(anna, 'maak_organisatie', { p_naam: 'Archief BV' })).data as { organization_id: string }).organization_id;
    orgs.push(org);
    orgs.push(((await rpc(eva, 'maak_organisatie', { p_naam: 'Andere BV' })).data as { organization_id: string }).organization_id);
    code = ((await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string }).code;
    for (const wie of [bert, cleo]) {
      expect(uitkomst(await rpc(wie, 'word_organisatielid', { p_code: code }))).toBe('ok');
    }
    team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Een' })).data as { group_id: string }).group_id;
    tweedeTeam = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Twee' })).data as { group_id: string }).group_id;
    oudTeam = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Oud' })).data as { group_id: string }).group_id;
    for (const g of [team, tweedeTeam, oudTeam]) {
      groepen.push(g);
      registreerGroep(g);
    }
    for (const wie of [bert, cleo]) await wordTeamlid(wie, team);
    await wordTeamlid(bert, oudTeam);
    // bert is ook groepsbeheerder van het team: de route langs `heropen_groep()` (V4).
    expect((await adminDb().from('group_members').update({ role: 'admin' } as never).eq('group_id', team).eq('user_id', bert.id)).error).toBeNull();

    // Een vriendengroep zonder organisatie, met dirk.
    const v = await rpc(bert, 'create_group', { group_name: 'Vrienden van bert' });
    const vg = (v.data as { group: { id: string; invite_code: string } }).group;
    vrienden = vg.id;
    groepen.push(vrienden);
    registreerGroep(vrienden);
    expect(uitkomst(await rpc(dirk, 'join_group_with_code', { code: vg.invite_code }))).toBe('ok');

    // Een teamdoel met twee aandelen, een gedane stap, en een aanvraag van cleo.
    teamdoel = ((await rpc(bert, 'maak_teamdoel', { p_group_id: team, p_titel: 'Kwartaal', p_streefdatum: datum(90) })).data as {
      team_goal_id: string;
    }).team_goal_id;
    aandeel = ((await rpc(bert, 'neem_aandeel', { p_team_goal_id: teamdoel, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    expect(uitkomst(await rpc(cleo, 'neem_aandeel', { p_team_goal_id: teamdoel, p_antwoord: 'nee' }))).toBe('ok');
    const { data: m, error: mf } = await bert.db
      .from('milestones')
      .insert({ goal_id: aandeel, title: 'Stap', order_index: 0 } as never)
      .select('id')
      .single();
    expect(mf).toBeNull();
    expect((await bert.db.from('milestones').update({ status: 'done' } as never).eq('id', (m as { id: string }).id)).error).toBeNull();
    expect(uitkomst(await rpc(cleo, 'vraag_teamdoel_afronding', { p_team_goal_id: teamdoel }))).toBe('ok');

    // H1: een tweede teamdoel dat al afgerond is. Via service_role, met twee verschillende personen
    // (`bewaak_teamafronding()`), zodat er geen teambonus ontstaat die V3 hieronder zou vertroebelen.
    const afgerond = ((await rpc(bert, 'maak_teamdoel', { p_group_id: team, p_titel: 'Al af', p_streefdatum: datum(90) })).data as {
      team_goal_id: string;
    }).team_goal_id;
    afgerondAandeel = ((await rpc(bert, 'neem_aandeel', { p_team_goal_id: afgerond, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    expect(
      (
        await adminDb()
          .from('team_goals' as never)
          .update({ status: 'completed', afronding_gevraagd_door: cleo.id, afronding_gevraagd_op: new Date().toISOString(),
            afronding_goedgekeurd_door: bert.id, afronding_goedgekeurd_op: new Date().toISOString() } as never)
          .eq('id' as never, afgerond as never)
      ).error,
    ).toBeNull();

    // H2: een team met een lopend teamdoel dat de beheerder al los archiveerde.
    const oudDoel = ((await rpc(bert, 'maak_teamdoel', { p_group_id: oudTeam, p_titel: 'Oud', p_streefdatum: datum(90) })).data as {
      team_goal_id: string;
    }).team_goal_id;
    oudAandeel = ((await rpc(bert, 'neem_aandeel', { p_team_goal_id: oudDoel, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    expect(uitkomst(await rpc(anna, 'archiveer_groep', { p_group_id: oudTeam, p_bevestigd: true }))).toBe('ok');

    // Een gewoon doel van bert, ter vergelijking voor `isLosAandeel()`.
    const { data: d } = await bert.db
      .from('goals')
      .insert({ owner_id: bert.id, title: 'Gewoon', target_date: datum(90) } as never)
      .select('id')
      .single();
    gewoon = (d as { id: string }).id;

    // Een week van het aandeel die op goedkeuring wacht.
    const cyclus = userCycle(KLOK, new Date());
    const { data: w, error: wf } = await adminDb()
      .from('weekly_goals')
      .insert({
        goal_id: aandeel,
        title: 'Week van het aandeel',
        points_ceiling: 2,
        points_floor: 1,
        points_miss: -1,
        cycle_start_date: cyclus.startDate,
      } as never)
      .select('id')
      .single();
    expect(wf).toBeNull();
    const { data: c, error: cf } = await bert.db
      .from('completions')
      .insert({
        weekly_goal_id: (w as { id: string }).id,
        user_id: bert.id,
        achieved_level: 'ceiling',
        note: 'af',
        cycle_start_date: cyclus.startDate,
      } as never)
      .select('id')
      .single();
    expect(cf).toBeNull();
    voltooiing = (c as { id: string }).id;
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    const admin = adminDb();
    for (const wie of [bert, cleo]) await admin.from('points_ledger').delete().eq('user_id', wie.id);
    if (groepen.length > 0) {
      await admin.from('team_goals' as never).delete().in('group_id' as never, groepen as never);
      await admin.from('chat_messages').delete().in('group_id', groepen);
      await admin.from('group_events' as never).delete().in('group_id' as never, groepen as never);
      await admin.from('goal_group_links').delete().in('group_id', groepen);
      await admin.from('group_members').delete().in('group_id', groepen);
      await admin.from('groups').delete().in('id', groepen);
    }
    if (orgs.length > 0) {
      await admin.from('organization_role_events' as never).delete().in('organization_id' as never, orgs as never);
      await admin.from('organization_members' as never).delete().in('organization_id' as never, orgs as never);
      await admin.from('organizations' as never).delete().in('id' as never, orgs as never);
    }
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('vóór het archiveren: het aandeel hangt alleen aan het team, en een buddy ziet het niet (tegenproef)', async () => {
    const poging = await koppelDoel(bert.db, { goal_id: aandeel, group_id: vrienden } as never);
    expect(poging.error?.code).toBe('23514');
    expect(await tel(dirk, 'goals', 'id', aandeel)).toBe(0);
    expect(await als(bert, () => organisaties.isLosAandeel(aandeel))).toBe(false);
  }, TEST_TIMEOUT);

  it('wie niets mag, krijgt één antwoord, en er verandert niets', async () => {
    expect(uitkomst(await rpc(bert, 'archiveer_organisatie', { p_organization_id: org, p_bevestigd: true }))).toBe('niet_toegestaan');
    expect(uitkomst(await rpc(eva, 'archiveer_organisatie', { p_organization_id: org, p_bevestigd: true }))).toBe('niet_toegestaan');
    expect(uitkomst(await rpc(dirk, 'archiveer_organisatie', { p_organization_id: org, p_bevestigd: true }))).toBe('niet_toegestaan');
    expect(uitkomst(await rpc(anna, 'archiveer_organisatie', { p_organization_id: NERGENS, p_bevestigd: true }))).toBe('niet_toegestaan');
    // De autorisatie komt vóór de bevestiging: een niet-beheerder zonder vlag hoort ook niet_toegestaan.
    expect(uitkomst(await rpc(bert, 'archiveer_organisatie', { p_organization_id: org }))).toBe('niet_toegestaan');
    expect(uitkomst(await rpc(anna, 'archiveer_organisatie', { p_organization_id: org }))).toBe('niet_bevestigd');
    expect(await als(bert, () => organisaties.archiveerOrganisatie(org))).toEqual({
      ok: false,
      melding: expect.any(String),
    });
    const { data } = await adminDb().from('organizations' as never).select('status').eq('id' as never, org as never).single();
    expect((data as unknown as { status: string }).status).toBe('active');
  }, TEST_TIMEOUT);

  it('de beheerder archiveert via de module, en de organisatie is voor iedereen weg', async () => {
    expect(await als(anna, () => organisaties.archiveerOrganisatie(org))).toEqual({ ok: true, waarde: true });

    for (const wie of [anna, bert, cleo]) {
      expect(await tel(wie, 'organizations', 'id', org)).toBe(0);
      const mijn = await als(wie, () => organisaties.fetchMijnOrganisaties());
      expect(mijn.map((o) => o.id)).not.toContain(org);
    }
    // De code werkt niet meer, en dat zegt niet waarom (geen orakel).
    expect(uitkomst(await rpc(eva, 'word_organisatielid', { p_code: code }))).toBe('invalid');
    const { data: o } = await adminDb()
      .from('organizations' as never)
      .select('status, invite_revoked')
      .eq('id' as never, org as never)
      .single();
    expect(o).toEqual({ status: 'archived', invite_revoked: true });
    // De lidmaatschapsrijen blijven ongewijzigd.
    const { count } = await adminDb()
      .from('organization_members' as never)
      .select('user_id', { count: 'exact', head: true })
      .eq('organization_id' as never, org as never)
      .eq('status' as never, 'active' as never);
    expect(count).toBe(3);
    // Een tweede keer kan niet: de beheerder is geen beheerder meer.
    expect(uitkomst(await rpc(anna, 'archiveer_organisatie', { p_organization_id: org, p_bevestigd: true }))).toBe('niet_toegestaan');
    // Het spoor op organisatieniveau, voor niemand leesbaar.
    const { data: spoor } = await adminDb()
      .from('organization_role_events' as never)
      .select('actor_id, event_type')
      .eq('organization_id' as never, org as never)
      .eq('event_type' as never, 'organisatie_gearchiveerd' as never);
    expect(spoor).toEqual([{ actor_id: anna.id, event_type: 'organisatie_gearchiveerd' }]);
    expect((await anna.db.from('organization_role_events' as never).select('id')).error?.code).toBe('42501');
  }, TEST_TIMEOUT);

  it('V1 en V5: beide teams staan in het archief, met één bericht dat alleen de beheerder noemt', async () => {
    const { data: teams } = await adminDb().from('groups').select('id, status').in('id', [team, tweedeTeam]);
    expect((teams as { status: string }[]).every((g) => g.status === 'archived')).toBe(true);
    for (const g of [team, tweedeTeam]) {
      const { data: berichten } = await adminDb()
        .from('chat_messages')
        .select('system_event, actor_id, subject_id, body, payload')
        .eq('group_id', g)
        .eq('system_event' as never, 'organisatie_gearchiveerd' as never);
      expect(berichten).toHaveLength(1);
      const b = (berichten as { actor_id: string; subject_id: string | null; body: string; payload: unknown }[])[0]!;
      expect(b.actor_id).toBe(anna.id);
      expect(b.subject_id).toBeNull();
      expect(b.payload).toBeNull();
      expect(b.body).not.toContain('Archief BV');
      const { data: ev } = await adminDb()
        .from('group_events' as never)
        .select('new_value')
        .eq('group_id' as never, g as never)
        .eq('event_type' as never, 'group_archived' as never);
      expect(ev).toEqual([{ new_value: { status: 'archived', via: 'organisatie' } }]);
    }
    // H2: het team dat al in het archief stond, krijgt geen bericht en geen tweede `group_archived`.
    const { count: oudBerichten } = await adminDb()
      .from('chat_messages')
      .select('id', { count: 'exact', head: true })
      .eq('group_id', oudTeam)
      .eq('system_event' as never, 'organisatie_gearchiveerd' as never);
    expect(oudBerichten).toBe(0);
    const { data: oudEv } = await adminDb()
      .from('group_events' as never)
      .select('new_value')
      .eq('group_id' as never, oudTeam as never)
      .eq('event_type' as never, 'group_archived' as never);
    expect(oudEv).toHaveLength(1);
    // Een lid leest het archief terug, en ziet het bericht.
    expect(await tel(bert, 'groups', 'id', team)).toBe(1);
    const { data: gelezen } = await bert.db
      .from('chat_messages')
      .select('id')
      .eq('group_id', team)
      .eq('system_event' as never, 'organisatie_gearchiveerd' as never);
    expect(gelezen).toHaveLength(1);
    // Een groep zonder organisatie blijft onaangeroerd.
    const { data: vg } = await adminDb().from('groups').select('status').eq('id', vrienden).single();
    expect((vg as { status: string }).status).toBe('active');
  }, TEST_TIMEOUT);

  it('V3: het teamdoel staat in het archief, de aanvraag is vervallen, en er komt geen teambonus', async () => {
    const { data: td } = await adminDb()
      .from('team_goals' as never)
      .select('status, afronding_gevraagd_door, afronding_gevraagd_op')
      .eq('id' as never, teamdoel as never)
      .single();
    expect(td).toEqual({ status: 'archived', afronding_gevraagd_door: null, afronding_gevraagd_op: null });
    expect(uitkomst(await rpc(bert, 'keur_teamdoel_goed', { p_team_goal_id: teamdoel }))).toBe('niet_toegestaan');
    const { count } = await adminDb()
      .from('points_ledger')
      .select('id', { count: 'exact', head: true })
      .in('user_id', [bert.id, cleo.id])
      .eq('reason', 'team_goal_bonus');
    expect(count).toBe(0);
  }, TEST_TIMEOUT);

  it('V2: het aandeel is los, en een buddy keurt de wachtende week goed', async () => {
    // Het doel is er nog, de koppeling aan het team niet.
    expect(await tel(bert, 'goals', 'id', aandeel)).toBe(1);
    const { data: links } = await adminDb().from('goal_group_links').select('group_id').eq('goal_id', aandeel);
    expect(links).toEqual([]);
    expect(await als(bert, () => organisaties.isLosAandeel(aandeel))).toBe(true);
    expect(await als(bert, () => organisaties.isLosAandeel(gewoon))).toBe(false);
    // QS8-919: ook los blijft het een aandeel, en dus zonder groepsbericht (0321).
    expect(await als(bert, () => organisaties.isAandeel(aandeel))).toBe(true);
    expect(await als(bert, () => organisaties.isAandeel(gewoon))).toBe(false);
    // Een teamgenoot leest het niet ineens: zijn team is gearchiveerd en het hangt er niet meer aan.
    expect(await tel(cleo, 'goals', 'id', aandeel)).toBe(0);

    expect((await koppelDoel(bert.db, { goal_id: aandeel, group_id: vrienden } as never)).error).toBeNull();
    expect(await tel(dirk, 'goals', 'id', aandeel)).toBe(1);
    const goedkeuring = await dirk.db.from('completion_approvals').insert({
      completion_id: voltooiing,
      approver_id: dirk.id,
      subject_id: bert.id,
      group_id: vrienden,
      status: 'approved',
    } as never);
    expect(goedkeuring.error).toBeNull();
  }, TEST_TIMEOUT);

  it('H1 en H2: ook een aandeel van een afgerond teamdoel of uit een al gearchiveerd team is los', async () => {
    const { data: oud } = await adminDb().from('team_goals' as never).select('status').eq('group_id' as never, oudTeam as never);
    expect(oud).toEqual([{ status: 'archived' }]);
    for (const doel of [afgerondAandeel, oudAandeel]) {
      const { data: links } = await adminDb().from('goal_group_links').select('group_id').eq('goal_id', doel);
      expect(links).toEqual([]);
      expect(await als(bert, () => organisaties.isLosAandeel(doel))).toBe(true);
      expect((await koppelDoel(bert.db, { goal_id: doel, group_id: vrienden } as never)).error).toBeNull();
    }
    // Een afgerond teamdoel blijft afgerond (0326).
    const { data: af } = await adminDb()
      .from('team_goals' as never)
      .select('status')
      .eq('group_id' as never, team as never)
      .eq('status' as never, 'completed' as never);
    expect(af).toHaveLength(1);
    // `mijn_aandeel_is_los()` is van de eigenaar: een ander hoort false.
    expect((await rpc(cleo, 'mijn_aandeel_is_los', { p_goal_id: afgerondAandeel })).data).toBe(false);
    expect((await rpc(bert, 'mijn_aandeel_is_los', { p_goal_id: NERGENS })).data).toBe(false);
  }, TEST_TIMEOUT);

  it('M1 en L3: in een gearchiveerde organisatie ontstaat geen team en geen teamdoel meer, ook niet langs de RPC heen', async () => {
    const nieuwTeam = await adminDb()
      .from('groups')
      .insert({ name: 'Spookteam', created_by: anna.id, organization_id: org } as never)
      .select('id');
    expect(nieuwTeam.error?.message).toContain('geen nieuw team');
    const nieuwDoel = await adminDb()
      .from('team_goals' as never)
      .insert({ group_id: team, organization_id: org, title: 'Spookdoel', target_date: datum(30) } as never);
    expect(nieuwDoel.error?.message).toContain('geen nieuw teamdoel');
    // `neem_aandeel()` die net vóór het archiveren las: een aandeel komt niet (opnieuw) in het archief.
    const terugInHetArchief = await koppelDoel(adminDb(), { goal_id: afgerondAandeel, group_id: team } as never);
    expect(terugInHetArchief.error?.message).toContain('gearchiveerde teamgroep');
  }, TEST_TIMEOUT);

  it('V4: een groepsbeheerder van het team haalt het niet terug', async () => {
    const terug = await rpc(bert, 'heropen_groep', { p_group_id: team, p_bevestigd: true });
    expect(terug.error?.code).toBe('23514');
    const { data } = await adminDb().from('groups').select('status').eq('id', team).single();
    expect((data as { status: string }).status).toBe('archived');
  }, TEST_TIMEOUT);
});
