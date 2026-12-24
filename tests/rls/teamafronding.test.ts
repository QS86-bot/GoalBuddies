import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { t } from '../../src/shared/i18n';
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
 * Een teamdoel afronden, van scherm tot puntenboek — QS8-878 (regel 18, de naad).
 *
 * Hier draaien de functies die de afrondkaart aanroept (`laadAfrondstand()`, `vraagTeamafronding()`,
 * `keurTeamafrondingGoed()`, `laadTeamdoel()`) zélf, met de gedeelde client vervangen door die van een
 * testgebruiker: de vorm van `tests/rls/weekbelofte-scherm.test.ts`. Wat de kaart toont komt uit `afrondweergave()`,
 * dezelfde functie die het scherm gebruikt. De keten is dus scherm → leesfunctie (0359) → RPC (0326) →
 * `points_ledger`, zonder een kopie van een schakel ertussen.
 *
 * ⚠️ **De leesfunctie lekt niet wie de aanvraag deed** (besluit Quinten V15 = A): de rij heeft precies twee
 *    booleans, en geen id van de vrager staat erin. Wie geen lid is, ook de organisatiebeheerder, krijgt nul rijen.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 09-12-2026, telkens één mutatie in de lokale database met
 *    `create or replace`, daarna 0359 opnieuw afgespeeld):
 *
 *    1. De lidtoets `is_group_member()` weg uit `teamdoel_afrondstand()` → alleen "geen lid: nul rijen" rood.
 *    2. `door_mij` vervangen door `t.afronding_gevraagd_door is not null` → "de vrager en een teamgenoot zien elk
 *       hun eigen stand" rood (cleo zag `eigen`), en "de rij noemt niemand" (de rij zei `door_mij: true`).
 *    3. Een derde kolom `vrager uuid` erbij → "de rij noemt niemand" rood, en "een aanvraag van een verwijderd
 *       account" (die toetst de hele rij en zag de extra kolom).
 *    4. De toets `afronding_gevraagd_door is not null` weg uit `gevraagd` → alleen "een aanvraag van een verwijderd
 *       account telt niet" rood.
 *    5. De tak `stand === 'buiten'` weg uit `afrondweergave()` → alleen "in een gearchiveerde teamgroep" rood: het
 *       teamdoel bleef leesbaar (`mag_groep_lezen()` laat een archief door) en de kaart toonde `geenstap`
 *       (securityreview, Laag 1).
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 90_000;

