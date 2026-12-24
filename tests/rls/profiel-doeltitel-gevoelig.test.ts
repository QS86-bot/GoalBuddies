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
 * De doeltitel van een gezondheidsdoel op het profiel: QS8-1052, migratie 0436 (vervolg op QS8-960).
 *
 * ⚠️ De belofte (besluit Quinten 23-12-2026 (1) en review ronde 3, F2): zolang een **gevoelig** doel van een lid aan een
 *    groep hangt waarvoor het niet bevestigd is, geeft `profiel_doelen_van_lid()` van dat lid geen enkel doel aan wie die
 *    groep met het lid deelt. Een **onbeantwoord** doel telt niet mee, en een afgerond of gestopt doel ook niet. Geen enkel, en niet alleen dat ene: de tabel
 *    `goals` geeft de titel nog, en het verschil zou het gevoelige doel aanwijzen (security-review K2).
 *
 * ⚠️ Ronde 3: dit bestand legde eerst de oude vorm vast (onbeantwoord telde mee, voor elke kijker). Het is omgezet naar
 *    het besluit; de ijking van de nieuwe vorm (R, S) staat in tests/rls/gezondheidsdoel-onbevestigd-dicht.test.ts.
 *
 * IJKING van de oude vorm, met de hand op de lokale stack (QS8-1052). De gemuteerde functie is rechtstreeks afgespeeld en daarna is 0436
 * teruggezet. Gemeten op dit bestand, tests/rls/profiel-van-een-ander.test.ts en tests/rls/aandeel-dicht.test.ts (32):
 *  A. De toets weggehaald (`if exists ... then return`): 8 rood. Het begint bij "zonder ja: een gevoelig doel zonder
 *     bevestiging". De rest is voor een deel een volgfout: een test die faalt, ruimt zijn doel niet op.
 *  B. De regel met `shares_group_with_goal()` weggehaald: precies 1 rood, "ziet het aandeel ook niet op het profiel"
 *     in tests/rls/aandeel-dicht.test.ts (review K1).
 *  C. `security definer` terug naar `security invoker`: 14 rood, ook in de suite van 0308. Een invoker leest
 *     `doel_gevoeligheid` van een ander als leeg, zodat elk lid onbeantwoord lijkt. Dat faalt dus dicht.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;

type Rij = Record<string, unknown>;
const db = (wie: TestUser) => wie.db as SupabaseClient;

async function doelen(kijker: TestUser, van: TestUser): Promise<Rij[]> {
  const { data, error } = await db(kijker).rpc('profiel_doelen_van_lid', { p_user: van.id });
  if (error) throw new Error(error.message);
  return data as Rij[];
}
const titels = async (kijker: TestUser, van: TestUser) =>
  (await doelen(kijker, van)).map((r) => r.titel as string).sort();

const zet = (sql: string) => psql(`set session_replication_role = replica; ${sql}`);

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

/** Een doel van Anna, gekoppeld met het antwoord "nee" (de harness). Met `antwoord` zet Anna het daarna zelf om, via de
 *  tabel en onder haar eigen token: de echte route, met triggers (review T3). */
async function doel(titel: string, groepen: string[], antwoord?: 'ja' | 'liever_niet'): Promise<string> {
  const d = await anna.db.from('goals')
    .insert({ owner_id: anna.id, title: titel, target_date: '2027-12-30' }).select('id').single();
  if (d.error) throw new Error(d.error.message);
  for (const g of groepen) {
    const k = await koppelDoel(anna.db, { goal_id: d.data.id, group_id: g });
    if (k.error) throw new Error(k.error.message);
  }
  if (antwoord) {
    // Een upsert: 0435 wist het "nee" zodra er een mijlpaal bij komt, en dan is er geen rij om bij te werken.
    const u = await db(anna).from('doel_gevoeligheid')
      .upsert({ goal_id: d.data.id, antwoord } as never, { onConflict: 'goal_id' }).select('goal_id');
    if (u.error || (u.data ?? []).length !== 1) throw new Error(`antwoord: ${JSON.stringify(u.error ?? u.data)}`);
  }
  return d.data.id;
}

