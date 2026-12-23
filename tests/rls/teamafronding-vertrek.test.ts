import { spawn, type ChildProcess } from 'node:child_process';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  adminDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  verwijderAuthGebruiker,
  type TestUser,
} from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { PSQL_OMGEVING, psql, psqlBasisArgumenten } from './psql-stack';

/**
 * Een afrondaanvraag vervalt als de aanvrager vertrekt — QS8-888 (regel 18, de naad, per route).
 *
 * Besluit van Quinten (09-12-2026): de aanvraag vervalt bij vertrek. Daarna kan een ander lid opnieuw aanvragen, en
 * er komt geen bericht of spoor in de groep. De grendel is één trigger op `group_members` (0361). Deze test gaat
 * langs elke route die daar landt, via de RPC die de app gebruikt, en kijkt naar wat de overgebleven teamgenoot op
 * zijn kaart krijgt (`afrondweergave()` op `laadAfrondstand()`).
 *
 * ⚠️ **Twee tegenproeven.** Vertrekt een ander lid dan de aanvrager, dan blijft de aanvraag staan. En een groep die
 *    zelf verdwijnt, verdwijnt nog steeds: `bewaak_teamdoel()` weigert een UPDATE op een teamdoel zonder groep, en
 *    de trigger raakt dan niets aan.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 09-12-2026, telkens één mutatie in de lokale database met
 *    `create or replace`, daarna 0361 opnieuw afgespeeld):
 *
 *    1. De trigger weg (`drop trigger group_members_afronding_vervalt`) → de vier routetests rood; de twee
 *       tegenproeven groen.
 *    2. De toets op de vertrekker (`t.afronding_gevraagd_door = v_lid or … is null`) vervangen door `true` → alleen
 *       "vertrekt een ander lid" rood.
 *    3. De tak `or t.afronding_gevraagd_door is null` weg → alleen "route 4" rood. Bij een accountverwijdering zet de
 *       foreign key de aanvrager dus al op null vóór deze trigger vuurt; die tak is de grendel van route 4 en geen
 *       vangnet.
 *    4. De bestaanstoets op `groups` weg → **groen**, en dat is gemeten en geen vergissing. Bij een cascade vanuit
 *       `groups` zijn de teamdoelen al weg wanneer de trigger vuurt, dus de UPDATE raakt niets. De toets blijft staan
 *       als vangnet voor de andere volgorde; hij is lokaal niet rood te krijgen, en dat staat in de kop van 0361.
 *    5. `keur_teamdoel_goed()` teruggezet op 0326 (zonder `perform 1 from groups … for key share`) → alleen "vergrendelt
 *       de groep vóór het teamdoel" rood, met "de lockvolgorde is omgekeerd". En de grant van die functie weg → rood
 *       met "deze test meet dan niets", want de goedkeuring wacht dan niet op een lock. ⚠️ Die ijking was eerst drie
 *       keer vals groen: de aanroep vertrok pas bij de `await`, het teruggezette lichaam had zijn `grant` verloren
 *       (een 403 in plaats van de oude volgorde), en er was geen toets dat de goedkeuring echt wachtte (herreview).
 *       Een rood is pas een rood als je weet wát er rood werd.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 90_000;

let actief: TestUser | null = null;

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => {
    const wie = actief;
    if (wie === null) throw new Error('teamafronding-vertrek: geen actieve gebruiker');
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
let houder: ChildProcess | undefined;
const groepen: string[] = [];

describe.runIf(rlsTestsConfigured)('een afrondaanvraag vervalt als de aanvrager vertrekt (QS8-888)', () => {
  let anna: TestUser; // organisatiebeheerder, geen lid; zet een lid uit
  let bert: TestUser; // blijft; heeft het aandeel met de stap
  let cleo: TestUser; // verlaat de groep
  let dirk: TestUser; // wordt eruit gezet
  let eva: TestUser; // verlaat de organisatie
  let fien: TestUser; // verwijdert haar account
  let gijs: TestUser; // vertrekt zonder een aanvraag te hebben gedaan
  let org: string;
  let team: string;
  let code: string;

  async function wordLid(wie: TestUser, groep: string): Promise<void> {
    expect(okVan(await rpc(wie, 'word_organisatielid', { p_code: code }))).toBe(true);
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', groep).single();
    expect(okVan(await rpc(wie, 'join_group_with_code', { code: (g as { invite_code: string }).invite_code }))).toBe(true);
  }

  /** Een nieuw teamdoel in `groep` met een gedane stap van bert, zodat afronden kan (besluit M2). */
  async function teamdoelMetStap(groep: string, titel: string): Promise<string> {
    const td = await rpc(bert, 'maak_teamdoel', { p_group_id: groep, p_titel: titel, p_streefdatum: datum(90) });
    const id = (td.data as { team_goal_id: string }).team_goal_id;
    const aandeel = ((await rpc(bert, 'neem_aandeel', { p_team_goal_id: id, p_antwoord: 'nee' })).data as { goal_id: string }).goal_id;
    const { data, error } = await bert.db.from('milestones').insert({ goal_id: aandeel, title: 'Stap', order_index: 0 } as never).select('id').single();
    expect(error).toBeNull();
    expect((await bert.db.from('milestones').update({ status: 'done' } as never).eq('id', (data as { id: string }).id)).error).toBeNull();
    return id;
  }

  /** Wat bert op zijn kaart ziet. */
  async function kaartVanBert(doel: string): Promise<string> {
    return als(bert, async () => {
      const stand = await organisaties.laadTeamdoel(doel, bert.id);
      if (stand === null) return 'geen toegang';
      return afrondweergave(stand.teamdoel.status, stand.balk.aantal, await organisaties.laadAfrondstand(doel));
    });
  }

  /** Na het vertrek: bert ziet geen aanvraag, de rij noemt niets, en bert kan zelf aanvragen. Geen spoor in de groep. */
  async function vervallen(doel: string, berichtenVoor: number): Promise<void> {
    expect((await rpc(bert, 'teamdoel_afrondstand', { p_team_goal_id: doel })).data).toEqual([{ gevraagd: false, door_mij: false }]);
    expect(await kaartVanBert(doel)).toBe('aanvragen');
    const { data: rij } = await adminDb()
      .from('team_goals' as never)
      .select('afronding_gevraagd_door, afronding_gevraagd_op')
      .eq('id' as never, doel as never)
      .single();
    expect(rij).toEqual({ afronding_gevraagd_door: null, afronding_gevraagd_op: null });
    expect(await berichtenOver(doel)).toBe(berichtenVoor);
    expect(await als(bert, () => organisaties.vraagTeamafronding(doel))).toEqual({ ok: true, waarde: true });
  }

  /** Systeemberichten in de teamgroep die met een afronding te maken hebben; het vertrek zelf laat zijn eigen bericht na. */
  async function berichtenOver(_doel: string): Promise<number> {
    const { count, error } = await adminDb()
      .from('chat_messages')
      .select('id', { count: 'exact', head: true })
      .eq('group_id', team)
      .like('system_event' as never, 'team_goal%' as never);
    expect(error).toBeNull();
    return count ?? 0;
  }

  beforeAll(async () => {
    [anna, bert, cleo, dirk, eva, fien, gijs] = await Promise.all([
      createTestUser('tvertr-anna'),
      createTestUser('tvertr-bert'),
      createTestUser('tvertr-cleo'),
      createTestUser('tvertr-dirk'),
      createTestUser('tvertr-eva'),
      createTestUser('tvertr-fien'),
      createTestUser('tvertr-gijs'),
    ]);
    await laatOrganisatieAanmaken(anna);
    org = ((await rpc(anna, 'maak_organisatie', { p_naam: 'Vertrek BV' })).data as { organization_id: string }).organization_id;
    orgs.push(org);
    code = ((await rpc(anna, 'organisatie_uitnodigcode', { p_organization_id: org })).data as { code: string }).code;
    team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Vertrek' })).data as { group_id: string }).group_id;
    groepen.push(team);
    registreerGroep(team);
    for (const wie of [bert, cleo, dirk, eva, fien, gijs]) await wordLid(wie, team);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    houder?.kill('SIGKILL');
    const admin = adminDb();
    for (const wie of [bert, cleo, dirk, eva, gijs]) await admin.from('points_ledger').delete().eq('user_id', wie.id);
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

  it('vertrekt een ander lid dan de aanvrager, dan blijft de aanvraag staan (tegenproef)', async () => {
    const doel = await teamdoelMetStap(team, 'Tegenproef');
    expect(okVan(await rpc(cleo, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);
    expect((await rpc(gijs, 'verlaat_groep', { p_group_id: team, p_bevestigd: true })).error).toBeNull();
    expect(await kaartVanBert(doel)).toBe('goedkeuren');
    // Opruimen voor de volgende test: cleo trekt haar eigen aanvraag in.
    expect(okVan(await rpc(cleo, 'trek_teamdoel_afronding_in', { p_team_goal_id: doel }))).toBe(true);
  }, TEST_TIMEOUT);

  it('route 1: de aanvrager verlaat de groep', async () => {
    const doel = await teamdoelMetStap(team, 'Route 1');
    expect(okVan(await rpc(cleo, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);
    expect(await kaartVanBert(doel)).toBe('goedkeuren');
    const voor = await berichtenOver(doel);
    expect((await rpc(cleo, 'verlaat_groep', { p_group_id: team, p_bevestigd: true })).error).toBeNull();
    await vervallen(doel, voor);
  }, TEST_TIMEOUT);

  it('route 2: de aanvrager wordt eruit gezet', async () => {
    const doel = await teamdoelMetStap(team, 'Route 2');
    expect(okVan(await rpc(dirk, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);
    const voor = await berichtenOver(doel);
    const uit = await rpc(anna, 'verwijder_lid', { p_group_id: team, p_user_id: dirk.id, p_bevestigd: true });
    expect(uit.error).toBeNull();
    expect((uit.data as { ok?: boolean } | null)?.ok ?? true).toBe(true);
    await vervallen(doel, voor);
  }, TEST_TIMEOUT);

  it('route 3: de aanvrager verlaat de organisatie', async () => {
    const doel = await teamdoelMetStap(team, 'Route 3');
    expect(okVan(await rpc(eva, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);
    const voor = await berichtenOver(doel);
    const weg = await rpc(eva, 'verlaat_organisatie', { p_organization_id: org });
    expect(weg.error).toBeNull();
    await vervallen(doel, voor);
  }, TEST_TIMEOUT);

  it('route 4: de aanvrager verwijdert haar account', async () => {
    const doel = await teamdoelMetStap(team, 'Route 4');
    expect(okVan(await rpc(fien, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);
    const voor = await berichtenOver(doel);
    expect(await verwijderAuthGebruiker(fien.id)).toBeNull();
    await vervallen(doel, voor);
  }, TEST_TIMEOUT);

  it('een groep die zelf verdwijnt, verdwijnt nog steeds, ook met een openstaande aanvraag (tegenproef)', async () => {
    const tweede = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team Weg' })).data as { group_id: string }).group_id;
    groepen.push(tweede);
    registreerGroep(tweede);
    const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', tweede).single();
    for (const wie of [bert, gijs]) {
      expect(okVan(await rpc(wie, 'join_group_with_code', { code: (g as { invite_code: string }).invite_code }))).toBe(true);
    }
    const doel = await teamdoelMetStap(tweede, 'Verdwijnt');
    expect(okVan(await rpc(gijs, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);
    await adminDb().from('chat_messages').delete().eq('group_id', tweede);
    await adminDb().from('group_events' as never).delete().eq('group_id' as never, tweede as never);
    const weg = await adminDb().from('groups').delete().eq('id', tweede);
    expect(weg.error).toBeNull();
    const { data: rest } = await adminDb().from('team_goals' as never).select('id').eq('id' as never, doel as never);
    expect(rest).toEqual([]);
  }, TEST_TIMEOUT);

  it('keur_teamdoel_goed() vergrendelt de groep vóór het teamdoel, zoals een vertrek (securityreview M1)', async () => {
    // Een vertrek neemt `groups … for update` en raakt daarna het teamdoel. Neemt de goedkeuring het teamdoel eerst,
    // dan wachten de twee op elkaar. Deze test legt de volgorde vast: terwijl sessie A de groep vasthoudt, mag de
    // goedkeuring het teamdoel nog niet hebben, dus `for update nowait` van sessie C moet slagen.
    const hans = await createTestUser('tvertr-hans');
    await wordLid(hans, team);
    const doel = await teamdoelMetStap(team, 'Lockvolgorde');
    expect(okVan(await rpc(hans, 'vraag_teamdoel_afronding', { p_team_goal_id: doel }))).toBe(true);

    houder = spawn('psql', psqlBasisArgumenten(), { env: PSQL_OMGEVING });
    houder.stdin?.write(`begin; select 1 from public.groups where id = '${team}' for update; select pg_sleep(6); rollback;\n`);
    const tot = Date.now() + 15_000;
    let houdt = false;
    while (Date.now() < tot && !houdt) {
      houdt = psql(`select count(*) from pg_stat_activity where query like '%pg_sleep(6)%' and state = 'active' and pid <> pg_backend_pid()`) !== '0';
      if (!houdt) await new Promise((klaar) => setTimeout(klaar, 100));
    }
    expect(houdt, 'sessie A houdt de groep niet vast; deze test meet dan niets').toBe(true);

    // ⚠️ `.then()` en geen kale aanroep: een verzoek van supabase-js vertrekt pas als iemand erop wacht. 📏 Zonder
    //    dit stond de goedkeuring na een seconde nog niet in `pg_stat_activity`, en was deze test groen zonder iets
    //    te meten, ook met de lockvolgorde van 0326.
    const goedkeuring = bert.db.rpc('keur_teamdoel_goed' as never, { p_team_goal_id: doel } as never).then((r) => r);
    // ⚠️ Eerst zien dat de goedkeuring echt in de database op een lock wacht (securityreview, herreview M1). Zonder
    //    dit is "vrij" ook waar als de aanroep nog niet aangekomen is, of meteen faalde en het teamdoel losliet.
    const wachtTot = Date.now() + 10_000;
    let wacht = false;
    while (Date.now() < wachtTot && !wacht) {
      wacht = psql(
        `select count(*) from pg_stat_activity where query like '%keur_teamdoel_goed%' and wait_event_type = 'Lock' and pid <> pg_backend_pid()`,
      ) !== '0';
      if (!wacht) await new Promise((klaar) => setTimeout(klaar, 50));
    }
    expect(wacht, 'de goedkeuring wacht niet op een lock; deze test meet dan niets').toBe(true);
    let vrij = true;
    try {
      psql(`begin; select 1 from public.team_goals where id = '${doel}' for update nowait; rollback;`);
    } catch {
      vrij = false;
    }
    // ⚠️ De backend van A beëindigen en niet alleen de client: na een `kill` zit de backend zijn `pg_sleep` uit en
    //    houdt hij de groep vast, en dan loopt de goedkeuring op de `lock_timeout` van PostgREST stuk (3 s). 📏 Gemeten.
    psql(`select pg_terminate_backend(pid) from pg_stat_activity where query like '%pg_sleep(6)%' and pid <> pg_backend_pid()`);
    houder.kill('SIGKILL');
    houder = undefined;
    expect(vrij, 'de goedkeuring hield het teamdoel al vast terwijl de groep bezet was: de lockvolgorde is omgekeerd').toBe(true);
    // En na het loslaten slaagt hij gewoon: de volgorde kost geen afronding.
    expect(okVan(await goedkeuring)).toBe(true);
  }, TEST_TIMEOUT);
});
