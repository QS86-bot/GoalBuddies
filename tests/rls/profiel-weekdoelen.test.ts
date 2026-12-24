import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PROFIEL_RPC_KOLOMMEN } from '../../src/modules/buddies/profiel-kolommen';

import {
  anonDb,
  createTestUser,
  koppelDoel,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Titel, vloer en plafond van de lopende week op het profiel — QS8-960, migratie 0373.
 *
 * ⚠️ De belofte: met een ja precies die velden, en zonder ja, buiten de groep of na intrekken niets, ook niet met één
 *    verzoek. En het antwoord naast `weekly_goals` verraadt nooit dat een week misging of is opgegeven.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;

type Rij = Record<string, unknown>;
const db = (wie: TestUser) => wie.db as SupabaseClient;

async function weekdoelen(kijker: TestUser, van: TestUser): Promise<Rij[]> {
  const { data, error } = await db(kijker).rpc('profiel_weekdoelen_van_lid', { p_user: van.id });
  if (error) throw new Error(error.message);
  return data as Rij[];
}
const titels = async (kijker: TestUser, van: TestUser) => (await weekdoelen(kijker, van)).map((r) => r.titel);

async function antwoord(wie: TestUser, groep: string, wat: 'ja' | 'nee'): Promise<void> {
  const { data, error } = await db(wie).rpc('zet_groepstoestemming', {
    p_group_id: groep, p_antwoord: wat, p_tekstversie: 1,
  });
  if (error || (data as { ok?: boolean }).ok !== true) throw new Error(`toestemming: ${JSON.stringify(data ?? error)}`);
}

async function groep(naam: string, eigenaar: TestUser, leden: TestUser[], zichtbaarheid = 'beschermd'): Promise<string> {
  const r = await db(eigenaar).rpc('create_group', { group_name: naam, zichtbaarheid });
  const g = (r.data as { group?: { id: string; invite_code: string } }).group;
  if (!g) throw new Error(`groep ${naam}: ${JSON.stringify(r.data ?? r.error)}`);
  registreerGroep(g.id);
  for (const lid of leden) {
    const mee = await db(lid).rpc('join_group_with_code', { code: g.invite_code });
    expect((mee.data as { ok?: boolean }).ok, JSON.stringify(mee.data)).toBe(true);
  }
  return g.id;
}

async function doel(titel: string, groepen: string[]): Promise<string> {
  const d = await anna.db.from('goals')
    .insert({ owner_id: anna.id, title: titel, target_date: '2027-12-30' }).select('id').single();
  if (d.error) throw new Error(d.error.message);
  for (const g of groepen) {
    const k = await koppelDoel(anna.db, { goal_id: d.data.id, group_id: g });
    if (k.error) throw new Error(k.error.message);
  }
  return d.data.id;
}

/** Een weekrij met een start `dagen` geleden op de klok van Anna; als beheerder, want een client kiest zijn start niet. */
function week(doelId: string, titel: string, dagen = 0, extra: { status?: string; dagenbereik?: [number, number] } = {}): void {
  const [vloer, plafond] = extra.dagenbereik ?? ['null', 'null'];
  psql(
    `set session_replication_role = replica; ` +
      `insert into weekly_goals (goal_id, title, floor_text, ceiling_text, floor_days, ceiling_days, cycle_start_date, status) ` +
      `values ('${doelId}', '${titel}', 'vloer ${titel}', 'plafond ${titel}', ${vloer}, ${plafond}, ` +
      `public.eigenaarsdatum('${anna.id}') - ${dagen}, '${extra.status ?? 'todo'}')`,
  );
}

let anna: TestUser; // van wie het profiel is
let bram: TestUser; // zit in G (ja) en in H (geen ja)
let cor: TestUser; // zit alleen in H
let eva: TestUser; // nergens
let G: string;
let H: string;

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'profiel-weekdoelen'))(
  'de lopende week op het profiel (QS8-960)',
  () => {
    let hardlopen: string;

    beforeAll(async () => {
      [anna, bram, cor, eva] = await Promise.all(
        ['anna', 'bram', 'cor', 'eva'].map((n) => createTestUser(`pweek-${n}`)),
      ) as [TestUser, TestUser, TestUser, TestUser];
      G = await groep('Pweek G', anna, [bram]);
      H = await groep('Pweek H', anna, [bram, cor], 'open');
      await antwoord(anna, G, 'ja');
      hardlopen = await doel('Hardlopen', [G]);
      week(hardlopen, 'deze week', 3);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    it('met een ja ziet een groepsgenoot titel, vloer en plafond, en precies die kolommen', async () => {
      const rijen = await weekdoelen(bram, anna);
      expect(rijen).toEqual([{
        goal_id: hardlopen, titel: 'deze week', vloer: 'vloer deze week', plafond: 'plafond deze week',
        vloer_dagen: null, plafond_dagen: null,
      }]);
      expect(Object.keys(rijen[0] ?? {}).sort()).toEqual([...PROFIEL_RPC_KOLOMMEN.weekdoelen].sort());
      // Je eigen profiel toont hetzelfde als wat de groep ziet.
      expect(await weekdoelen(anna, anna)).toEqual(rijen);
    }, TEST_TIMEOUT);

    it('het doel van een ander in dezelfde groep staat niet op dit profiel', async () => {
      const d = await bram.db.from('goals')
        .insert({ owner_id: bram.id, title: 'Van Bram', target_date: '2027-12-30' }).select('id').single();
      if (d.error) throw new Error(d.error.message);
      expect((await koppelDoel(bram.db, { goal_id: d.data.id, group_id: G })).error).toBeNull();
      week(d.data.id, 'week van Bram');
      expect(await titels(bram, anna)).toEqual(['deze week']);
      expect(await titels(anna, bram)).toEqual([]); // Bram zei geen ja
      psql(`delete from goals where id = '${d.data.id}'`);
    }, TEST_TIMEOUT);

    it('een ritme-week geeft vloer en plafond in dagen', async () => {
      const ritme = await doel('Ritme', [G]);
      week(ritme, 'ritme', 0, { dagenbereik: [2, 5] });
      const rij = (await weekdoelen(bram, anna)).find((r) => r.goal_id === ritme);
      expect([rij?.vloer_dagen, rij?.plafond_dagen]).toEqual([2, 5]);
      psql(`delete from goals where id = '${ritme}'`);
    }, TEST_TIMEOUT);

    it('een ja in de ene groep opent niets via de andere, ook niet in een open groep', async () => {
      const alleenH = await doel('Alleen in H', [H]);
      week(alleenH, 'geen ja in H');
      expect(await titels(cor, anna)).toEqual([]);
      expect(await titels(bram, anna)).toEqual(['deze week']);
      expect(await titels(anna, anna)).toEqual(['deze week']);
      psql(`delete from goals where id = '${alleenH}'`);
    }, TEST_TIMEOUT);

    it('een doel zonder koppeling, een niet-lid en een uitgelogde krijgen niets', async () => {
      const los = await doel('Zonder groep', []);
      week(los, 'niet gekoppeld');
      expect(await titels(bram, anna)).toEqual(['deze week']);
      expect(await titels(eva, anna)).toEqual([]);
      const { error } = await (anonDb() as SupabaseClient).rpc('profiel_weekdoelen_van_lid', { p_user: anna.id });
      expect(error).not.toBeNull();
      psql(`delete from goals where id = '${los}'`);
    }, TEST_TIMEOUT);

    it('alleen de lopende week: niet de vorige, niet de volgende, en na een verzette startdag alleen de laatste', async () => {
      const d = await doel('Weken', [G]);
      week(d, 'vorige gehaald', 7, { status: 'approved' }); // gehaald, want een gemiste week valt al door het statusfilter weg
      expect(await titels(bram, anna)).toEqual(['deze week']);
      week(d, 'volgende', -1);
      expect(await titels(bram, anna)).toEqual(['deze week']);
      week(d, 'oude startdag', 5, { status: 'approved' });
      week(d, 'nieuwe startdag', 1);
      expect((await titels(bram, anna)).sort()).toEqual(['deze week', 'nieuwe startdag']);
      psql(`delete from goals where id = '${d}'`);
    }, TEST_TIMEOUT);

    it('toont nooit een week die `weekly_goals` voor een groepsgenoot verbergt, op todo bij een ja na, en draagt zelf geen stand', async () => {
      const zetStand = (stand: string) => psql(
        `set session_replication_role = replica; update weekly_goals set status = '${stand}' where goal_id = '${hardlopen}'`,
      );
      const voor = JSON.stringify(await weekdoelen(bram, anna));
      for (const stand of ['todo', 'pending', 'approved', 'missed', 'carried', 'excused', 'cancelled']) {
        zetStand(stand);
        const tabel = await bram.db.from('weekly_goals').select('title').eq('goal_id', hardlopen);
        expect(tabel.error).toBeNull();
        const rpc = await weekdoelen(bram, anna);
        if (stand === 'todo') {
          // ⚠️ De ene benoemde uitzondering (besluit Quinten 23-12-2026, optie (c) op QS8-960, rij 94 in 002): sinds 0420
          //    verbergt `weekly_goals_select` een week op `todo` in een beschermde groep, ook bij een ja, en het profiel
          //    toont haar bij een ja toch, per doel. Zonder ja toont het profiel niets.
          expect((tabel.data ?? []).map((r) => r.title), 'de policy verbergt todo in een beschermde groep').toEqual([]);
          expect(rpc.map((r) => r.titel), 'bij een ja toont het profiel de lopende week op todo').toEqual(['deze week']);
          await antwoord(anna, G, 'nee');
          expect(await weekdoelen(bram, anna), 'zonder ja geen todo op het profiel').toEqual([]);
          await antwoord(anna, G, 'ja');
        } else {
          expect(rpc.map((r) => r.titel), stand).toEqual((tabel.data ?? []).map((r) => r.title));
        }
        if (rpc.length > 0) expect(JSON.stringify(rpc), stand).toBe(voor);
        // Je eigen profiel is wat de groep ziet, dus ook hier.
        expect(await weekdoelen(anna, anna), stand).toEqual(rpc);
      }
      zetStand('todo');
      expect(JSON.stringify(await weekdoelen(bram, anna))).toBe(voor);
    }, TEST_TIMEOUT);

    it('valt na een afgesloten week niet terug op een oudere', async () => {
      const d = await doel('Terugval', [G]);
      week(d, 'oude startdag', 5, { status: 'approved' });
      week(d, 'afgesloten', 1, { status: 'cancelled' });
      expect(await titels(bram, anna)).toEqual(['deze week']);
      psql(`delete from goals where id = '${d}'`);
    }, TEST_TIMEOUT);

    it('één gezondheidsdoel zonder bevestiging verbergt alle weken, een onbeantwoord doel niet (0436)', async () => {
      const d = await doel('Gevoelig', [G, H]);
      week(d, 'gevoelig');
      const zet = (sql: string) => psql(`set session_replication_role = replica; ${sql}`);
      const alles = ['deze week', 'gevoelig'];
      const ziet = async () => {
        const bijBram = (await titels(bram, anna)).sort();
        expect((await titels(anna, anna)).sort(), 'je eigen profiel toont wat de groep ziet').toEqual(bijBram);
        return bijBram;
      };
      const bevestig = async (groepId: string, zichtbaarheid: string) => {
        const { data } = await db(anna).rpc('bevestig_delen', {
          p_goal_id: d, p_group_id: groepId, p_zichtbaarheid: zichtbaarheid, p_bevestigd: true,
        });
        expect(data).toEqual({ ok: true });
      };
      expect(await ziet(), 'antwoord nee').toEqual(alles);

      zet(`delete from doel_gevoeligheid where goal_id = '${d}'`);
      // QS8-1052, besluit Quinten 23-12-2026 (1): een onbeantwoord doel telt niet mee (0436). Tot dan verborg het alles.
      expect(await ziet(), 'nog geen antwoord').toEqual(alles);

      zet(`insert into doel_gevoeligheid (goal_id, user_id, antwoord) values ('${d}', '${anna.id}', 'ja')`);
      expect(await ziet(), 'een later ja').toEqual([]);

      await bevestig(H, 'open');
      expect(await ziet(), 'alleen bevestigd voor een groep zonder ja').toEqual([]);

      await bevestig(G, 'beschermd');
      expect(await ziet(), 'bevestigd').toEqual(alles);

      zet(`update groups set zichtbaarheid = 'open' where id = '${G}'`);
      expect(await ziet(), 'een beheerder die de groep open zet, lokt niets uit').toEqual(alles);
      zet(`update groups set zichtbaarheid = 'beschermd' where id = '${G}'`);

      zet(`delete from doel_deelbevestiging where goal_id = '${d}'; update goals set status = 'archived' where id = '${d}'`);
      expect(await ziet(), 'een gestopt doel houdt niets tegen').toEqual(['deze week']);
      psql(`delete from goals where id = '${d}'`);
    }, TEST_TIMEOUT);

    it('wacht er één doel, dan staat er voor wie die groep deelt in geen enkele groep nog een week (0436, besluit V7-A)', async () => {
      const K = await groep('Pweek K', anna, [bram, cor]);
      await antwoord(anna, K, 'ja');
      const inBeide = await doel('In beide', [G, K]);
      const alleenK = await doel('Alleen in K', [K]);
      const enige = await doel('Alleen in G', [G]);
      week(inBeide, 'in beide');
      week(alleenK, 'alleen K');
      week(enige, 'gevoelig');
      expect((await titels(bram, anna)).sort()).toEqual(['alleen K', 'deze week', 'gevoelig', 'in beide']);
      expect((await titels(cor, anna)).sort(), 'Cor zit alleen in K en H').toEqual(['alleen K', 'in beide']);

      // Bleef "alleen K" staan terwijl "in beide" verdween, dan was uit te rekenen dat er in G iets wacht, en wat.
      psql(`set session_replication_role = replica; update doel_gevoeligheid set antwoord = 'ja' where goal_id = '${enige}'`);
      for (const kijker of [bram, anna]) expect(await titels(kijker, anna), 'wie G deelt: niets').toEqual([]);
      // Besluit Quinten 23-12-2026 (V7, antwoord A): Cor zit niet in G en ziet dus niets veranderen.
      expect((await titels(cor, anna)).sort(), 'Cor deelt G niet').toEqual(['alleen K', 'in beide']);

      psql(`delete from goals where id in ('${inBeide}', '${alleenK}', '${enige}')`);
    }, TEST_TIMEOUT);

    it('archiveren en vindbaar maken wissen het ja, maar halen de stop er niet af; het lid zelf wel', async () => {
      // ⚠️ Met de echte RPC's: een kale update zonder triggers laat het ja staan en bewijst hier niets.
      const knoppen: [string, (id: string) => Promise<unknown>][] = [
        ['Pweek archief', async (id) => (await db(anna).rpc('archiveer_groep', { p_group_id: id, p_bevestigd: true })).data],
        ['Pweek vindbaar', async (id) => {
          psql(`set session_replication_role = replica; update groups set categorie = 'fitness' where id = '${id}'`);
          return (await db(anna).rpc('zet_groepsontdekbaarheid', { p_group_id: id, p_naar: true, p_bevestigd: true })).data;
        }],
      ];
      for (const [naam, knop] of knoppen) {
        const L = await groep(naam, anna, [bram]);
        await antwoord(anna, L, 'ja');
        const d = await doel(naam, [L]);
        expect(await titels(bram, anna), naam).toEqual(['deze week']);
        psql(`set session_replication_role = replica; update doel_gevoeligheid set antwoord = 'ja' where goal_id = '${d}'`);
        expect(await titels(bram, anna), `${naam}: wacht`).toEqual([]);

        expect(await knop(L), naam).toMatchObject({ ok: true });
        expect(psql(`select count(*) from groep_toestemming where group_id = '${L}'`).trim(), 'het ja is gewist').toBe('0');
        expect(await titels(bram, anna), `${naam}: na de knop van een beheerder`).toEqual([]);

        await antwoord(anna, L, 'nee');
        expect(await titels(bram, anna), `${naam}: zelf nee`).toEqual(['deze week']);
        psql(`delete from goals where id = '${d}'`);
      }
    }, TEST_TIMEOUT);

    it('een wachtend doel in een groep zonder ja houdt niets tegen', async () => {
      const d = await doel('Alleen in H', [H]);
      psql(`set session_replication_role = replica; update doel_gevoeligheid set antwoord = 'ja' where goal_id = '${d}'`);
      expect(await titels(bram, anna)).toEqual(['deze week']);
      psql(`delete from goals where id = '${d}'`);
    }, TEST_TIMEOUT);

    it('een onbevestigd doel van een ander lid verbergt niets van jou', async () => {
      const d = await bram.db.from('goals')
        .insert({ owner_id: bram.id, title: 'Van Bram', target_date: '2027-12-30' }).select('id').single();
      if (d.error) throw new Error(d.error.message);
      expect((await koppelDoel(bram.db, { goal_id: d.data.id, group_id: G })).error).toBeNull();
      psql(`set session_replication_role = replica; update doel_gevoeligheid set antwoord = 'ja' where goal_id = '${d.data.id}'`);
      expect(await titels(bram, anna)).toEqual(['deze week']);
      psql(`delete from goals where id = '${d.data.id}'`);
    }, TEST_TIMEOUT);

    it('een aandeel in een teamdoel blijft weg, ook als het aan een gewone groep zou hangen', async () => {
      const aandeel = await doel('Aandeel', [G]);
      week(aandeel, 'aandeel');
      expect(await titels(bram, anna)).toContain('aandeel');
      psql(
        `set session_replication_role = replica; ` +
          `insert into team_goal_shares (goal_id, team_goal_id, user_id) values ('${aandeel}', gen_random_uuid(), '${anna.id}')`,
      );
      expect(await titels(bram, anna)).not.toContain('aandeel');
      psql(`set session_replication_role = replica; delete from team_goal_shares where goal_id = '${aandeel}'; delete from weekly_goals where goal_id = '${aandeel}'`);
      psql(`delete from goals where id = '${aandeel}'`);
    }, TEST_TIMEOUT);

    it('een afgerond of gestopt doel heeft geen lopende week meer', async () => {
      for (const stand of ['completed', 'archived']) {
        psql(`set session_replication_role = replica; update goals set status = '${stand}' where id = '${hardlopen}'`);
        expect(await titels(bram, anna), stand).toEqual([]);
      }
      psql(`set session_replication_role = replica; update goals set status = 'active' where id = '${hardlopen}'`);
      expect(await titels(bram, anna)).toEqual(['deze week']);
    }, TEST_TIMEOUT);

    it('na een blokkade, na ontkoppelen en na intrekken ziet de ander niets meer', async () => {
      psql(`insert into user_blocks (blocker_id, blocked_id) values ('${anna.id}', '${bram.id}')`);
      expect(await titels(bram, anna)).toEqual([]);
      psql(`delete from user_blocks where blocker_id = '${anna.id}'`);
      expect(await titels(bram, anna)).toEqual(['deze week']);

      const weg = await anna.db.from('goal_group_links').delete().eq('goal_id', hardlopen).eq('group_id', G);
      expect(weg.error).toBeNull();
      expect(await titels(bram, anna)).toEqual([]);
      expect((await koppelDoel(anna.db, { goal_id: hardlopen, group_id: G })).error).toBeNull();
      expect(await titels(bram, anna)).toEqual(['deze week']);

      await antwoord(anna, G, 'nee');
      expect(await titels(bram, anna)).toEqual([]);
      expect(await titels(anna, anna)).toEqual([]);
    }, TEST_TIMEOUT);
  },
);