let actief: TestUser | null = null;

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => {
    const wie = actief;
    if (wie === null) throw new Error('teamafronding: geen actieve gebruiker');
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
const { afrondweergave } = await import('../../src/schermen/teamdoel/afrondweergave');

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

describe.runIf(rlsTestsConfigured)('een teamdoel afronden, van scherm tot puntenboek (QS8-878)', () => {
  let anna: TestUser; // organisatiebeheerder, geen lid van de teamgroep
  let bert: TestUser; // vraagt aan
  let cleo: TestUser; // keurt goed
  let frits: TestUser; // nergens lid
  let gijs: TestUser; // was lid en vertrok
  let team: string;
  let doel: string;
  let bertsAandeel: string;

  beforeAll(async () => {
    [anna, bert, cleo, frits, gijs] = await Promise.all([
      createTestUser('tafr-anna'),
      createTestUser('tafr-bert'),
      createTestUser('tafr-cleo'),
      createTestUser('tafr-frits'),
      createTestUser('tafr-gijs'),
    ]);
    await laatOrganisatieAanmaken(anna);
    const o = await rpc(anna, 'maak_organisatie', { p_naam: 'Afrond BV' });
    const org = (o.data as { organization_id: string }).organization_id;
    orgs.push(org);
    const code = (await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string };
    for (const wie of [bert, cleo, gijs]) expect(okVan(await rpc(wie, 'word_organisatielid', { p_code: code.code }))).toBe(true);
    team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Afrond' })).data as { group_id: string }).group_id;
    groepen.push(team);
    registreerGroep(team);
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', team).single();
    for (const wie of [bert, cleo, gijs]) {
      expect(okVan(await rpc(wie, 'join_group_with_code', { code: (g as { invite_code: string }).invite_code }))).toBe(true);
    }
    const td = await rpc(bert, 'maak_teamdoel', { p_group_id: team, p_titel: 'Samen af', p_streefdatum: datum(90) });
    doel = (td.data as { team_goal_id: string }).team_goal_id;
    bertsAandeel = ((await rpc(bert, 'neem_aandeel', { p_team_goal_id: doel, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    expect(okVan(await rpc(cleo, 'neem_aandeel', { p_team_goal_id: doel, p_antwoord: 'nee' }))).toBe(true);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    const admin = adminDb();
    for (const wie of [bert, cleo]) await admin.from('points_ledger').delete().eq('user_id', wie.id);
    if (groepen.length > 0) {
      await admin.from('team_goals' as never).delete().in('group_id' as never, groepen as never);
      await admin.from('chat_messages').delete().in('group_id', groepen);
      await admin.from('group_members').delete().in('group_id', groepen);
      await admin.from('groups').delete().in('id', groepen);
    }
    if (orgs.length > 0) {
      await admin.from('organization_members' as never).delete().in('organization_id' as never, orgs as never);
      await admin.from('organizations' as never).delete().in('id' as never, orgs as never);
    }
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  /** Wat de kaart van `wie` nu toont: de stand van het teamdoel en de afrondstand, door de functie van het scherm. */
  async function kaartVan(wie: TestUser): Promise<string> {
    return als(wie, async () => {
      const stand = await organisaties.laadTeamdoel(doel, wie.id);
      if (stand === null) return 'geen toegang';
      const afrond = await organisaties.laadAfrondstand(doel);
      return afrondweergave(stand.teamdoel.status, stand.balk.aantal, afrond);
    });
  }

  it('zonder gedane stap toont de kaart geen knop, en de server weigert ook', async () => {
    expect(await kaartVan(bert)).toBe('geenstap');
    expect(await als(bert, () => organisaties.vraagTeamafronding(doel))).toEqual({
      ok: false,
      melding: t('teamdoel.afronden_geen_stap'),
    });
  }, TEST_TIMEOUT);

  it('de vrager en een teamgenoot zien elk hun eigen stand', async () => {
    const { data, error } = await bert.db.from('milestones').insert({ goal_id: bertsAandeel, title: 'Stap', order_index: 0 } as never).select('id').single();
    expect(error).toBeNull();
    expect((await bert.db.from('milestones').update({ status: 'done' } as never).eq('id', (data as { id: string }).id)).error).toBeNull();

    expect(await kaartVan(bert)).toBe('aanvragen');
    expect(await kaartVan(cleo)).toBe('aanvragen');
    expect(await als(bert, () => organisaties.vraagTeamafronding(doel))).toEqual({ ok: true, waarde: true });
    expect(await kaartVan(bert)).toBe('wachten');
    expect(await kaartVan(cleo)).toBe('goedkeuren');
  }, TEST_TIMEOUT);

  it('de rij noemt niemand: precies twee booleans, en geen id van de vrager', async () => {
    const r = await rpc(cleo, 'teamdoel_afrondstand', { p_team_goal_id: doel });
    expect(r.error).toBeNull();
    expect(r.data).toEqual([{ gevraagd: true, door_mij: false }]);
    expect(JSON.stringify(r.data)).not.toContain(bert.id);
  }, TEST_TIMEOUT);

  it('geen lid: nul rijen, ook voor de organisatiebeheerder, gelijk aan een verzonnen id', async () => {
    for (const wie of [anna, frits]) {
      const r = await rpc(wie, 'teamdoel_afrondstand', { p_team_goal_id: doel });
      expect(r.error).toBeNull();
      expect(r.data).toEqual([]);
      expect(await als(wie, () => organisaties.laadAfrondstand(doel))).toBe('buiten');
    }
    const verzonnen = await rpc(cleo, 'teamdoel_afrondstand', { p_team_goal_id: '00000000-0000-4000-8000-000000000000' });
    expect(verzonnen.data).toEqual([]);
    const anoniem = await anonDb().rpc('teamdoel_afrondstand' as never, { p_team_goal_id: doel } as never);
    expect(anoniem.error?.code).toBe('42501');
  }, TEST_TIMEOUT);

  it('een oud-lid leest de stand niet meer (securityreview, Laag 3)', async () => {
    expect((await rpc(gijs, 'teamdoel_afrondstand', { p_team_goal_id: doel })).data).toEqual([
      { gevraagd: true, door_mij: false },
    ]);
    expect((await rpc(gijs, 'verlaat_groep', { p_group_id: team, p_bevestigd: true })).error).toBeNull();
    expect((await rpc(gijs, 'teamdoel_afrondstand', { p_team_goal_id: doel })).data).toEqual([]);
  }, TEST_TIMEOUT);

  it('een scherm dat achterloopt: de vrager krijgt de reden, en de server keurt niets goed', async () => {
    expect(await als(bert, () => organisaties.keurTeamafrondingGoed(doel))).toEqual({
      ok: false,
      melding: t('teamdoel.afronden_eigen'),
    });
    const { data } = await adminDb().from('points_ledger').select('id').eq('reason', 'team_goal_bonus' as never).in('user_id', [bert.id, cleo.id]);
    expect(data).toEqual([]);
  }, TEST_TIMEOUT);

  it('de naad: goedkeuren via de kaart zet de teambonus in het puntenboek van elke eigenaar, en de kaart toont afgerond', async () => {
    expect(await als(cleo, () => organisaties.keurTeamafrondingGoed(doel))).toEqual({ ok: true, waarde: true });
    for (const wie of [bert, cleo]) {
      const { data, error } = await adminDb()
        .from('points_ledger')
        .select('delta, ref_id')
        .eq('user_id', wie.id)
        .eq('reason', 'team_goal_bonus' as never);
      expect(error).toBeNull();
      expect(data).toEqual([{ delta: 2, ref_id: doel }]);
    }
    // Wie zijn eigen puntenboek leest, ziet zijn eigen bonus en niet die van een ander (rij 6 en 47).
    const eigen = await cleo.db.from('points_ledger').select('user_id').eq('reason', 'team_goal_bonus' as never);
    expect((eigen.data ?? []).map((r) => r.user_id)).toEqual([cleo.id]);
    expect(await kaartVan(bert)).toBe('afgerond');
    expect(await kaartVan(cleo)).toBe('afgerond');
    expect(await als(cleo, () => organisaties.laadAfrondstand(doel))).toBe('geen');
  }, TEST_TIMEOUT);

  it('een aanvraag van een verwijderd account telt niet, net als in de RPC', async () => {
    const td = await rpc(cleo, 'maak_teamdoel', { p_group_id: team, p_titel: 'Tweede', p_streefdatum: datum(90) });
    const tweede = (td.data as { team_goal_id: string }).team_goal_id;
    const r = await adminDb()
      .from('team_goals' as never)
      .update({ afronding_gevraagd_op: new Date().toISOString(), afronding_gevraagd_door: null } as never)
      .eq('id' as never, tweede as never);
    expect(r.error).toBeNull();
    expect((await rpc(cleo, 'teamdoel_afrondstand', { p_team_goal_id: tweede })).data).toEqual([
      { gevraagd: false, door_mij: false },
    ]);
  }, TEST_TIMEOUT);

  it('in een gearchiveerde teamgroep geen stand en geen kaart, ook al is het teamdoel nog leesbaar (Laag 1 en 3)', async () => {
    const td = await rpc(cleo, 'maak_teamdoel', { p_group_id: team, p_titel: 'Derde', p_streefdatum: datum(90) });
    const derde = (td.data as { team_goal_id: string }).team_goal_id;
    expect((await rpc(anna, 'archiveer_groep', { p_group_id: team, p_bevestigd: true })).error).toBeNull();
    expect((await rpc(cleo, 'teamdoel_afrondstand', { p_team_goal_id: derde })).data).toEqual([]);
    const kaart = await als(cleo, async () => {
      const stand = await organisaties.laadTeamdoel(derde, cleo.id);
      if (stand === null) return 'geen toegang';
      return afrondweergave(stand.teamdoel.status, stand.balk.aantal, await organisaties.laadAfrondstand(derde));
    });
    // Leesbaar of niet: in geen van beide gevallen een knop die de server weigert.
    expect(['geen', 'geen toegang']).toContain(kaart);
  }, TEST_TIMEOUT);
});
