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
 * Een afrondaanvraag intrekken, van scherm tot stand — QS8-884 (regel 18, de naad).
 *
 * Dezelfde vorm als `tests/rls/teamafronding.test.ts` (QS8-878): de functies van de kaart draaien zelf, met de
 * gedeelde client vervangen door die van een testgebruiker.
 *
 * ⚠️ **De beloften van het besluit (Quinten, 09-12-2026):** alleen de aanvrager trekt in; een teamgenoot kan het
 *    niet, ook niet als "afwijzen" via een omweg. Er gaat geen bericht naar de groep. Daarna staat
 *    `teamdoel_afrondstand()` weer op niet-gevraagd, en kan er opnieuw worden aangevraagd en goedgekeurd.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 09-12-2026, telkens één mutatie in de lokale database met
 *    `create or replace`, daarna 0360 opnieuw afgespeeld):
 *
 *    1. De toets `afronding_gevraagd_door <> v_uid` weg → "een teamgenoot trekt niet in" rood, en daarna de twee
 *       tests die op de dan ingetrokken aanvraag verder bouwen.
 *    2. De lidtoets `is_group_member()` weg → "wie geen lid is, trekt niets in" rood.
 *    3. De toets op `status <> 'active'` weg → "na het afronden valt er niets meer in te trekken" rood.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 90_000;