async function bevestig(doelId: string, groepId: string, zichtbaarheid: string): Promise<void> {
  const { data } = await db(anna).rpc('bevestig_delen', {
    p_goal_id: doelId, p_group_id: groepId, p_zichtbaarheid: zichtbaarheid, p_bevestigd: true,
  });
  expect(data).toEqual({ ok: true });
}

let anna: TestUser; // van wie het profiel is
let bram: TestUser; // zit in G en H
let cor: TestUser; // zit alleen in H
let eva: TestUser; // nergens
let dirk: TestUser; // zit alleen in G
let G: string; // beschermd
let H: string; // open

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'profiel-doeltitel-gevoelig'))(
  'de doeltitel van een gezondheidsdoel op het profiel (QS8-1052)',
  () => {
    beforeAll(async () => {
      [anna, bram, cor, eva, dirk] = await Promise.all(
        ['anna', 'bram', 'cor', 'eva', 'dirk'].map((n) => createTestUser(`pgev-${n}`)),
      ) as [TestUser, TestUser, TestUser, TestUser, TestUser];
      G = await groep('Pgev G', anna, [bram, dirk]);
      H = await groep('Pgev H', anna, [bram, cor], 'open');
      await doel('Hardlopen', [G]);
      const af = await doel('Afgerond', [G, H]);
      psql(`update goals set status = 'completed' where id = '${af}'`);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    it('een doel dat niet gevoelig is, staat er zoals in 0308, met dezelfde kolommen', async () => {
      const rijen = await doelen(bram, anna);
      expect(rijen.map((r) => r.titel).sort()).toEqual(['Afgerond', 'Hardlopen']);
      expect(Object.keys(rijen[0] ?? {}).sort()).toEqual([...PROFIEL_RPC_KOLOMMEN.doelen].sort());
      expect(await titels(cor, anna)).toEqual(['Afgerond']);
      expect(await titels(anna, anna), 'je eigen profiel toont wat de groep ziet').toEqual(['Afgerond', 'Hardlopen']);
    }, TEST_TIMEOUT);

    it('zonder ja: een gevoelig doel zonder bevestiging laat geen enkel doel staan, voor wie die groep deelt', async () => {
      const d = await doel('Minder drinken', [G], 'ja');
      for (const kijker of [bram, dirk, anna]) expect(await titels(kijker, anna)).toEqual([]);
      expect(await titels(cor, anna), 'Cor zit niet in G en ziet niets veranderen (F2)').toEqual(['Afgerond']);

      await bevestig(d, G, 'beschermd');
      expect(await titels(bram, anna), 'na de bevestiging wel').toEqual(['Afgerond', 'Hardlopen', 'Minder drinken']);
      expect(await titels(cor, anna), 'Cor zit niet in G').toEqual(['Afgerond']);
      psql(`delete from goals where id = '${d}'`);
    }, TEST_TIMEOUT);

    it('een onbeantwoord doel laat het profiel staan, met dat doel erbij (besluit Quinten 23-12-2026)', async () => {
      // Omgedraaid in ronde 3: hier stond eerst dat een onbeantwoord doel het hele profiel leeg maakte. Met 0435, dat het
      // "nee" wist bij een nieuwe mijlpaal, werd dan elk profiel leeg (de meting van BATCH-R2), en het verschil tussen een
      // ja-doel en een nee-doel met een mijlpaal verried de vlag (review ronde 3, F1).
      const d = await doel('Nog niet beantwoord', [G]);
      zet(`delete from doel_gevoeligheid where goal_id = '${d}'`);
      expect(await titels(bram, anna)).toEqual(['Afgerond', 'Hardlopen', 'Nog niet beantwoord']);
      psql(`delete from goals where id = '${d}'`);
      expect(await titels(bram, anna)).toEqual(['Afgerond', 'Hardlopen']);
    }, TEST_TIMEOUT);

    it('een afgerond gevoelig doel zonder bevestiging houdt het profiel niet tegen, en blijft zelf weg', async () => {
      // Alleen een lopend doel houdt het profiel tegen (0436). Het afgeronde doel zelf ziet de groep niet: de tabel
      // verbergt het, zoals een ontkoppeld doel.
      const d = await doel('Afgerond en gevoelig', [G], 'ja');
      psql(`update goals set status = 'completed' where id = '${d}'`);
      expect(await titels(bram, anna)).toEqual(['Afgerond', 'Hardlopen']);
      psql(`delete from goals where id = '${d}'`);
    }, TEST_TIMEOUT);

    it('"zeg ik liever niet" telt als nee: alles blijft staan', async () => {
      const d = await doel('Liever niet', [G], 'liever_niet');
      expect(await titels(bram, anna)).toEqual(['Afgerond', 'Hardlopen', 'Liever niet']);
      psql(`delete from goals where id = '${d}'`);
    }, TEST_TIMEOUT);

    it('bevestigd voor de ene groep is niet genoeg: geen profiel wijst aan via welke groep het wacht', async () => {
      const d = await doel('Slapen', [G, H], 'ja');
      await bevestig(d, H, 'open');
      // Wie G deelt, ziet niets. Cor (alleen H) ziet het profiel zoals altijd, met het doel dat in H bevestigd is (F2):
      // de wachtende groep deelt hij niet, en het doel ziet hij via H.
      for (const kijker of [bram, dirk]) expect(await titels(kijker, anna)).toEqual([]);
      expect(await titels(cor, anna)).toEqual(['Afgerond', 'Slapen']);
      await bevestig(d, G, 'beschermd');
      expect(await titels(dirk, anna)).toEqual(['Afgerond', 'Hardlopen', 'Slapen']);
      expect(await titels(cor, anna)).toEqual(['Afgerond', 'Slapen']);
      psql(`delete from goals where id = '${d}'`);
    }, TEST_TIMEOUT);

    it('met een ja: hetzelfde, en een gestopt doel houdt niets meer tegen', async () => {
      await antwoord(anna, G, 'ja');
      const d = await doel('Wacht in G', [G], 'ja');
      for (const kijker of [bram, anna]) expect(await titels(kijker, anna)).toEqual([]);
      expect(await titels(cor, anna), 'Cor zit niet in G').toEqual(['Afgerond']);
      psql(`update goals set status = 'archived' where id = '${d}'`);
      expect(await titels(bram, anna)).toEqual(['Afgerond', 'Hardlopen']);
      psql(`delete from goals where id = '${d}'`);
      await antwoord(anna, G, 'nee');
    }, TEST_TIMEOUT);

    it('een beheerder die de groep open zet, lokt niets uit', async () => {
      const d = await doel('Open gezet', [G], 'ja');
      await bevestig(d, G, 'beschermd');
      zet(`update groups set zichtbaarheid = 'open' where id = '${G}'`);
      expect(await titels(bram, anna)).toEqual(['Afgerond', 'Hardlopen', 'Open gezet']);
      zet(`update groups set zichtbaarheid = 'beschermd' where id = '${G}'`);
      psql(`delete from goals where id = '${d}'`);
    }, TEST_TIMEOUT);

    it('een wachtend doel van een ander lid verbergt niets van jou', async () => {
      const d = await bram.db.from('goals')
        .insert({ owner_id: bram.id, title: 'Van Bram', target_date: '2027-12-30' }).select('id').single();
      if (d.error) throw new Error(d.error.message);
      expect((await koppelDoel(bram.db, { goal_id: d.data.id, group_id: G })).error).toBeNull();
      const u = await db(bram).from('doel_gevoeligheid').update({ antwoord: 'ja' }).eq('goal_id', d.data.id).select('goal_id');
      expect(u.data).toHaveLength(1);
      expect(await titels(bram, anna)).toEqual(['Afgerond', 'Hardlopen']);
      expect(await titels(anna, bram), 'en het profiel van Bram zelf is leeg').toEqual([]);
      psql(`delete from goals where id = '${d.data.id}'`);
    }, TEST_TIMEOUT);

    it('een niet-lid krijgt niets en een uitgelogde een fout', async () => {
      expect(await titels(eva, anna)).toEqual([]);
      const { error } = await (anonDb() as SupabaseClient).rpc('profiel_doelen_van_lid', { p_user: anna.id });
      expect(error).not.toBeNull();
    }, TEST_TIMEOUT);
  },
);
