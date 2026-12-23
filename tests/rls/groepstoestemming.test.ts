import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { laatOrganisatieAanmaken } from './organisatie-toelating';
import {
  adminDb,
  anonDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql, psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Toestemming per lid: mag de groep meer van je zien — QS8-925, migratie 0368.
 *
 * ⚠️ **De belofte is die van de database.** Zonder ja ziet geen groepsgenoot iets nieuws, ook niet met één verzoek; met ja
 *    wel; na intrekken niet meer; nooit in een teamgroep, bij onbekenden of over een blokkade heen. De helpers hebben geen
 *    client-grant, dus de test leest ze als databasebeheerder met de claims van de kijker: precies wat een latere
 *    `security definer`-RPC doet.
 *
 * IJKING (met de hand op de lokale stack, 22-12-2026, één mutatie per grendel): zie de PR-tekst van QS8-925.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;

type Uitkomst = { ok?: boolean; reason?: string; antwoord?: string };
const rpc = async (wie: TestUser | null, naam: string, args: Record<string, unknown> = {}) => {
  const db = (wie === null ? anonDb() : wie.db) as SupabaseClient;
  return db.rpc(naam, args);
};
const tabel = (wie: TestUser, naam: 'groep_toestemming' | 'groep_toestemming_events') =>
  (wie.db as SupabaseClient).from(naam);

async function zet(wie: TestUser, groep: string, antwoord: string, herkomst?: string, versie = 1): Promise<Uitkomst> {
  const { data, error } = await rpc(wie, 'zet_groepstoestemming', {
    p_group_id: groep,
    p_antwoord: antwoord,
    p_tekstversie: versie,
    ...(herkomst ? { p_herkomst: herkomst } : {}),
  });
  if (error) throw new Error(`zet_groepstoestemming: ${error.message}`);
  return data as Uitkomst;
}

/** Wat een definer-RPC namens `kijker` te zien krijgt: de id's uit `groep_deelleden()`. */
function deelleden(kijker: TestUser, groep: string): string[] {
  const uit = psqlMetInvoer(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', '${kijker.id}')::text, true);
    select 'L:' || user_id from public.groep_deelleden('${groep}');
    rollback;
  `);
  return uit
    .split('\n')
    .filter((r) => r.startsWith('L:'))
    .map((r) => r.slice(2))
    .sort();
}

async function nieuweGroep(wie: TestUser, naam: string, leden: TestUser[], zichtbaarheid = 'beschermd') {
  const r = await rpc(wie, 'create_group', { group_name: naam, zichtbaarheid });
  const d = r.data as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (d.ok !== true || !d.group) throw new Error(`groep ${naam}: ${JSON.stringify(r.data)}`);
  registreerGroep(d.group.id);
  for (const lid of leden) {
    const mee = await rpc(lid, 'join_group_with_code', { code: d.group.invite_code });
    expect((mee.data as Uitkomst).ok, JSON.stringify(mee.data)).toBe(true);
  }
  return d.group;
}

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'groepstoestemming'))(
  'groepstoestemming (QS8-925)',
  () => {
    let anna: TestUser; // maakt de groepen
    let bram: TestUser; // lid
    let cor: TestUser; // lid
    let eva: TestUser; // nergens lid
    let g: string;
    let code: string;

    beforeAll(async () => {
      [anna, bram, cor, eva] = await Promise.all([
        createTestUser('toest-anna'),
        createTestUser('toest-bram'),
        createTestUser('toest-cor'),
        createTestUser('toest-eva'),
      ]);
      const groep = await nieuweGroep(anna, 'Toestemming', [bram, cor]);
      g = groep.id;
      code = groep.invite_code;
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    it('een nieuwe groep zonder organisatie draagt de standaard, maar niemand heeft daarmee ja gezegd', async () => {
      expect(psql(`select ruim_standaard from groups where id = '${g}'`)).toBe('t');
      expect(deelleden(anna, g)).toEqual([]);
      const kaart = await rpc(eva, 'invite_preview', { code });
      expect((kaart.data as { ruim_standaard?: boolean }).ruim_standaard).toBe(true);
    }, TEST_TIMEOUT);

    it('alleen wie ja zei staat erin, en alleen voor een actief lid', async () => {
      expect(await zet(bram, g, 'ja')).toEqual({ ok: true, antwoord: 'ja' });
      expect(await zet(cor, g, 'nee')).toEqual({ ok: true, antwoord: 'nee' });
      expect(deelleden(anna, g)).toEqual([bram.id]);
      expect(deelleden(cor, g)).toEqual([bram.id]); // niet wederkerig: nee zeggen verbergt een ja niet
      expect(deelleden(eva, g)).toEqual([]);
      expect(psql(`select public.lid_deelt_met_groep('${g}', '${bram.id}')`)).toBe('f'); // zonder auth.uid() niets
    }, TEST_TIMEOUT);

    it('een ja in de ene groep geldt niet in de andere', async () => {
      const ander = await nieuweGroep(anna, 'Andere groep', [bram]);
      expect(deelleden(anna, ander.id)).toEqual([]);
    }, TEST_TIMEOUT);

    it('niemand leest andermans antwoord of spoor, en niemand schrijft rechtstreeks', async () => {
      for (const wie of [anna, cor, eva]) {
        for (const t of ['groep_toestemming', 'groep_toestemming_events'] as const) {
          const { data, error } = await tabel(wie, t).select('*').eq('user_id', bram.id);
          expect(error).toBeNull();
          expect(data).toEqual([]);
        }
      }
      const eigen = await tabel(bram, 'groep_toestemming').select('antwoord').eq('group_id', g);
      expect(eigen.data).toEqual([{ antwoord: 'ja' }]);

      const invoegen = await tabel(anna, 'groep_toestemming')
        .insert({ user_id: anna.id, group_id: g, antwoord: 'ja', tekstversie: 1 });
      expect(invoegen.error?.code).toBe('42501');
      const wijzig = await tabel(cor, 'groep_toestemming').update({ antwoord: 'ja' }).eq('user_id', cor.id);
      expect(wijzig.error?.code).toBe('42501');
      const wis = await tabel(bram, 'groep_toestemming_events').delete().eq('user_id', bram.id);
      expect(wis.error?.code).toBe('42501');
      const kolom = await (bram.db as SupabaseClient).from('groups').update({ ruim_standaard: false }).eq('id', g);
      expect(kolom.error?.code).toBe('42501');
      expect(deelleden(anna, g)).toEqual([bram.id]);
    }, TEST_TIMEOUT);

    it('de helpers en de tabellen zijn niet aanroepbaar voor een client', async () => {
      for (const wie of [anna, eva, null]) {
        const a = await rpc(wie, 'groep_deelleden', { p_group_id: g });
        const b = await rpc(wie, 'lid_deelt_met_groep', { p_group_id: g, p_user_id: bram.id });
        expect(a.error?.code).toBe('42501');
        expect(b.error?.code).toBe('42501');
      }
      const anoniem = await rpc(null, 'zet_groepstoestemming', { p_group_id: g, p_antwoord: 'ja', p_tekstversie: 1 });
      expect(anoniem.error?.code).toBe('42501');
    }, TEST_TIMEOUT);

    it('intrekken werkt vanaf de volgende lezing en laat een spoor na', async () => {
      expect(await zet(bram, g, 'nee', 'instellingen')).toEqual({ ok: true, antwoord: 'nee' });
      expect(deelleden(anna, g)).toEqual([]);
      const { data } = await tabel(bram, 'groep_toestemming_events')
        .select('soort, herkomst')
        .eq('group_id', g)
        .order('created_at');
      expect(data).toEqual([
        { soort: 'gegeven', herkomst: 'vraag' },
        { soort: 'ingetrokken', herkomst: 'instellingen' },
      ]);
    }, TEST_TIMEOUT);

    it('de standaard schrijft nooit over een eigen nee heen', async () => {
      expect(await zet(cor, g, 'ja', 'standaard')).toEqual({ ok: false, reason: 'unchanged' });
      expect(await zet(bram, g, 'ja', 'standaard')).toEqual({ ok: false, reason: 'unchanged' });
      expect(deelleden(anna, g)).toEqual([]);
      expect(await zet(anna, g, 'ja', 'standaard')).toEqual({ ok: true, antwoord: 'ja' });
    }, TEST_TIMEOUT);

    it('een buitenstaander, een onbekend antwoord en een onbekende tekstversie worden geweigerd', async () => {
      expect(await zet(eva, g, 'ja')).toEqual({ ok: false, reason: 'not_member' });
      expect(await zet(bram, g, 'misschien')).toEqual({ ok: false, reason: 'unknown_answer' });
      expect(await zet(bram, g, 'ja', 'vraag', 2)).toEqual({ ok: false, reason: 'unknown_version' });
      expect(await zet(bram, g, 'ja', 'anders')).toEqual({ ok: false, reason: 'unknown_origin' });
    }, TEST_TIMEOUT);

    it('een blokkade tussen kijker en lid verbergt hem, in beide richtingen', async () => {
      expect(await zet(bram, g, 'ja')).toEqual({ ok: true, antwoord: 'ja' });
      psql(`insert into user_blocks (blocker_id, blocked_id) values ('${bram.id}', '${cor.id}')`);
      expect(deelleden(cor, g)).not.toContain(bram.id);
      psql(`delete from user_blocks where blocker_id = '${bram.id}'`);
      psql(`insert into user_blocks (blocker_id, blocked_id) values ('${cor.id}', '${bram.id}')`);
      expect(deelleden(cor, g)).not.toContain(bram.id);
      psql(`delete from user_blocks where blocker_id = '${cor.id}'`);
      expect(deelleden(cor, g)).toContain(bram.id);
    }, TEST_TIMEOUT);

    it('verlaten laat het ja vervallen; terugkomen vraagt opnieuw', async () => {
      const weg = await rpc(bram, 'verlaat_groep', { p_group_id: g, p_bevestigd: true });
      expect((weg.data as Uitkomst).ok, JSON.stringify(weg.data)).toBe(true);
      expect(psql(`select count(*) from groep_toestemming where user_id = '${bram.id}' and group_id = '${g}'`)).toBe('0');
      expect(deelleden(anna, g)).not.toContain(bram.id);
      psql(`delete from group_members where group_id = '${g}' and user_id = '${bram.id}'`);
      const terug = await rpc(bram, 'join_group_with_code', { code });
      expect((terug.data as Uitkomst).ok, JSON.stringify(terug.data)).toBe(true);
      expect(deelleden(anna, g)).not.toContain(bram.id);
      // Ook een geplante ja-rij op een uitgezet lid telt niet: de helper toetst het lidmaatschap zelf.
      psql(`update group_members set status = 'inactive' where group_id = '${g}' and user_id = '${cor.id}'`);
      psql(`insert into groep_toestemming (user_id, group_id, antwoord, tekstversie)
            values ('${cor.id}', '${g}', 'ja', 1)`);
      expect(deelleden(anna, g)).not.toContain(cor.id);
      psql(`delete from groep_toestemming where user_id = '${cor.id}' and group_id = '${g}'`);
      psql(`update group_members set status = 'active' where group_id = '${g}' and user_id = '${cor.id}'`);
      expect(await zet(cor, g, 'nee')).toEqual({ ok: true, antwoord: 'nee' });
      const spoor = psql(`select string_agg(soort, ',' order by created_at) from groep_toestemming_events
                          where user_id = '${bram.id}' and group_id = '${g}'`);
      expect(spoor).toContain('vervallen');
    }, TEST_TIMEOUT);

    it('een archief geeft niets en weigert een nieuw ja', async () => {
      const groep = await nieuweGroep(anna, 'Archief', [bram]);
      expect((await zet(bram, groep.id, 'ja')).ok).toBe(true);
      expect(deelleden(anna, groep.id)).toEqual([bram.id]);
      psql(`update groups set status = 'archived' where id = '${groep.id}'`);
      expect(deelleden(anna, groep.id)).toEqual([]);
      expect(await zet(anna, groep.id, 'ja')).toEqual({ ok: false, reason: 'not_eligible' });
      // In het archief kon niemand intrekken, dus na heropenen is er geen oud ja meer.
      const terug = await rpc(anna, 'heropen_groep', { p_group_id: groep.id, p_bevestigd: true });
      expect((terug.data as Uitkomst).ok, JSON.stringify(terug.data)).toBe(true);
      expect(deelleden(anna, groep.id)).toEqual([]);
    }, TEST_TIMEOUT);

    it('vindbaar worden laat elk ja vervallen en de standaard komt niet terug', async () => {
      const groep = await nieuweGroep(anna, 'Vindbaar', [bram]);
      expect((await zet(bram, groep.id, 'ja')).ok).toBe(true);
      psql(`update groups set categorie = 'fitness' where id = '${groep.id}'`);
      const aan = await rpc(anna, 'zet_groepsontdekbaarheid', { p_group_id: groep.id, p_naar: true, p_bevestigd: true });
      expect((aan.data as Uitkomst).ok, JSON.stringify(aan.data)).toBe(true);
      expect(deelleden(anna, groep.id)).toEqual([]);
      expect(await zet(bram, groep.id, 'ja')).toEqual({ ok: false, reason: 'not_eligible' });
      psql(`insert into groep_toestemming (user_id, group_id, antwoord, tekstversie)
            values ('${bram.id}', '${groep.id}', 'ja', 1)`);
      expect(deelleden(anna, groep.id)).toEqual([]);
      psql(`delete from groep_toestemming where group_id = '${groep.id}'`);
      await rpc(anna, 'zet_groepsontdekbaarheid', { p_group_id: groep.id, p_naar: false, p_bevestigd: true });
      expect(psql(`select ruim_standaard from groups where id = '${groep.id}'`)).toBe('f');
      // Weer onvindbaar, maar de onbekenden kunnen er nog in zitten of alsnog goedgekeurd worden.
      expect(await zet(bram, groep.id, 'ja')).toEqual({ ok: false, reason: 'not_eligible' });
      const stand = await rpc(bram, 'mijn_groepstoestemmingen', { p_group_id: groep.id });
      expect((stand.data as { kan_vragen: boolean }[])[0]!.kan_vragen).toBe(false);
      psql(`insert into groep_toestemming (user_id, group_id, antwoord, tekstversie)
            values ('${bram.id}', '${groep.id}', 'ja', 1)`);
      expect(deelleden(anna, groep.id)).toEqual([]);
    }, TEST_TIMEOUT);

    it('een automatisch gevormde groep geeft niets, ook niet met een geplante ja-rij', async () => {
      const groep = await nieuweGroep(anna, 'Automatisch', [bram]);
      psql(`update groups set zichtbaarheid = 'beschermd', klassement_aan = false, automatisch = true where id = '${groep.id}'`);
      expect(await zet(bram, groep.id, 'ja')).toEqual({ ok: false, reason: 'not_eligible' });
      psql(`insert into groep_toestemming (user_id, group_id, antwoord, tekstversie) values ('${bram.id}', '${groep.id}', 'ja', 1)`);
      expect(deelleden(anna, groep.id)).toEqual([]);
    }, TEST_TIMEOUT);

    it('een teamgroep heeft geen standaard, weigert ja en geeft niets, ook niet met een geplante ja-rij', async () => {
      await laatOrganisatieAanmaken(anna);
      const org = ((await rpc(anna, 'maak_organisatie', { p_naam: 'Toestemming BV' })).data as { organization_id: string })
        .organization_id;
      const team = ((await rpc(anna, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Team' })).data as {
        group_id: string;
      }).group_id;
      registreerGroep(team);
      const teamcode = psql(`select invite_code from groups where id = '${team}'`);
      const mee = await rpc(anna, 'join_group_with_code', { code: teamcode });
      expect((mee.data as Uitkomst).ok, JSON.stringify(mee.data)).toBe(true);
      expect(psql(`select ruim_standaard from groups where id = '${team}'`)).toBe('f');
      expect(await zet(anna, team, 'ja')).toEqual({ ok: false, reason: 'not_eligible' });
      psql(`insert into groep_toestemming (user_id, group_id, antwoord, tekstversie) values ('${anna.id}', '${team}', 'ja', 1)`);
      expect(deelleden(anna, team)).toEqual([]);
      expect(await zet(anna, team, 'nee')).toEqual({ ok: true, antwoord: 'nee' });
    }, TEST_TIMEOUT);

    it('mijn_groepstoestemmingen geeft alleen je eigen antwoord', async () => {
      const { data } = await rpc(cor, 'mijn_groepstoestemmingen', { p_group_id: g });
      expect(data).toEqual([expect.objectContaining({ group_id: g, antwoord: 'nee', kan_vragen: true })]);
      const vreemd = await rpc(eva, 'mijn_groepstoestemmingen', { p_group_id: g });
      expect(vreemd.data).toEqual([]);
    }, TEST_TIMEOUT);

    it('de rem staat op ja en nooit op intrekken', async () => {
      const groep = await nieuweGroep(anna, 'Rem', [eva]);
      psql(`insert into groep_toestemming_events (user_id, group_id, soort, tekstversie)
            select '${eva.id}', '${groep.id}', 'gegeven', 1 from generate_series(1, 20)`);
      expect(await zet(eva, groep.id, 'ja')).toEqual({ ok: false, reason: 'rate_limited' });
      expect(await zet(eva, groep.id, 'nee')).toEqual({ ok: true, antwoord: 'nee' });
    }, TEST_TIMEOUT);

    it('accountverwijdering slaagt en neemt stand en spoor mee', async () => {
      const weg = await createTestUser('toest-weg');
      const groep = await nieuweGroep(anna, 'Wissen', [weg]);
      expect((await zet(weg, groep.id, 'ja')).ok).toBe(true);
      const r = await rpc(weg, 'verwijder_mijn_account');
      expect(r.error, r.error?.message).toBeNull();
      expect((r.data as Uitkomst).ok, JSON.stringify(r.data)).toBe(true);
      const over = await adminDb().from('profiles').select('id').eq('id', weg.id);
      expect(over.data).toEqual([]);
      expect(psql(`select (select count(*) from groep_toestemming where user_id = '${weg.id}')
                        + (select count(*) from groep_toestemming_events where user_id = '${weg.id}')`)).toBe('0');
    }, TEST_TIMEOUT);
  },
);
