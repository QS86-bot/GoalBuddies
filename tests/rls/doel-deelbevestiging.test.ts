import { spawn } from 'node:child_process';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { adminDb, anonDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { ANTWOORD_NEE, PSQL_OMGEVING, psql, psqlBasisArgumenten } from './psql-stack';

/**
 * Een gezondheids- of verslavingsdoel komt pas bij een groep na een bevestiging voor díe groep — QS8-977, 0368.
 *
 * De belofte gaat over élke schrijver van `goal_group_links`: de knop, een kale insert via de API, `service_role`,
 * een definer en de matcher. Daarom staat er per schrijver een weigering, en naast elke weigering iets dat wél mag.
 *
 * ⚠️ Deze tests schrijven zelf op de koppeltabel en niet via `koppelDoel()`: die helper zet eerst "nee", en juist het
 *    ontbrekende antwoord en het "ja" worden hier getoetst (zie `koppelen-via-een-helper.test.ts`).
 */

const TIMEOUT = 240_000;
const LINK = 'goal_group_links';

type Uitkomst = { ok: boolean; reason?: string };
interface Fout {
  readonly code?: string;
  readonly message?: string;
  readonly details?: string;
}

async function rpc(wie: TestUser, naam: string, args: Record<string, unknown>): Promise<Uitkomst & Record<string, unknown>> {
  const { data, error } = await wie.db.rpc(naam as never, args as never);
  expect(error).toBeNull();
  return data as unknown as Uitkomst & Record<string, unknown>;
}

const bevestig = (wie: TestUser, goal: string, group: string, ja: boolean | null = true, stand: string | null = 'beschermd') =>
  rpc(wie, 'bevestig_delen', { p_goal_id: goal, p_group_id: group, p_zichtbaarheid: stand, p_bevestigd: ja });

/** Precies de upsert van `koppelDoelAanGroep()`. */
async function knop(wie: TestUser, goal_id: string, group_id: string): Promise<Fout | null> {
  const rij = { goal_id, group_id };
  const { error } = await wie.db.from(LINK).upsert(rij, { onConflict: 'goal_id,group_id', ignoreDuplicates: true });
  return error;
}

async function antwoord(wie: TestUser, goal_id: string, keuze: string): Promise<void> {
  const { error } = await wie.db
    .from('doel_gevoeligheid' as never)
    .upsert({ goal_id, antwoord: keuze } as never, { onConflict: 'goal_id' });
  expect(error).toBeNull();
}

async function maakDoel(wie: TestUser, keuze?: string, title = 'stoppen'): Promise<string> {
  const { data, error } = await wie.db
    .from('goals')
    .insert({ owner_id: wie.id, title, category: 'fitness', target_date: '2099-01-01' })
    .select('id')
    .single();
  expect(error).toBeNull();
  if (keuze !== undefined) await antwoord(wie, data!.id, keuze);
  return data!.id;
}

async function gekoppeld(goal: string): Promise<string[]> {
  const { data, error } = await adminDb().from(LINK).select('group_id').eq('goal_id', goal);
  expect(error).toBeNull();
  return data!.map((r) => r.group_id).sort();
}

async function bevestigdVoor(wie: TestUser, goal: string): Promise<string[]> {
  const { data, error } = await wie.db
    .from('doel_deelbevestiging' as never)
    .select('group_id')
    .eq('goal_id' as never, goal as never);
  expect(error).toBeNull();
  return (data as unknown as { group_id: string }[]).map((r) => r.group_id).sort();
}

/** Houdt een wijziging naar "ja" anderhalve seconde open, zodat een ander er middenin valt. */
async function zegtJaMaarNogNietVast(goal: string): Promise<{ klaar: Promise<void> }> {
  const houder = spawn('psql', psqlBasisArgumenten(), { env: PSQL_OMGEVING });
  const klaar = new Promise<void>((goed, mis) =>
    houder.on('close', (code) => (code === 0 ? goed() : mis(new Error(`houder stopte met ${code}`)))),
  );
  const begonnen = new Promise<void>((goed) => houder.stdout.on('data', (d) => String(d).includes('VAST') && goed()));
  houder.stdin.end(
    `begin; update public.doel_gevoeligheid set antwoord = 'ja' where goal_id = '${goal}';\n` +
      `select 'VAST';\nselect pg_sleep(1.5);\ncommit;\n`,
  );
  await begonnen;
  // In een object, anders wacht `await` meteen ook op de houder zelf.
  return { klaar };
}

describe.skipIf(!rlsTestsConfigured)('een gevoelig doel delen (0368)', () => {
  let anna: TestUser; // eigenaar
  let bob: TestUser; // groepsgenoot en beheerder van groep A
  let vreemd: TestUser;
  let baas: TestUser; // organisatiebeheerder
  let groepA: string;
  let groepB: string;
  let team: string;
  let org: string;
  const groepen: string[] = [];

  const groepMet = async (maker: TestUser, naam: string, leden: TestUser[]) => {
    const r = await rpc(maker, 'create_group', { group_name: naam });
    const g = r['group'] as { id: string; invite_code: string };
    registreerGroep(g.id);
    groepen.push(g.id);
    for (const lid of leden) expect((await rpc(lid, 'join_group_with_code', { code: g.invite_code })).ok).toBe(true);
    return g.id;
  };

  beforeAll(async () => {
    [anna, bob, vreemd, baas] = await Promise.all(
      ['deelbev-anna', 'deelbev-bob', 'deelbev-vreemd', 'deelbev-baas'].map(createTestUser),
    ) as [TestUser, TestUser, TestUser, TestUser];
    groepA = await groepMet(bob, 'deel A', [anna]);
    groepB = await groepMet(anna, 'deel B', [bob]);

    await laatOrganisatieAanmaken(baas);
    org = (await rpc(baas, 'maak_organisatie', { p_naam: 'Deel BV' }))['organization_id'] as string;
    const code = (await rpc(baas, 'organisatie_uitnodigcode', { p_organization_id: org }))['code'];
    expect((await rpc(anna, 'word_organisatielid', { p_code: code })).ok).toBe(true);
    team = (await rpc(baas, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Deelteam' }))['group_id'] as string;
    registreerGroep(team);
    groepen.push(team);
    const { data } = await adminDb().from('groups').select('invite_code').eq('id', team).single();
    for (const lid of [anna, baas]) expect((await rpc(lid, 'join_group_with_code', { code: data!.invite_code })).ok).toBe(true);
  }, TIMEOUT);

  afterAll(async () => {
    const admin = adminDb();
    await admin.from('group_members').delete().in('group_id', groepen);
    await admin.from('groups').delete().in('id', groepen);
    if (org) {
      await admin.from('organization_members' as never).delete().eq('organization_id' as never, org as never);
      await admin.from('organizations' as never).delete().eq('id' as never, org as never);
    }
    await removeTestUsers();
  }, TIMEOUT);

  describe('de grendel op de koppeling', () => {
    it('weigert een doel zonder antwoord, en zegt de eigenaar waarom', async () => {
      const doel = await maakDoel(anna);
      expect(await knop(anna, doel, groepA)).toMatchObject({ code: '23514', details: 'gevoelig_niet_beantwoord' });
      expect(await gekoppeld(doel)).toEqual([]);
    });

    it.each(['nee', 'liever_niet'])('laat "%s" door zonder bevestiging, ook naar een teamgroep', async (keuze) => {
      const doel = await maakDoel(anna, keuze);
      expect(await knop(anna, doel, groepA)).toBeNull();
      expect(await knop(anna, doel, team)).toBeNull();
      expect(await gekoppeld(doel)).toEqual([groepA, team].sort());
      expect(await bevestig(anna, doel, groepB)).toEqual({ ok: false, reason: 'niet_nodig' });
    });

    it('weigert "ja" zonder bevestiging via de knop, service_role en een definer', async () => {
      const doel = await maakDoel(anna, 'ja');
      const reden = { code: '23514', details: 'gevoelig_niet_bevestigd' };
      expect(await knop(anna, doel, groepA)).toMatchObject(reden);

      const systeem = await adminDb().from(LINK).insert({ goal_id: doel, group_id: groepA });
      expect(systeem.error).toMatchObject(reden);

      // Een definer die in de sessie van de eigenaar koppelt, langs elke policy: de vorm van `neem_aandeel()`.
      expect(() =>
        psql(`begin;
          create function public.proef_koppel() returns void language sql security definer as
            $f$ insert into public.goal_group_links (goal_id, group_id) values ('${doel}', '${groepA}') $f$;
          select set_config('request.jwt.claims', '{"sub":"${anna.id}"}', true);
          set local role authenticated;
          select public.proef_koppel();
          rollback;`),
      ).toThrow(/uitdrukkelijke bevestiging/);
      expect(await gekoppeld(doel)).toEqual([]);
    });

    it('bevestigt en koppelt per groep: groep A zegt niets over groep B', async () => {
      const doel = await maakDoel(anna, 'ja');
      expect(await bevestig(anna, doel, groepA)).toEqual({ ok: true });
      expect(await gekoppeld(doel)).toEqual([groepA]);
      expect(await bevestigdVoor(anna, doel)).toEqual([groepA]);
      expect(await knop(anna, doel, groepB)).toMatchObject({ details: 'gevoelig_niet_bevestigd' });
      expect(await gekoppeld(doel)).toEqual([groepA]);
    });

    it.each([false, null])('schrijft niets als de bevestiging %s is', async (waarde) => {
      const doel = await maakDoel(anna, 'ja');
      expect(await bevestig(anna, doel, groepA, waarde)).toEqual({ ok: false, reason: 'not_confirmed' });
      expect(await gekoppeld(doel)).toEqual([]);
      expect(await bevestigdVoor(anna, doel)).toEqual([]);
    });

    it('vraagt eerst het antwoord voordat er iets te bevestigen is', async () => {
      const doel = await maakDoel(anna);
      expect(await bevestig(anna, doel, groepA)).toEqual({ ok: false, reason: 'niet_beantwoord' });
    });
  });

  describe('een teamgroep blijft dicht (QS8-973)', () => {
    it('weigert in de RPC', async () => {
      const doel = await maakDoel(anna, 'ja');
      expect(await bevestig(anna, doel, team)).toEqual({ ok: false, reason: 'teamgroep' });
      expect(await gekoppeld(doel)).toEqual([]);
    });

    it('weigert in de trigger, ook als er een bevestiging ligt', async () => {
      const doel = await maakDoel(anna, 'ja');
      expect(() =>
        psql(`begin;
          insert into public.doel_deelbevestiging (goal_id, group_id, user_id, zichtbaarheid) values ('${doel}', '${team}', '${anna.id}', 'beschermd');
          insert into public.goal_group_links (goal_id, group_id) values ('${doel}', '${team}');
          rollback;`),
      ).toThrow(/niet met een teamgroep/);
    });
  });

  describe('een bestaande koppeling', () => {
    it('blijft na een later "ja", is dan per groep te bevestigen, en nee ontkoppelt alleen die groep', async () => {
      const doel = await maakDoel(anna, 'nee');
      expect(await knop(anna, doel, groepA)).toBeNull();
      expect(await knop(anna, doel, groepB)).toBeNull();

      await antwoord(anna, doel, 'ja');
      expect(await gekoppeld(doel)).toEqual([groepA, groepB].sort());
      expect(await bevestigdVoor(anna, doel)).toEqual([]);
      // De knop nog eens op een koppeling die er staat is geen nieuwe koppeling.
      expect(await knop(anna, doel, groepA)).toBeNull();

      expect(await bevestig(anna, doel, groepA)).toEqual({ ok: true });
      await anna.db.from(LINK).delete().eq('goal_id', doel).eq('group_id', groepB);
      expect(await gekoppeld(doel)).toEqual([groepA]);
      expect(await bevestigdVoor(anna, doel)).toEqual([groepA]);
    });

    it('zonder antwoord blijft staan en laat zich opnieuw aanbieden', async () => {
      const doel = await maakDoel(anna, 'nee');
      expect(await knop(anna, doel, groepA)).toBeNull();
      // De stand van vóór 0367: gekoppeld en nooit gevraagd.
      psql(`delete from public.doel_gevoeligheid where goal_id = '${doel}'`);
      expect(await knop(anna, doel, groepA)).toBeNull();
      expect(await gekoppeld(doel)).toEqual([groepA]);
      expect(await knop(anna, doel, groepB)).toMatchObject({ details: 'gevoelig_niet_beantwoord' });
    });
  });

  describe('een groep die open gaat (V5)', () => {
    it('houdt de koppeling, en de bevestiging blijft van de beschermde groep tot de eigenaar opnieuw kiest', async () => {
      const groep = await groepMet(bob, 'deel om', [anna]);
      const doel = await maakDoel(anna, 'ja');
      expect(await bevestig(anna, doel, groep)).toEqual({ ok: true });
      const om = await rpc(bob, 'zet_groepszichtbaarheid', { p_group_id: groep, p_naar: 'open', p_bevestigd: true });
      expect(om.ok).toBe(true);

      const stand = async () => {
        const { data } = await anna.db.from('doel_deelbevestiging' as never).select('zichtbaarheid').eq('goal_id' as never, doel as never);
        return data;
      };
      expect(await gekoppeld(doel)).toEqual([groep]);
      expect(await stand()).toEqual([{ zichtbaarheid: 'beschermd' }]);

      // Het scherm liet nog "beschermd" zien: dat is geen toestemming voor een open groep.
      for (const oud of ['beschermd', null]) {
        expect(await bevestig(anna, doel, groep, true, oud)).toEqual({ ok: false, reason: 'zichtbaarheid_gewijzigd' });
      }
      expect(await stand()).toEqual([{ zichtbaarheid: 'beschermd' }]);
      expect(await bevestig(anna, doel, groep, true, 'open')).toEqual({ ok: true });
      expect(await stand()).toEqual([{ zichtbaarheid: 'open' }]);
    });
  });

  describe('een teamaandeel (V2)', () => {
    const doelenVan = async () => (await anna.db.from('goals').select('id').eq('owner_id', anna.id)).data!.length;
    let teamdoel: string;

    beforeAll(async () => {
      const args = { p_group_id: team, p_titel: 'Samen fit', p_streefdatum: '2099-01-01' };
      teamdoel = (await rpc(baas, 'maak_teamdoel', args))['team_goal_id'] as string;
      expect(teamdoel).toBeTruthy();
    });

    it.each([
      [undefined, 'niet_beantwoord'],
      ['misschien', 'niet_beantwoord'],
      ['ja', 'gevoelig'],
    ])('geeft bij antwoord %s geen aandeel en geen los doel', async (keuze, reason) => {
      const voor = await doelenVan();
      const args = keuze === undefined ? {} : { p_antwoord: keuze };
      expect(await rpc(anna, 'neem_aandeel', { p_team_goal_id: teamdoel, ...args })).toEqual({ ok: false, reason });
      expect(await doelenVan()).toBe(voor);
    });

    it('maakt bij "liever niet" het aandeel en bewaart dat antwoord', async () => {
      const uit = await rpc(anna, 'neem_aandeel', { p_team_goal_id: teamdoel, p_antwoord: 'liever_niet' });
      expect(uit.ok).toBe(true);
      const { data } = await anna.db
        .from('doel_gevoeligheid' as never)
        .select('antwoord')
        .eq('goal_id' as never, uit['goal_id'] as never);
      expect(data).toEqual([{ antwoord: 'liever_niet' }]);
      expect(await gekoppeld(uit['goal_id'] as string)).toEqual([team]);
    });
  });

  describe('de uitnodigingskaart (V8)', () => {
    it('geeft een collega die geen lid is bij elk antwoord dezelfde kaart, zonder titel', async () => {
      const collega = await createTestUser('deelbev-collega');
      const org_ = (await rpc(baas, 'organisatie_uitnodigcode', { p_organization_id: org }))['code'];
      expect((await rpc(collega, 'word_organisatielid', { p_code: org_ })).ok).toBe(true);
      const apart = (await rpc(baas, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Kaart' }))['group_id'] as string;
      registreerGroep(apart);
      groepen.push(apart);
      const { data: g } = await adminDb().from('groups').select('invite_code').eq('id', apart).single();
      for (const lid of [anna, baas]) expect((await rpc(lid, 'join_group_with_code', { code: g!.invite_code })).ok).toBe(true);

      const doel = await maakDoel(anna, 'nee', 'Kaartdoel');
      expect(await knop(anna, doel, apart)).toBeNull();
      const ziet = async (wie: TestUser) => JSON.stringify(await rpc(wie, 'invite_preview', { code: g!.invite_code }));

      const bijNee = await ziet(collega);
      expect(bijNee).toContain('"detailed":true');
      expect(bijNee).not.toContain('Kaartdoel');
      await antwoord(anna, doel, 'ja');
      expect(await gekoppeld(doel)).toEqual([apart]);
      // ⚠️ Gelijk, en niet alleen "zonder titel": elk verschil zegt een buitenstaander dat dit doel gevoelig is.
      expect(await ziet(collega)).toBe(bijNee);
      // QS8-1052 (0436): ook een lid ziet de titel van een gezondheidsdoel pas na een bevestiging voor die groep.
      expect(await ziet(baas)).not.toContain('Kaartdoel');
    });

    it('geeft een buitenstaander en anon bij een gewone groep bij elk antwoord dezelfde kaart', async () => {
      const r = await rpc(baas, 'create_group', { group_name: 'Gewone kaart' });
      const groep = r['group'] as { id: string; invite_code: string };
      registreerGroep(groep.id);
      groepen.push(groep.id);
      expect((await rpc(anna, 'join_group_with_code', { code: groep.invite_code })).ok).toBe(true);
      const doel = await maakDoel(anna, 'nee', 'Buitendoel');
      expect(await knop(anna, doel, groep.id)).toBeNull();

      const kaarten = async () => {
        const { data, error } = await anonDb().rpc('invite_preview', { code: groep.invite_code });
        expect(error).toBeNull();
        return { anon: data, buiten: await rpc(vreemd, 'invite_preview', { code: groep.invite_code }) };
      };
      const bijNee = await kaarten();
      // Batch M: sinds QS8-947 (0371, optie b) krijgt een buitenstaander de kale kaart, en die heeft geen doeltitel om te
      //    lekken. De belofte van V8 hieronder (geen titel, en bij elk antwoord dezelfde kaart) blijft staan.
      expect(bijNee.buiten).toMatchObject({ detailed: false, member_count: 2, members: [] });
      expect(JSON.stringify(bijNee)).not.toContain('Buitendoel');
      expect(JSON.stringify(await rpc(anna, 'invite_preview', { code: groep.invite_code }))).toContain('Buitendoel');
      await antwoord(anna, doel, 'ja');
      expect(await gekoppeld(doel)).toEqual([groep.id]);
      expect(await kaarten()).toEqual(bijNee);
    });
  });

  describe("buddy's zoeken (V3)", () => {
    it.each([
      [undefined, 'niet_beantwoord'],
      ['ja', 'gevoelig'],
    ])('zet een doel met antwoord %s niet in de rij', async (keuze, reason) => {
      const doel = await maakDoel(vreemd, keuze);
      expect(await rpc(vreemd, 'zoek_buddies_aan', { p_goal_id: doel, p_bevestigd: true })).toEqual({ ok: false, reason });
      expect(psql(`select count(*) from public.goal_match_queue where goal_id = '${doel}'`)).toBe('0');
    });

    it('zet een gewoon doel er wel in', async () => {
      const doel = await maakDoel(vreemd, 'liever_niet');
      expect(await rpc(vreemd, 'zoek_buddies_aan', { p_goal_id: doel, p_bevestigd: true })).toEqual({ ok: true });
      psql(`delete from public.goal_match_queue where goal_id = '${doel}'`);
    });
  });

  describe('de bevestiging vervalt met de koppeling', () => {
    it('bij ontkoppelen, en opnieuw delen vraagt opnieuw', async () => {
      const doel = await maakDoel(anna, 'ja');
      await bevestig(anna, doel, groepA);
      await anna.db.from(LINK).delete().eq('goal_id', doel).eq('group_id', groepA);
      expect(await bevestigdVoor(anna, doel)).toEqual([]);
      expect(await knop(anna, doel, groepA)).toMatchObject({ details: 'gevoelig_niet_bevestigd' });
    });

    it('bij de groep verlaten en bij verwijderd worden', async () => {
      const weg = await groepMet(bob, 'deel weg', [anna, vreemd]);
      const vanAnna = await maakDoel(anna, 'ja');
      const vanVreemd = await maakDoel(vreemd, 'ja');
      expect(await bevestig(anna, vanAnna, weg)).toEqual({ ok: true });
      expect(await bevestig(vreemd, vanVreemd, weg)).toEqual({ ok: true });

      expect((await rpc(anna, 'verlaat_groep', { p_group_id: weg, p_bevestigd: true })).ok).toBe(true);
      expect((await rpc(bob, 'verwijder_lid', { p_group_id: weg, p_user_id: vreemd.id, p_bevestigd: true })).ok).toBe(true);
      expect(await bevestigdVoor(anna, vanAnna)).toEqual([]);
      expect(await bevestigdVoor(vreemd, vanVreemd)).toEqual([]);
    });

    it('en een bevestiging zonder koppeling kan niet bestaan', async () => {
      const doel = await maakDoel(anna, 'ja');
      const { error } = await adminDb()
        .from('doel_deelbevestiging' as never)
        .insert({ goal_id: doel, group_id: groepA, user_id: anna.id, zichtbaarheid: 'beschermd' } as never);
      expect(error?.code).toBe('23503');
    });
  });

  describe('wat een ander eruit kan lezen', () => {
    it('geeft een niet-eigenaar op elk soort doel dezelfde fout', async () => {
      const doelen = [await maakDoel(anna), await maakDoel(anna, 'ja'), await maakDoel(anna, 'nee')];
      for (const wie of [bob, vreemd]) {
        const fouten = [];
        for (const doel of doelen) {
          const { error } = await wie.db.from(LINK).insert({ goal_id: doel, group_id: groepA });
          fouten.push({ code: error?.code, message: error?.message, details: error?.details });
          expect(await bevestig(wie, doel, groepA)).toEqual({ ok: false, reason: 'not_found' });
        }
        expect(fouten[0]!.code).toBe('42501');
        expect(new Set(fouten.map((f) => JSON.stringify(f))).size).toBe(1);
      }
    });

    it('zegt een eigenaar die geen lid is niet dat het een teamgroep is', async () => {
      const doel = await maakDoel(vreemd, 'ja');
      const naar = async (groep: string) => {
        const { error } = await vreemd.db.from(LINK).insert({ goal_id: doel, group_id: groep });
        return { code: error?.code, message: error?.message, details: error?.details };
      };
      const team_ = await naar(team);
      expect(team_.code).toBe('42501');
      expect(team_).toEqual(await naar(groepA));
      expect(await bevestig(vreemd, doel, team)).toEqual({ ok: false, reason: 'not_found' });
    });

    it('laat een groepsgenoot of beheerder de bevestiging niet lezen of schrijven', async () => {
      const doel = await maakDoel(anna, 'ja');
      await bevestig(anna, doel, groepA);
      const { data: zietDoel } = await bob.db.from('goals').select('id').eq('id', doel);
      expect(zietDoel).toHaveLength(1);
      expect(await bevestigdVoor(bob, doel)).toEqual([]);

      const tabel = (wie: TestUser) => wie.db.from('doel_deelbevestiging' as never);
      for (const wie of [anna, bob]) {
        const erin = await tabel(wie).insert({ goal_id: doel, group_id: groepB, user_id: wie.id } as never);
        const om = await tabel(wie).update({ group_id: groepB } as never).eq('goal_id' as never, doel as never);
        const eruit = await tabel(wie).delete().eq('goal_id' as never, doel as never);
        expect([erin.error?.code, om.error?.code, eruit.error?.code]).toEqual(['42501', '42501', '42501']);
      }
      expect(await bevestigdVoor(anna, doel)).toEqual([groepA]);
    });
  });

  it('laat een koppeling wachten op een "ja" dat nog loopt', async () => {
    const doel = await maakDoel(anna, 'nee');
    const houder = await zegtJaMaarNogNietVast(doel);
    const fout = await knop(anna, doel, groepA);
    await houder.klaar;
    expect(fout).toMatchObject({ details: 'gevoelig_niet_bevestigd' });
    expect(await gekoppeld(doel)).toEqual([]);
  });

  describe('de matcher', () => {
    let wachters: TestUser[];

    /** Zet doelen in de wachtrij, in volgorde van wachten. */
    const inDeRij = (doelen: readonly string[]) =>
      psql(`insert into public.goal_match_queue (goal_id, user_id, status, created_at, expires_at)
        select g.id, g.owner_id, 'wachtend', now() - interval '1 day' + x.nr * interval '1 minute', now() + interval '13 days'
        from unnest(array[${doelen.map((d) => `'${d}'::uuid`).join(',')}]) with ordinality as x(id, nr)
        join public.goals g on g.id = x.id;`);
    const draai = () => JSON.parse(psql('select public.vorm_buddygroepen(current_date, 20)::text')) as { bakken: number; gevormd: number };
    const naar = async (wie: TestUser, categorie: string, keuze?: string) => {
      const doel = await maakDoel(wie, keuze);
      psql(`update public.goals set category = '${categorie}', target_date = current_date + 40 where id = '${doel}'`);
      return doel;
    };

    beforeAll(async () => {
      wachters = await Promise.all([1, 2, 3, 4].map((n) => createTestUser(`deelbev-rij${n}`)));
    }, TIMEOUT);
    // Alleen eigen rijen tellen: een wachtrij van een ander bestand zou de tellingen verschuiven.
    beforeEach(() => void psql(`delete from public.goal_match_queue`));

    it('slaat een gevoelig en een onbeantwoord doel over en vormt een gewone bak gewoon', async () => {
      const [w1, w2, w3, w4] = wachters as [TestUser, TestUser, TestUser, TestUser];
      const ja = await naar(w1, 'nutrition', 'ja');
      const stil = await naar(w2, 'nutrition');
      const derde = await naar(w3, 'nutrition', 'nee');
      const vol = [await naar(w1, 'fitness', 'nee'), await naar(w2, 'fitness', 'liever_niet'), await naar(w4, 'fitness', 'nee')];
      inDeRij([ja, stil, derde, ...vol]);

      // De bak met één koppelbaar doel telt niet eens als bak.
      expect(draai()).toMatchObject({ bakken: 1, gevormd: 1 });
      for (const doel of [ja, stil, derde]) expect(await gekoppeld(doel)).toEqual([]);
      const groepenVan = await Promise.all(vol.map(gekoppeld));
      expect(groepenVan[0]).toHaveLength(1);
      expect(groepenVan[1]).toEqual(groepenVan[0]);
      groepen.push(groepenVan[0]![0]!);
    });

    it('neemt iemands gewone doel mee als zijn oudste doel gevoelig is', async () => {
      const [w1, w2, w3] = wachters as [TestUser, TestUser, TestUser];
      const ja = await naar(w1, 'study', 'ja');
      const gewoon = [await naar(w1, 'study', 'nee'), await naar(w2, 'study', 'nee'), await naar(w3, 'study', 'nee')];
      inDeRij([ja, ...gewoon]);
      expect(draai()).toMatchObject({ gevormd: 1 });
      expect(await gekoppeld(ja)).toEqual([]);
      groepen.push((await gekoppeld(gewoon[0]!))[0]!);
    });

    it('telt in de stand alleen mee wie de matcher ook koppelt', async () => {
      const [w1, w2, w3] = wachters as [TestUser, TestUser, TestUser];
      const doelen = [await naar(w1, 'mindfulness', 'nee'), await naar(w2, 'mindfulness', 'nee'), await naar(w3, 'mindfulness', 'ja')];
      inDeRij(doelen);
      const nodig = async () => {
        const { data, error } = await w1.db.rpc('buddyzoek_stand', { p_goal_id: doelen[0]! } as never);
        expect(error).toBeNull();
        return (data as unknown as { nog_nodig: number }[])[0]!.nog_nodig;
      };
      expect(await nodig()).toBe(1);
      await antwoord(w3, doelen[2]!, 'nee');
      expect(await nodig()).toBe(0);
    });

    it('verdedigt de eis ook in vorm_een_buddygroep() zelf', async () => {
      const [w1, w2, w3] = wachters as [TestUser, TestUser, TestUser];
      const doelen = [await naar(w1, 'business', 'nee'), await naar(w2, 'business', 'nee'), await naar(w3, 'business', 'ja')];
      inDeRij(doelen);
      const uit = psql(`select coalesce(public.vorm_een_buddygroep(array(select id from public.goal_match_queue))::text, 'geen')`);
      expect(uit).toBe('geen');
    });

    it('draait niet terug als iemand tijdens de ronde "ja" zegt', async () => {
      const [w1, w2, w3] = wachters as [TestUser, TestUser, TestUser];
      const doelen = [await naar(w1, 'skills', 'nee'), await naar(w2, 'skills', 'nee'), await naar(w3, 'skills', 'nee')];
      inDeRij(doelen);
      const houder = await zegtJaMaarNogNietVast(doelen[2]!);
      const uitslag = draai();
      await houder.klaar;
      expect(uitslag).toMatchObject({ bakken: 1, gevormd: 0 });
    });
  });

  it('houdt ANTWOORD_NEE van een gegeven antwoord af', async () => {
    const doel = await maakDoel(anna, 'ja');
    psql(ANTWOORD_NEE);
    expect(psql(`select antwoord from public.doel_gevoeligheid where goal_id = '${doel}'`)).toBe('ja');
  });
});
