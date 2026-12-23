import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';

/**
 * Archiveren laat een open afrondaanvraag vervallen — QS8-892 (0412), besluit van Quinten op 13-12-2026.
 *
 * De naad: de lijst en het teamdoel blijven in een archief leesbaar (`mag_groep_lezen()`), maar het label en de
 * afrondstand lopen via `is_group_member()`, die een archief niet doorlaat. Zonder 0412 zei de app "niet gevraagd"
 * terwijl de database een open aanvraag droeg. De belofte is dat database en app hetzelfde zeggen, dus deze test leest
 * de database zelf (de service-rol), niet de RPC.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 13-12-2026, lokale stack): zonder de trigger van 0412 blijft
 *    `afronding_gevraagd_door` na het archiveren staan en wordt het eerste geval rood.
 */

const SETUP_TIMEOUT = 240_000;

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

const groepen: string[] = [];
const orgs: string[] = [];

describe.runIf(rlsTestsConfigured)('archiveren laat een afrondaanvraag vervallen (QS8-892)', () => {
  let anna: TestUser; // organisatiebeheerder, archiveert
  let bert: TestUser; // keurt goed
  let xavi: TestUser; // vraagt aan
  let org: string;
  let code: string;

  async function teamMetLeden(naam: string): Promise<string> {
    const team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: naam })).data as { group_id: string }).group_id;
    groepen.push(team);
    registreerGroep(team);
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', team).single();
    for (const wie of [bert, xavi]) {
      expect(okVan(await rpc(wie, 'join_group_with_code', { code: (g as { invite_code: string }).invite_code }))).toBe(true);
    }
    return team;
  }

  async function teamdoelMetAanvraag(team: string, titel: string): Promise<string> {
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
      .select('status, afronding_gevraagd_door, afronding_gevraagd_op')
      .eq('id' as never, doel as never)
      .single();
    return data;
  }

  beforeAll(async () => {
    [anna, bert, xavi] = await Promise.all([createTestUser('tgarch-anna'), createTestUser('tgarch-bert'), createTestUser('tgarch-xavi')]);
    await laatOrganisatieAanmaken(anna);
    org = ((await rpc(anna, 'maak_organisatie', { p_naam: 'Archief BV' })).data as { organization_id: string }).organization_id;
    orgs.push(org);
    code = ((await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string }).code;
    for (const wie of [bert, xavi]) expect(okVan(await rpc(wie, 'word_organisatielid', { p_code: code }))).toBe(true);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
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

  it('na het archiveren staat er in de database geen aanvraag meer, alleen in de gearchiveerde groep', async () => {
    const team = await teamMetLeden('Team Archief');
    const ander = await teamMetLeden('Team Blijft');
    const doel = await teamdoelMetAanvraag(team, 'Wordt gearchiveerd');
    const blijft = await teamdoelMetAanvraag(ander, 'Blijft open');

    const berichten = async (): Promise<number> =>
      (await adminDb().from('chat_messages').select('id', { count: 'exact', head: true }).eq('group_id', team)).count ?? -1;
    const voor = await berichten();
    expect(okVan(await rpc(anna, 'archiveer_groep', { p_group_id: team, p_bevestigd: true }))).toBe(true);

    expect(await stand(doel)).toEqual({ status: 'active', afronding_gevraagd_door: null, afronding_gevraagd_op: null });
    // De andere groep van dezelfde mensen houdt haar aanvraag.
    expect(await stand(blijft)).toMatchObject({ status: 'active', afronding_gevraagd_door: xavi.id });
    // Geen spoor: alleen de group_archived-rij van het archiveren zelf, en geen nieuw chatbericht (securityreview L1).
    const { data: events } = await adminDb()
      .from('group_events' as never)
      .select('event_type')
      .eq('group_id' as never, team as never);
    expect((events as { event_type: string }[]).map((e) => e.event_type)).toEqual(['group_archived']);
    expect(await berichten()).toBe(voor);
  }, SETUP_TIMEOUT);

  it('een andere statuswissel van de groep laat de aanvraag staan (securityreview QS8-892, L2)', async () => {
    const team = await teamMetLeden('Team Slaapt');
    const doel = await teamdoelMetAanvraag(team, 'Blijft gevraagd');
    for (const status of ['sleeping', 'active']) {
      const r = await adminDb().from('groups').update({ status } as never).eq('id', team);
      expect(r.error, JSON.stringify(r.error)).toBeNull();
      expect(await stand(doel)).toMatchObject({ status: 'active', afronding_gevraagd_door: xavi.id });
    }
  }, SETUP_TIMEOUT);

  it('een afgerond teamdoel houdt zijn aanvrager en goedkeurder', async () => {
    const team = await teamMetLeden('Team Af');
    const doel = await teamdoelMetAanvraag(team, 'Al af');
    expect(okVan(await rpc(bert, 'keur_teamdoel_goed', { p_team_goal_id: doel }))).toBe(true);
    expect(okVan(await rpc(anna, 'archiveer_groep', { p_group_id: team, p_bevestigd: true }))).toBe(true);
    expect(await stand(doel)).toMatchObject({ status: 'completed', afronding_gevraagd_door: xavi.id });
  }, SETUP_TIMEOUT);

  /**
   * Heropenen brengt de oude aanvraag niet terug, en een lid kan opnieuw aanvragen (securityreview QS8-892, M2).
   *
   * Het besluit van Quinten belooft dat een heropende groep zonder aanvraag begint. Zonder dit geval kon een latere
   * migratie (bijvoorbeeld een heropening die een aanvraag herstelt) die belofte breken zonder dat iets rood werd.
   * `heropen_groep()` vraagt een beheerder die lid is; een teamgroep heeft er van zichzelf geen, dus bert wordt met de
   * service-rol beheerder (er is geen RPC die promoveert).
   */
  it('heropenen brengt de aanvraag niet terug, en daarna kan een lid opnieuw aanvragen (securityreview QS8-892, M2)', async () => {
    const team = await teamMetLeden('Team Terug');
    const doel = await teamdoelMetAanvraag(team, 'Komt terug');
    expect((await adminDb().from('group_members').update({ role: 'admin' }).eq('group_id', team).eq('user_id', bert.id)).error).toBeNull();

    expect(okVan(await rpc(anna, 'archiveer_groep', { p_group_id: team, p_bevestigd: true }))).toBe(true);
    expect(await stand(doel)).toEqual({ status: 'active', afronding_gevraagd_door: null, afronding_gevraagd_op: null });

    const heropend = await rpc(bert, 'heropen_groep', { p_group_id: team, p_bevestigd: true });
    expect(okVan(heropend), JSON.stringify(heropend)).toBe(true);
    // De oude aanvraag komt niet terug.
    expect(await stand(doel)).toEqual({ status: 'active', afronding_gevraagd_door: null, afronding_gevraagd_op: null });
    expect((await rpc(bert, 'teamdoel_afrondstand', { p_team_goal_id: doel })).data).toEqual([{ gevraagd: false, door_mij: false }]);

    // Een lid vraagt opnieuw aan, en dat is een nieuwe aanvraag.
    expect(okVan(await rpc(xavi, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);
    expect(await stand(doel)).toMatchObject({ status: 'active', afronding_gevraagd_door: xavi.id });
  }, SETUP_TIMEOUT);
});