let actief: TestUser | null = null;

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => {
    const wie = actief;
    if (wie === null) throw new Error('teamafronding-intrekken: geen actieve gebruiker');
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

describe.runIf(rlsTestsConfigured)('een afrondaanvraag intrekken (QS8-884)', () => {
  let anna: TestUser; // organisatiebeheerder, geen lid van de teamgroep
  let bert: TestUser; // vraagt aan
  let cleo: TestUser; // keurt goed
  let frits: TestUser; // nergens lid
  let team: string;
  let doel: string;
  let bertsAandeel: string;

  beforeAll(async () => {
    [anna, bert, cleo, frits] = await Promise.all([
      createTestUser('tintr-anna'),
      createTestUser('tintr-bert'),
      createTestUser('tintr-cleo'),
      createTestUser('tintr-frits'),
    ]);
    await laatOrganisatieAanmaken(anna);
    const o = await rpc(anna, 'maak_organisatie', { p_naam: 'Intrek BV' });
    const org = (o.data as { organization_id: string }).organization_id;
    orgs.push(org);
    const code = (await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string };
    for (const wie of [bert, cleo]) expect(okVan(await rpc(wie, 'word_organisatielid', { p_code: code.code }))).toBe(true);
    team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Intrek' })).data as { group_id: string }).group_id;
    groepen.push(team);
    registreerGroep(team);
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', team).single();
    for (const wie of [bert, cleo]) {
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

  /** Wat de kaart van `wie` nu toont, door de functie van het scherm. */
  async function kaartVan(wie: TestUser): Promise<string> {
    return als(wie, async () => {
      const stand = await organisaties.laadTeamdoel(doel, wie.id);
      if (stand === null) return 'geen toegang';
      return afrondweergave(stand.teamdoel.status, stand.balk.aantal, await organisaties.laadAfrondstand(doel));
    });
  }

  async function berichten(): Promise<number> {
    const { count, error } = await adminDb().from('chat_messages').select('id', { count: 'exact', head: true }).eq('group_id', team);
    expect(error).toBeNull();
    return count ?? 0;
  }

  let voor: number;

  it('de aanvrager vraagt aan; de kaart toont hem de intrekknop (wachten)', async () => {
    const { data, error } = await bert.db.from('milestones').insert({ goal_id: bertsAandeel, title: 'Stap', order_index: 0 } as never).select('id').single();
    expect(error).toBeNull();
    expect((await bert.db.from('milestones').update({ status: 'done' } as never).eq('id', (data as { id: string }).id)).error).toBeNull();
    expect(await als(bert, () => organisaties.vraagTeamafronding(doel))).toEqual({ ok: true, waarde: true });
    expect(await kaartVan(bert)).toBe('wachten');
    voor = await berichten();
  }, TEST_TIMEOUT);

  it('een teamgenoot trekt niet in: afwijzen bestaat niet, ook niet via deze omweg', async () => {
    expect(await als(cleo, () => organisaties.trekTeamafrondingIn(doel))).toEqual({
      ok: false,
      melding: t('teamdoel.intrekken_niet_eigen'),
    });
    expect(await kaartVan(cleo)).toBe('goedkeuren');
  }, TEST_TIMEOUT);

  it('wie geen lid is, trekt niets in, ook de organisatiebeheerder niet; anon mag de functie niet aanroepen', async () => {
    for (const wie of [anna, frits]) {
      const r = await rpc(wie, 'trek_teamdoel_afronding_in', { p_team_goal_id: doel });
      expect((r.data as { reason?: string }).reason).toBe('niet_toegestaan');
    }
    const anoniem = await anonDb().rpc('trek_teamdoel_afronding_in' as never, { p_team_goal_id: doel } as never);
    expect(anoniem.error?.code).toBe('42501');
    expect(await kaartVan(bert)).toBe('wachten');
  }, TEST_TIMEOUT);

  it('de aanvrager trekt in: de stand staat weer op niet-gevraagd, en er komt geen bericht', async () => {
    expect(await als(bert, () => organisaties.trekTeamafrondingIn(doel))).toEqual({ ok: true, waarde: true });
    for (const wie of [bert, cleo]) {
      expect((await rpc(wie, 'teamdoel_afrondstand', { p_team_goal_id: doel })).data).toEqual([
        { gevraagd: false, door_mij: false },
      ]);
      expect(await kaartVan(wie)).toBe('aanvragen');
    }
    expect(await berichten()).toBe(voor);
    // Een tweede keer verandert niets.
    expect(await als(bert, () => organisaties.trekTeamafrondingIn(doel))).toEqual({
      ok: false,
      melding: t('teamdoel.afronden_niet_gevraagd'),
    });
  }, TEST_TIMEOUT);

  it('daarna kan een ander lid opnieuw aanvragen, en de eerste aanvrager keurt goed', async () => {
    expect(await als(cleo, () => organisaties.vraagTeamafronding(doel))).toEqual({ ok: true, waarde: true });
    expect(await kaartVan(bert)).toBe('goedkeuren');
    expect(await als(bert, () => organisaties.keurTeamafrondingGoed(doel))).toEqual({ ok: true, waarde: true });
    const { data } = await adminDb().from('points_ledger').select('delta').eq('user_id', bert.id).eq('reason', 'team_goal_bonus' as never);
    expect(data).toEqual([{ delta: 2 }]);
  }, TEST_TIMEOUT);

  it('na het afronden valt er niets meer in te trekken', async () => {
    const r = await rpc(cleo, 'trek_teamdoel_afronding_in', { p_team_goal_id: doel });
    expect((r.data as { reason?: string }).reason).toBe('niet_actief');
    expect(await kaartVan(cleo)).toBe('afgerond');
  }, TEST_TIMEOUT);

  it('een aanvrager die vertrekt, trekt niets meer in, en zijn aanvraag vervalt (QS8-888, 0361)', async () => {
    const td = await rpc(bert, 'maak_teamdoel', { p_group_id: team, p_titel: 'Na vertrek', p_streefdatum: datum(90) });
    const tweede = (td.data as { team_goal_id: string }).team_goal_id;
    const aandeel = ((await rpc(bert, 'neem_aandeel', { p_team_goal_id: tweede, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    const { data, error } = await bert.db.from('milestones').insert({ goal_id: aandeel, title: 'Stap', order_index: 0 } as never).select('id').single();
    expect(error).toBeNull();
    expect((await bert.db.from('milestones').update({ status: 'done' } as never).eq('id', (data as { id: string }).id)).error).toBeNull();
    expect(okVan(await rpc(bert, 'vraag_teamdoel_afronding', { p_team_goal_id: tweede }))).toBe(true);
    expect((await rpc(bert, 'verlaat_groep', { p_group_id: team, p_bevestigd: true })).error).toBeNull();

    // Wie vertrok, is geen lid meer en trekt niets in.
    expect(((await rpc(bert, 'trek_teamdoel_afronding_in', { p_team_goal_id: tweede })).data as { reason?: string }).reason).toBe(
      'niet_toegestaan',
    );
    // ⚠️ Tot QS8-888 bleef de aanvraag hier staan en kon een teamgenoot hem goedkeuren (securityreview QS8-884,
    //    Laag 2). Besluit Quinten: de aanvraag vervalt bij vertrek. Elke vertrekroute staat in
    //    `tests/rls/teamafronding-vertrek.test.ts`; hier staat alleen wat dat voor intrekken betekent.
    expect(((await rpc(cleo, 'trek_teamdoel_afronding_in', { p_team_goal_id: tweede })).data as { reason?: string }).reason).toBe(
      'niet_gevraagd',
    );
    expect(((await rpc(cleo, 'keur_teamdoel_goed', { p_team_goal_id: tweede })).data as { reason?: string }).reason).toBe(
      'niet_gevraagd',
    );
  }, TEST_TIMEOUT);
});
