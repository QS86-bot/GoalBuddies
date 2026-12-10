import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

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

/**
 * Het label "wacht op goedkeuring" in de lijst met teamdoelen — QS8-883 (regel 18, de naad).
 *
 * Hier draait `fetchTeamdoelen()`, de functie van het lijstscherm, zelf, met de gedeelde client vervangen door die
 * van een testgebruiker. De keten is dus scherm → `team_goals` (RLS) en `teamdoelen_wachtend()` (0352) → het label,
 * zonder een kopie van een schakel ertussen.
 *
 * ⚠️ **De beloften (besluit Quinten V18 = A):** het label noemt niemand; alleen een lid van de groep krijgt het;
 *    het verdwijnt zodra de aanvraag weg is (intrekken, vertrek of afronden); en één verzoek per bladzijde.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 10-12-2026, telkens één mutatie met `create or replace` op
 *    de lokale database, daarna 0352 opnieuw afgespeeld):
 *
 *    1. De lidtoets `is_group_member()` weg → alleen "wie geen lid is, krijgt niets" rood.
 *    2. De toets `t.status = 'active'` weg → alleen "het label verdwijnt" rood (na afronden bleef het staan).
 *    3. De toets `afronding_gevraagd_door is not null` weg → eerst **groen**: sinds 0351 komt een aanvraag zonder
 *       aanvrager in de normale gang niet meer voor. Daarom maakt "een aanvraag zonder aanvrager" die stand nu met de
 *       service role; met die test erbij is de mutatie alleen daar rood.
 *    4. De grens van honderd ids weg → alleen "meer dan honderd ids weigert hij" rood.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 90_000;

let actief: TestUser | null = null;

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => {
    const wie = actief;
    if (wie === null) throw new Error('teamdoelen-wachtend: geen actieve gebruiker');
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

function okVan(a: Antwoord): boolean {
  return a.error === null && (a.data as { ok?: boolean } | null)?.ok === true;
}

function datum(dagen: number): string {
  return new Date(Date.now() + dagen * 86_400_000).toISOString().slice(0, 10);
}

const orgs: string[] = [];
const groepen: string[] = [];

describe.runIf(rlsTestsConfigured)('het label "wacht op goedkeuring" in de lijst met teamdoelen (QS8-883)', () => {
  let anna: TestUser; // organisatiebeheerder, geen lid
  let bert: TestUser; // vraagt aan
  let cleo: TestUser; // ziet de lijst
  let dirk: TestUser; // lid van een ander team in dezelfde organisatie
  let frits: TestUser; // nergens lid
  let team: string;
  let ander: string;
  let code: string;
  const doelen: string[] = [];
  let vreemd: string;

  async function wordLid(wie: TestUser, groep: string): Promise<void> {
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', groep).single();
    expect(okVan(await rpc(wie, 'join_group_with_code', { code: (g as { invite_code: string }).invite_code }))).toBe(true);
  }

  /** Een teamdoel met een gedane stap van `wie`, zodat aanvragen kan (besluit M2). */
  async function teamdoelMetStap(wie: TestUser, groep: string, titel: string): Promise<string> {
    const td = await rpc(wie, 'maak_teamdoel', { p_group_id: groep, p_titel: titel, p_streefdatum: datum(90) });
    const id = (td.data as { team_goal_id: string }).team_goal_id;
    const aandeel = ((await rpc(wie, 'neem_aandeel', { p_team_goal_id: id })).data as { goal_id: string }).goal_id;
    const { data, error } = await wie.db.from('milestones').insert({ goal_id: aandeel, title: 'Stap', order_index: 0 } as never).select('id').single();
    expect(error).toBeNull();
    expect((await wie.db.from('milestones').update({ status: 'done' } as never).eq('id', (data as { id: string }).id)).error).toBeNull();
    return id;
  }

  /** Wat cleo in de lijst ziet: titel en label, in de volgorde van het scherm. */
  async function lijstVan(wie: TestUser): Promise<{ titel: string; wacht: boolean }[]> {
    const bladzijde = await als(wie, () => organisaties.fetchTeamdoelen(team));
    return bladzijde.rijen.map((r) => ({ titel: r.titel, wacht: r.wachtOpGoedkeuring }));
  }

  function labels(rijen: { titel: string; wacht: boolean }[]): string[] {
    return rijen.filter((r) => r.wacht).map((r) => r.titel).sort();
  }

  beforeAll(async () => {
    [anna, bert, cleo, dirk, frits] = await Promise.all([
      createTestUser('twacht-anna'),
      createTestUser('twacht-bert'),
      createTestUser('twacht-cleo'),
      createTestUser('twacht-dirk'),
      createTestUser('twacht-frits'),
    ]);
    await laatOrganisatieAanmaken(anna);
    const org = ((await rpc(anna, 'maak_organisatie', { p_naam: 'Label BV' })).data as { organization_id: string }).organization_id;
    orgs.push(org);
    code = ((await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string }).code;
    for (const wie of [bert, cleo, dirk]) expect(okVan(await rpc(wie, 'word_organisatielid', { p_code: code }))).toBe(true);
    team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Label' })).data as { group_id: string }).group_id;
    ander = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Ander' })).data as { group_id: string }).group_id;
    groepen.push(team, ander);
    registreerGroep(team);
    registreerGroep(ander);
    for (const wie of [bert, cleo]) await wordLid(wie, team);
    await wordLid(dirk, ander);

    for (const titel of ['Een', 'Twee', 'Drie']) doelen.push(await teamdoelMetStap(bert, team, titel));
    vreemd = await teamdoelMetStap(dirk, ander, 'Vreemd');
    expect(okVan(await rpc(dirk, 'vraag_teamdoel_afronding', { p_team_goal_id: vreemd }))).toBe(true);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    const admin = adminDb();
    for (const wie of [bert, cleo, dirk]) await admin.from('points_ledger').delete().eq('user_id', wie.id);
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

  it('zonder aanvraag geen label; met een aanvraag een label bij precies dat teamdoel, voor de vrager en een teamgenoot', async () => {
    expect(labels(await lijstVan(cleo))).toEqual([]);
    expect(okVan(await rpc(bert, 'vraag_teamdoel_afronding', { p_team_goal_id: doelen[1] }))).toBe(true);
    expect(labels(await lijstVan(cleo))).toEqual(['Twee']);
    expect(labels(await lijstVan(bert))).toEqual(['Twee']);
  }, TEST_TIMEOUT);

  it('de functie geeft alleen ids, en geen id van de vrager', async () => {
    const r = await rpc(cleo, 'teamdoelen_wachtend', { p_team_goal_ids: doelen });
    expect(r.error).toBeNull();
    expect(r.data).toEqual([doelen[1]]);
    expect(JSON.stringify(r.data)).not.toContain(bert.id);
  }, TEST_TIMEOUT);

  it('wie geen lid is, krijgt niets: de organisatiebeheerder, een buitenstaander, en een lid van een ander team', async () => {
    for (const wie of [anna, frits]) {
      const r = await rpc(wie, 'teamdoelen_wachtend', { p_team_goal_ids: [...doelen, vreemd] });
      expect(r.error).toBeNull();
      expect(r.data).toEqual([]);
    }
    // Cleo vraagt naar een teamdoel van een team waar ze niet in zit, dat wél op goedkeuring wacht.
    expect((await rpc(cleo, 'teamdoelen_wachtend', { p_team_goal_ids: [vreemd] })).data).toEqual([]);
    expect((await rpc(dirk, 'teamdoelen_wachtend', { p_team_goal_ids: [vreemd, ...doelen] })).data).toEqual([vreemd]);
    // Een id dat niet bestaat geeft hetzelfde als een id buiten je groepen.
    expect((await rpc(cleo, 'teamdoelen_wachtend', { p_team_goal_ids: ['00000000-0000-4000-8000-000000000000'] })).data).toEqual([]);
  }, TEST_TIMEOUT);

  it('anon mag de functie niet aanroepen, en meer dan honderd ids weigert hij', async () => {
    const anoniem = await anonDb().rpc('teamdoelen_wachtend' as never, { p_team_goal_ids: doelen } as never);
    expect(anoniem.error?.code).toBe('42501');
    const veel = Array.from({ length: 101 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
    expect((await rpc(cleo, 'teamdoelen_wachtend', { p_team_goal_ids: veel })).error?.code).toBe('22023');
    const honderd = veel.slice(0, 100);
    expect((await rpc(cleo, 'teamdoelen_wachtend', { p_team_goal_ids: honderd })).error).toBeNull();
  }, TEST_TIMEOUT);

  it('het label verdwijnt als de aanvraag weg is: na intrekken, na vertrek van de vrager, en na afronden', async () => {
    // Intrekken (0350).
    expect(okVan(await rpc(bert, 'trek_teamdoel_afronding_in', { p_team_goal_id: doelen[1] }))).toBe(true);
    expect(labels(await lijstVan(cleo))).toEqual([]);

    // Afronden (0326): het label is weg, ook al blijven vrager en goedkeurder op de rij staan.
    expect(okVan(await rpc(bert, 'vraag_teamdoel_afronding', { p_team_goal_id: doelen[0] }))).toBe(true);
    expect(labels(await lijstVan(cleo))).toEqual(['Een']);
    expect(okVan(await rpc(cleo, 'keur_teamdoel_goed', { p_team_goal_id: doelen[0] }))).toBe(true);
    expect(labels(await lijstVan(cleo))).toEqual([]);

    // Vertrek van de vrager (0351).
    expect(okVan(await rpc(bert, 'vraag_teamdoel_afronding', { p_team_goal_id: doelen[2] }))).toBe(true);
    expect(labels(await lijstVan(cleo))).toEqual(['Drie']);
    expect((await rpc(bert, 'verlaat_groep', { p_group_id: team, p_bevestigd: true })).error).toBeNull();
    expect(labels(await lijstVan(cleo))).toEqual([]);
  }, TEST_TIMEOUT);

  it('een aanvraag zonder aanvrager telt niet, net als in 0349 en de RPC', async () => {
    // Sinds 0351 laat een vertrek zo'n rij niet meer achter; deze stand maakt de service role hier zelf, zodat de
    // toets in de functie meetbaar blijft.
    const td = await rpc(cleo, 'maak_teamdoel', { p_group_id: team, p_titel: 'Zonder vrager', p_streefdatum: datum(90) });
    const zonder = (td.data as { team_goal_id: string }).team_goal_id;
    const r = await adminDb()
      .from('team_goals' as never)
      .update({ afronding_gevraagd_op: new Date().toISOString(), afronding_gevraagd_door: null } as never)
      .eq('id' as never, zonder as never);
    expect(r.error).toBeNull();
    expect((await rpc(cleo, 'teamdoelen_wachtend', { p_team_goal_ids: [zonder] })).data).toEqual([]);
  }, TEST_TIMEOUT);
});
