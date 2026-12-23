import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, now, userCycle } from '../../src/shared/time';
import { koppelDoel, adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';

/**
 * Een eigen vertrek loopt altijd via `verlaat_groep()` — QS8-890 (regel 18, de naad).
 *
 * De belofte is niet "de guard weigert een PATCH" maar "wie vertrekt, laat niets achter": geen open
 * `deadline_requests`, geen `goal_group_links`, geen afrondaanvraag van een teamdoel (0361). `verlaat_groep()` ruimt
 * de eerste twee op en de trigger van 0361 de derde. Een kale PATCH van je eigen lidmaatschap naar `inactive` sloeg
 * de eerste twee over (securityreview QS8-888, Laag 4). Daarom toetst elke test hier de opruiming zelf, en niet alleen
 * de foutcode.
 *
 * ⚠️ **De beheerder heeft telkens een mede-beheerder.** Zonder die tweede beheerder vangt `last_admin` (0102) de PATCH
 *    al, en dan meet deze test die grendel en niet de nieuwe. De tweede beheerder wordt met `adminDb()` gezet: er is
 *    geen RPC die promoveert (`rol_van_een_ander`), en `service_role` gaat in de guard langs de vroege uitgang.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 10-12-2026, lokale stack): zonder 0363 (de guard teruggezet
 *    uit 0317) worden de twee PATCH-tests rood: de PATCH landt zonder fout en het lid staat op `inactive`, terwijl
 *    zijn verzoek `open` blijft en zijn koppeling blijft staan. De twee `verlaat_groep()`-tests vallen dan óók om,
 *    maar als gevolg: het lid is al inactief, dus koppelen (`42501`) en aanvragen lukken niet meer. Dat is de
 *    volgorde in dit bestand, geen tweede grendel.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 90_000;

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

const cycle = userCycle({ weekStartDay: 1, tz: 'Europe/Amsterdam' }, now());
const laterDanDeCyclus = addDays(cycle.endDate, 30);

const groepen: string[] = [];
const orgs: string[] = [];

async function maakBeheerder(groep: string, wie: TestUser): Promise<void> {
  const { error } = await adminDb().from('group_members').update({ role: 'admin' }).eq('group_id', groep).eq('user_id', wie.id);
  expect(error).toBeNull();
}

async function lidstatus(groep: string, wie: TestUser): Promise<string | null> {
  const { data } = await adminDb().from('group_members').select('status').eq('group_id', groep).eq('user_id', wie.id).maybeSingle();
  return (data as { status: string } | null)?.status ?? null;
}

/** De kale PATCH die de app nergens doet, maar die PostgREST wel aanneemt. */
async function zetMezelfInactief(groep: string, wie: TestUser): Promise<{ code?: string; message?: string } | null> {
  const { error } = await wie.db.from('group_members').update({ status: 'inactive' }).eq('group_id', groep).eq('user_id', wie.id);
  return error;
}

describe.runIf(rlsTestsConfigured)('een eigen vertrek loopt altijd via verlaat_groep() (QS8-890)', () => {
  // Een gewone groep: het deadline-verzoek en de koppeling.
  let kees: TestUser; // beheerder die vertrekt
  let lien: TestUser; // mede-beheerder
  let groep: string;

  // Een teamgroep: de afrondaanvraag.
  let anna: TestUser; // organisatiebeheerder, geen lid
  let bert: TestUser; // beheerder in het team, blijft; doet de stap
  let mona: TestUser; // beheerder in het team, vraagt de afronding aan en vertrekt
  let olga: TestUser; // gewoon teamlid, verlaat de organisatie
  let org: string;
  let team: string;

  /** Een doel van kees, gekoppeld aan de groep, met een open verzoek om de streefdatum te verschuiven. */
  async function doelMetVerzoek(titel: string): Promise<{ doel: string; verzoek: string }> {
    const { data: d, error } = await kees.db.from('goals').insert({ owner_id: kees.id, title: titel, target_date: cycle.endDate }).select('id').single();
    expect(error).toBeNull();
    const doel = (d as { id: string }).id;
    expect((await koppelDoel(kees.db, { goal_id: doel, group_id: groep })).error).toBeNull();
    const gevraagd = await rpc(kees, 'vraag_deadline_verschuiving', {
      p_goal_id: doel,
      p_group_id: groep,
      p_new_date: laterDanDeCyclus,
      p_reason: 'Ik heb hier echt meer tijd voor nodig dan ik van tevoren dacht.',
    });
    expect(okVan(gevraagd), JSON.stringify(gevraagd)).toBe(true);
    const { data: v } = await adminDb().from('deadline_requests').select('id').eq('goal_id', doel).eq('group_id', groep).single();
    return { doel, verzoek: (v as { id: string }).id };
  }

  async function verzoekstatus(verzoek: string): Promise<string | undefined> {
    const { data } = await adminDb().from('deadline_requests').select('status').eq('id', verzoek).single();
    return (data as { status: string } | null)?.status;
  }

  async function gekoppeld(doel: string): Promise<boolean> {
    const { data } = await adminDb().from('goal_group_links').select('goal_id').eq('goal_id', doel).eq('group_id', groep);
    return (data ?? []).length > 0;
  }

  /** Een teamdoel met een gedane stap van bert, en een afrondaanvraag van mona. */
  async function teamdoelMetAanvraag(titel: string): Promise<string> {
    const td = await rpc(bert, 'maak_teamdoel', { p_group_id: team, p_titel: titel, p_streefdatum: datum(90) });
    const id = (td.data as { team_goal_id: string }).team_goal_id;
    const aandeel = ((await rpc(bert, 'neem_aandeel', { p_team_goal_id: id, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    const { data, error } = await bert.db.from('milestones').insert({ goal_id: aandeel, title: 'Stap', order_index: 0 } as never).select('id').single();
    expect(error).toBeNull();
    expect((await bert.db.from('milestones').update({ status: 'done' } as never).eq('id', (data as { id: string }).id)).error).toBeNull();
    expect(okVan(await rpc(mona, 'vraag_teamdoel_afronding', { p_team_goal_id: id }))).toBe(true);
    return id;
  }

  async function aanvraagStaat(doel: string): Promise<boolean> {
    const stand = await rpc(bert, 'teamdoel_afrondstand', { p_team_goal_id: doel });
    expect(stand.error).toBeNull();
    return (stand.data as { gevraagd: boolean }[])[0]?.gevraagd === true;
  }

  beforeAll(async () => {
    [kees, lien, anna, bert, mona, olga] = await Promise.all([
      createTestUser('eigvertr-kees'),
      createTestUser('eigvertr-lien'),
      createTestUser('eigvertr-anna'),
      createTestUser('eigvertr-bert'),
      createTestUser('eigvertr-mona'),
      createTestUser('eigvertr-olga'),
    ]);

    const g = await rpc(kees, 'create_group', { group_name: 'Eigen vertrek' });
    const gg = (g.data as { group: { id: string; invite_code: string } }).group;
    groep = gg.id;
    groepen.push(groep);
    registreerGroep(groep);
    expect(okVan(await rpc(lien, 'join_group_with_code', { code: gg.invite_code }))).toBe(true);
    await maakBeheerder(groep, lien);

    await laatOrganisatieAanmaken(anna);
    org = ((await rpc(anna, 'maak_organisatie', { p_naam: 'Eigen Vertrek BV' })).data as { organization_id: string }).organization_id;
    orgs.push(org);
    const code = ((await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string }).code;
    team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Eigen Vertrek' })).data as { group_id: string }).group_id;
    groepen.push(team);
    registreerGroep(team);
    const { data: t } = await adminDb().from('groups').select('invite_code').eq('id', team).single();
    for (const wie of [bert, mona]) {
      expect(okVan(await rpc(wie, 'word_organisatielid', { p_code: code }))).toBe(true);
      expect(okVan(await rpc(wie, 'join_group_with_code', { code: (t as { invite_code: string }).invite_code }))).toBe(true);
      await maakBeheerder(team, wie);
    }
    expect(okVan(await rpc(olga, 'word_organisatielid', { p_code: code }))).toBe(true);
    expect(okVan(await rpc(olga, 'join_group_with_code', { code: (t as { invite_code: string }).invite_code }))).toBe(true);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    const admin = adminDb();
    for (const wie of [bert, mona]) await admin.from('points_ledger').delete().eq('user_id', wie.id);
    if (groepen.length > 0) {
      await admin.from('team_goals' as never).delete().in('group_id' as never, groepen as never);
      await admin.from('deadline_requests').delete().in('group_id', groepen);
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

  it('een beheerder met een mede-beheerder zet zichzelf niet met een PATCH op inactive, en er blijft niets half achter', async () => {
    const { doel, verzoek } = await doelMetVerzoek('Doel met een verzoek, PATCH');

    const fout = await zetMezelfInactief(groep, kees);

    expect(fout?.message).toBe('eigen_vertrek_buiten_de_rpc');
    expect(await lidstatus(groep, kees)).toBe('active');
    expect(await verzoekstatus(verzoek)).toBe('open');
    expect(await gekoppeld(doel)).toBe(true);
  }, TEST_TIMEOUT);

  it('ook status en rol tegelijk: geweigerd, en er blijft niets half achter (securityreview QS8-890, L2)', async () => {
    // ⚠️ Zet een refactor de voorwaarde om naar "alleen als de rol gelijk blijft", dan glipt deze vorm erdoor.
    const { doel, verzoek } = await doelMetVerzoek('Doel met een verzoek, PATCH met rol');

    const { error } = await kees.db.from('group_members').update({ status: 'inactive', role: 'member' }).eq('group_id', groep).eq('user_id', kees.id);

    expect(error?.message).toBe('eigen_vertrek_buiten_de_rpc');
    const { data } = await adminDb().from('group_members').select('status, role').eq('group_id', groep).eq('user_id', kees.id).single();
    expect(data).toEqual({ status: 'active', role: 'admin' });
    expect(await verzoekstatus(verzoek)).toBe('open');
    expect(await gekoppeld(doel)).toBe(true);
  }, TEST_TIMEOUT);

  it('dezelfde beheerder vertrekt via verlaat_groep(): het verzoek is ingetrokken en de koppeling is weg', async () => {
    const { doel, verzoek } = await doelMetVerzoek('Doel met een verzoek, RPC');

    expect(okVan(await rpc(kees, 'verlaat_groep', { p_group_id: groep, p_bevestigd: true }))).toBe(true);

    expect(await lidstatus(groep, kees)).toBeNull();
    expect(await verzoekstatus(verzoek)).toBe('withdrawn');
    expect(await gekoppeld(doel)).toBe(false);
  }, TEST_TIMEOUT);

  it('in een teamgroep: de PATCH wordt geweigerd en de afrondaanvraag blijft staan zolang de aanvrager lid is', async () => {
    const doel = await teamdoelMetAanvraag('PATCH');

    const fout = await zetMezelfInactief(team, mona);

    expect(fout?.message).toBe('eigen_vertrek_buiten_de_rpc');
    expect(await lidstatus(team, mona)).toBe('active');
    expect(await aanvraagStaat(doel)).toBe(true);
    // Opruimen voor de volgende test.
    expect(okVan(await rpc(mona, 'trek_teamdoel_afronding_in', { p_team_goal_id: doel }))).toBe(true);
  }, TEST_TIMEOUT);

  it('in een teamgroep: vertrekt de aanvrager via verlaat_groep(), dan vervalt de aanvraag en is haar koppeling weg', async () => {
    const doel = await teamdoelMetAanvraag('RPC');
    // Mona's eigen aandeel, gekoppeld aan de teamgroep door `neem_aandeel()`.
    const aandeel = ((await rpc(mona, 'neem_aandeel', { p_team_goal_id: doel, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    const voor = await adminDb().from('goal_group_links').select('goal_id').eq('goal_id', aandeel).eq('group_id', team);
    expect(voor.data ?? []).toHaveLength(1);

    expect(okVan(await rpc(mona, 'verlaat_groep', { p_group_id: team, p_bevestigd: true }))).toBe(true);

    expect(await lidstatus(team, mona)).toBeNull();
    expect(await aanvraagStaat(doel)).toBe(false);
    const na = await adminDb().from('goal_group_links').select('goal_id').eq('goal_id', aandeel).eq('group_id', team);
    expect(na.data ?? []).toEqual([]);
  }, TEST_TIMEOUT);

  /**
   * De route waarlangs je eigen rij wél op `inactive` gaat: `verlaat_organisatie()` zet elke teamrij van de vertrekker
   * op `inactive`, met de vertrekker zelf als `auth.uid()`. Dat is geen uitzetting, dus `meld_uitzetting()` schrijft
   * geen `member_removed` (de voorwaarde `auth.uid() <> new.user_id`). Tot QS8-890 toetste `veiligheid.test.ts` die
   * voorwaarde langs de kale PATCH die 0363 dichtzet; hier staat hij op de route die overblijft.
   *
   * 📏 Geijkt (10-12-2026): met `and (select auth.uid()) <> new.user_id` uit `meld_uitzetting()` wordt deze test rood.
   */
  it('wie de organisatie verlaat, gaat in het team op inactive, en dat heet geen uitzetting', async () => {
    const weg = await rpc(olga, 'verlaat_organisatie', { p_organization_id: org });
    expect(weg.error).toBeNull();

    expect(await lidstatus(team, olga)).toBe('inactive');
    const { data } = await adminDb()
      .from('group_events' as never)
      .select('id')
      .eq('group_id' as never, team as never)
      .eq('subject_id' as never, olga.id as never)
      .eq('event_type' as never, 'member_removed' as never);
    expect(data ?? []).toEqual([]);
  }, TEST_TIMEOUT);
});
