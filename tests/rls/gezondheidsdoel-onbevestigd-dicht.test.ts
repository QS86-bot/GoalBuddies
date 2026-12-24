import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PROFIEL_RPC_KOLOMMEN } from '../../src/modules/buddies/profiel-kolommen';
import { groupPeriod } from '../../src/shared/time';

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
 * Een gezondheidsdoel zonder bevestiging is voor de groep onzichtbaar: QS8-1052, migratie 0436 (vervolg op QS8-960).
 *
 * ⚠️ Besluit Quinten 23-12-2026 (1): het profiel is leeg zolang er een gezondheidsdoel zonder bevestiging is, net als de
 *    weken (0373). Een onbeantwoord doel telt niet mee, ook niet meer voor de weken.
 * ⚠️ De belofte: zolang het delen van een gezondheidsdoel (antwoord "ja") voor een groep niet bevestigd is, leest een lid
 *    van alleen díe groep het doel nergens: niet in `goals`, niet in zijn weken of mijlpalen, niet in `group_overview()`,
 *    niet op de uitnodigingskaart en niet op het profiel. Een rijbeperking, geen kolombeperking (RLS beperkt geen
 *    kolommen); zie de kop van 0436.
 *
 * Een gezondheidsdoel kan alleen zonder bevestiging aan een groep hangen als het lid een gekoppeld doel van "nee" naar
 * "ja" zet (0368 weigert de koppeling zelf). Dat is dus de route die `doel()` hieronder neemt, onder Anna's eigen token.
 *
 * IJKING, met de hand op de lokale stack (23-12-2026). Elke grendel is apart gebroken door de functie zonder de regel van
 * 0436 rechtstreeks af te spelen (de versie uit 0321 of 0417), en daarna is 0436 teruggezet. Gemeten op dit bestand en
 * tests/rls/aandeel-dicht.test.ts (18 tests; E tot en met I op dit bestand, 11 tests):
 *  A. `shares_group_with_goal()` zonder de regel: 2 rood, "nee naar ja zonder bevestiging" en "per groep".
 *  B. `deelt_open_groep_met_doel()` zonder de regel: precies 1 rood, "ook de gemiste week in een open groep".
 *  C. `invite_preview()` zonder de regel: precies 1 rood, "de uitnodigingskaart".
 *  D. `doel_wacht_op_bevestiging()` ook dicht bij onbeantwoord: precies 1 rood, "liever niet en onbeantwoord".
 *  E. `goal_group_links_select` terug op `mag_groep_lezen(group_id)`: 2 rood, "de koppeling" en "een nieuwe titel".
 *  F. `deadline_requests_select` terug op `mag_groep_lezen(group_id)`: 1 rood, "geen blind uitstelverzoek".
 *  G. `vraag_deadline_verschuiving()` uit 0288: 1 rood, "geen blind uitstelverzoek" (de laatste toets).
 *  H. `beslis_deadline_verzoek()` uit 0312: 1 rood, "geen blind uitstelverzoek" (de beslissing).
 *  I. `plaats_systeembericht_in_doelgroepen()` uit 0321: 1 rood, "geen systeembericht".
 *  J. `profiel_doelen_van_lid()` uit 0308 (zonder de lege-profieltoets): 1 rood, "nee naar ja ... en het profiel".
 *  K. `profiel_weekdoelen_van_lid()` uit 0373 (onbeantwoord telt weer mee): rood vanaf "een onbeantwoord doel niet"
 *     in tests/rls/profiel-weekdoelen.test.ts; de zeven daarna zijn een volgfout (het doel wordt niet opgeruimd).
 *  L. `lid_heeft_onbevestigd_gezondheidsdoel()` zonder de toets op de kijker: rood op "nee naar ja" (een niet-lid peilt
 *     `true`); de tweede rode is een volgfout.
 *  M. `straffen_bij_uitstelverzoek()` uit 0321: rood op "review ronde 2" (H-a), met een afgewezen verzoek.
 *  N. `groep_deze_week()` uit 0375: idem (H-b).
 *  O. `meld_mijlpaal()` uit 0409: idem (M-a).
 *  P. de trigger `doel_gevoeligheid_trekt_verzoek_in` gedropt: rood op "geen blind uitstelverzoek" (M-b).
 *  Q. `lid_heeft_onbevestigd_gezondheidsdoel()` weer aan `authenticated`: rood op "nee naar ja" (H-c).
 *  R. de onbeantwoord-tak terug in `lid_heeft_onbevestigd_gezondheidsdoel()`: rood op "de naad met 0435", op F1 en op
 *     K1 in tests/rls/aandeel-dicht.test.ts.
 *  S. dezelfde functie zonder de join op de kijker (review ronde 3, F2): rood op F2.
 *  W. `profiel_weekdoelen_van_lid()` zonder de join op de kijker (besluit V7-A): rood op F2 (de weken van Cor) en op
 *     "voor wie die groep deelt" in tests/rls/profiel-weekdoelen.test.ts.
 *  T. `mag_open_week_zien()` uit 0420: rood op K1. U. `geef_applaus()` uit 0382: rood op M1/L1 (applaus).
 *  V. `groep_teller()` uit 0141: rood op M1/L1 (teller). `groepsuitdaging()` (zelfde regel) is niet geijkt.
 *  X. `bevestig_week_zelf()` uit 0387: rood op M-1. `seizoensrecap_cijfers()` (L-a, zelfde regel) is niet geijkt.
 * ⚠️ Niet geijkt: `groep_pauzes()` (zelfde regel als N, geen eigen test; rij in docs/ENGINEER-REVIEW.md).
 * ⚠️ Niet geijkt: de regel in `aandeel_wacht_op_teamgenoot()` (het goedkeurvenster van een aandeel in een teamgroep).
 *    Er is geen test die een gevoelig aandeel met een week op `pending` maakt; de regel staat er voor de vorm van de drie.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;

type Rij = Record<string, unknown>;
const db = (wie: TestUser) => wie.db as SupabaseClient;

async function tabel(kijker: TestUser): Promise<string[]> {
  const { data, error } = await db(kijker).from('goals').select('title').eq('owner_id', anna.id);
  if (error) throw new Error(error.message);
  return (data as { title: string }[]).map((r) => r.title).sort();
}

async function profiel(kijker: TestUser): Promise<string[]> {
  const { data, error } = await db(kijker).rpc('profiel_doelen_van_lid', { p_user: anna.id });
  if (error) throw new Error(error.message);
  return (data as Rij[]).map((r) => r.titel as string).sort();
}

async function telRijen(kijker: TestUser, wat: 'weekly_goals' | 'milestones', doelId: string): Promise<number> {
  const { data, error } = await db(kijker).from(wat).select('goal_id').eq('goal_id', doelId);
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

async function overzicht(kijker: TestUser, groepId: string): Promise<string[]> {
  const periode = groupPeriod({ huddleDay: 0, tz: 'Europe/Amsterdam' }, new Date());
  const { data, error } = await db(kijker).rpc('group_overview', {
    p_group_id: groepId,
    p_period_start: periode.startDate,
  });
  if (error) throw new Error(error.message);
  return (data as { user_id: string; goal_title: string | null }[])
    .filter((r) => r.user_id === anna.id && r.goal_title !== null)
    .map((r) => r.goal_title as string)
    .sort();
}

async function kaart(kijker: TestUser, code: string): Promise<string> {
  const { data, error } = await db(kijker).rpc('invite_preview', { code });
  if (error) throw new Error(error.message);
  return JSON.stringify(data);
}

/** Alles wat een kijker van Anna's doelen leest, op één plek: de tabel, het profiel en het overzicht van G. */
async function ziet(kijker: TestUser, titel: string, groepId: string): Promise<boolean[]> {
  return [
    (await tabel(kijker)).includes(titel),
    (await profiel(kijker)).includes(titel),
    (await overzicht(kijker, groepId)).includes(titel),
  ];
}

async function groep(naam: string, eigenaar: TestUser, leden: TestUser[], zichtbaarheid = 'beschermd') {
  const r = await db(eigenaar).rpc('create_group', { group_name: naam, zichtbaarheid });
  const g = (r.data as { group?: { id: string; invite_code: string } }).group;
  if (!g) throw new Error(`groep ${naam}: ${JSON.stringify(r.data ?? r.error)}`);
  registreerGroep(g.id);
  for (const lid of leden) {
    const mee = await db(lid).rpc('join_group_with_code', { code: g.invite_code });
    expect((mee.data as { ok?: boolean }).ok, JSON.stringify(mee.data)).toBe(true);
  }
  return g;
}

/** Een doel van Anna, gekoppeld met het antwoord "nee" (de harness); de mijlpaal laat dat sinds 0435 vervallen. Met `antwoord` zet Anna het daarna zelf om, via de
 *  tabel en onder haar eigen token: de echte route, met triggers. Er komen een week en een mijlpaal bij. De week staat op
 *  `pending`: sinds 0434 ziet een groepsgenoot in een beschermde groep geen `todo`-week, wel een die op goedkeuring wacht. */
async function doel(titel: string, groepen: string[], antwoord?: 'ja' | 'liever_niet' | 'nee'): Promise<string> {
  const d = await anna.db.from('goals')
    .insert({ owner_id: anna.id, title: titel, target_date: '2027-12-30' }).select('id').single();
  if (d.error) throw new Error(d.error.message);
  for (const g of groepen) {
    const k = await koppelDoel(anna.db, { goal_id: d.data.id, group_id: g });
    if (k.error) throw new Error(k.error.message);
  }
  psql(`insert into weekly_goals (goal_id, title, cycle_start_date, status)
        values ('${d.data.id}', 'Week van ${titel}', current_date, 'pending');
        insert into milestones (goal_id, title, order_index) values ('${d.data.id}', 'Mijlpaal van ${titel}', 0);`);
  if (antwoord) {
    // Een upsert: de mijlpaal hierboven laat het "nee" van de harness vervallen (0435, QS8-1049).
    const u = await db(anna).from('doel_gevoeligheid')
      .upsert({ goal_id: d.data.id, antwoord } as never, { onConflict: 'goal_id' }).select('goal_id');
    if (u.error || (u.data ?? []).length !== 1) throw new Error(`antwoord: ${JSON.stringify(u.error ?? u.data)}`);
  }
  return d.data.id;
}

async function antwoord(wie: TestUser, groep: string, wat: 'ja' | 'nee'): Promise<void> {
  const { data, error } = await db(wie).rpc('zet_groepstoestemming', {
    p_group_id: groep, p_antwoord: wat, p_tekstversie: 1,
  });
  if (error || (data as { ok?: boolean }).ok !== true) throw new Error(`toestemming: ${JSON.stringify(data ?? error)}`);
}

async function bevestig(doelId: string, groepId: string, zichtbaarheid: string): Promise<void> {
  const { data } = await db(anna).rpc('bevestig_delen', {
    p_goal_id: doelId, p_group_id: groepId, p_zichtbaarheid: zichtbaarheid, p_bevestigd: true,
  });
  expect(data).toEqual({ ok: true });
}

const weg = (id: string) => psql(`delete from goals where id = '${id}'`);

let anna: TestUser; // van wie de doelen zijn
let bram: TestUser; // zit in G en H
let cor: TestUser; // zit alleen in H
let eva: TestUser; // nergens
let dirk: TestUser; // zit alleen in G
let G: { id: string; invite_code: string }; // beschermd
let H: { id: string; invite_code: string }; // open

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'gezondheidsdoel-onbevestigd-dicht'))(
  'een gezondheidsdoel zonder bevestiging is voor de groep onzichtbaar (QS8-1052)',
  () => {
    beforeAll(async () => {
      [anna, bram, cor, eva, dirk] = await Promise.all(
        ['anna', 'bram', 'cor', 'eva', 'dirk'].map((n) => createTestUser(`gdicht-${n}`)),
      ) as [TestUser, TestUser, TestUser, TestUser, TestUser];
      G = await groep('Gdicht G', anna, [bram, dirk]);
      H = await groep('Gdicht H', anna, [bram, cor], 'open');
      await doel('Hardlopen', [G.id]);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    it('must-allow: een doel dat niet gevoelig is, ziet de groep overal, met de kolommen van 0308', async () => {
      expect(await ziet(dirk, 'Hardlopen', G.id)).toEqual([true, true, true]);
      const { data } = await db(dirk).rpc('profiel_doelen_van_lid', { p_user: anna.id });
      expect(Object.keys((data as Rij[])[0] ?? {}).sort()).toEqual([...PROFIEL_RPC_KOLOMMEN.doelen].sort());
      expect(await kaart(dirk, G.invite_code)).toContain('Hardlopen');
    }, TEST_TIMEOUT);

    it('must-deny: nee naar ja zonder bevestiging sluit de tabel, de weken, de mijlpalen, het overzicht en het profiel', async () => {
      const d = await doel('Minder drinken', [G.id], 'ja');
      // Het overzicht toont één doel per lid, het vroegste: zonder 0436 is dat dit doel, dus "false" is geen toeval.
      psql(`update goals set target_date = '2026-12-31' where id = '${d}'`);
      expect(await ziet(dirk, 'Minder drinken', G.id)).toEqual([false, false, false]);
      expect(await telRijen(dirk, 'weekly_goals', d)).toBe(0);
      expect(await telRijen(dirk, 'milestones', d)).toBe(0);
      expect(await ziet(dirk, 'Hardlopen', G.id), 'de rest staat in de tabel en het overzicht').toEqual([true, false, true]);
      // Besluit Quinten 23-12-2026 (1): het profiel is dan leeg, voor elke kijker en voor Anna zelf, zoals de weken (0373).
      for (const kijker of [dirk, bram, anna]) expect(await profiel(kijker), 'het profiel is leeg').toEqual([]);
      // Review ronde 2 (H-c): de helper zegt ondubbelzinnig wat het lege profiel open laat, dus niemand mag hem aanroepen.
      for (const wie of [dirk, eva, anna]) {
        const { error } = await db(wie).rpc('lid_heeft_onbevestigd_gezondheidsdoel', { p_user: anna.id });
        expect(error?.code, 'niet aanroepbaar').toBe('42501');
      }
      expect(await tabel(anna), 'de eigenaar ziet alles').toContain('Minder drinken');
      expect(await telRijen(anna, 'weekly_goals', d)).toBe(1);

      await bevestig(d, G.id, 'beschermd');
      expect(await ziet(dirk, 'Minder drinken', G.id), 'must-allow na de bevestiging').toEqual([true, true, true]);
      expect(await profiel(dirk), 'en het profiel is weer vol').toEqual(['Hardlopen', 'Minder drinken']);
      expect(await telRijen(dirk, 'weekly_goals', d)).toBe(1);
      expect(await telRijen(dirk, 'milestones', d)).toBe(1);
      weg(d);
    }, TEST_TIMEOUT);

    it('must-deny: de uitnodigingskaart toont een lid de titel van zo\'n doel niet', async () => {
      psql(`update goals set target_date = '2027-01-01' where owner_id = '${anna.id}' and title = 'Hardlopen'`);
      const d = await doel('Stoppen met roken', [G.id], 'ja');
      psql(`update goals set target_date = '2026-12-31' where id = '${d}'`);
      // De kaart neemt het lopende doel met de vroegste streefdatum: zonder 0436 is dat dit doel.
      expect(await kaart(dirk, G.invite_code)).not.toContain('Stoppen met roken');
      await bevestig(d, G.id, 'beschermd');
      expect(await kaart(dirk, G.invite_code), 'must-allow na de bevestiging').toContain('Stoppen met roken');
      weg(d);
    }, TEST_TIMEOUT);

    it('per groep: bevestigd voor H opent H, niet G', async () => {
      const d = await doel('Slapen', [G.id, H.id], 'ja');
      await bevestig(d, H.id, 'open');
      expect(await tabel(cor), 'Cor zit in H').toContain('Slapen');
      expect(await tabel(bram), 'Bram zit ook in H').toContain('Slapen');
      expect(await tabel(dirk), 'Dirk zit alleen in G').not.toContain('Slapen');
      expect(await telRijen(dirk, 'weekly_goals', d)).toBe(0);
      weg(d);
    }, TEST_TIMEOUT);

    it('must-deny: ook de gemiste week in een open groep (de tweede leeshelper)', async () => {
      const d = await doel('Open en gevoelig', [H.id], 'ja');
      psql(`update weekly_goals set status = 'missed' where goal_id = '${d}'`);
      expect(await telRijen(cor, 'weekly_goals', d)).toBe(0);
      await bevestig(d, H.id, 'open');
      expect(await telRijen(cor, 'weekly_goals', d), 'must-allow na de bevestiging').toBe(1);
      weg(d);
    }, TEST_TIMEOUT);

    it('must-allow: "zeg ik liever niet" en onbeantwoord zijn geen gezondheidsdoel, ook niet voor het profiel (besluit 1)', async () => {
      const a = await doel('Liever niet', [G.id], 'liever_niet');
      const b = await doel('Nooit beantwoord', [G.id]);
      psql(`set session_replication_role = replica; delete from doel_gevoeligheid where goal_id = '${b}'`);
      expect(await tabel(dirk)).toEqual(expect.arrayContaining(['Liever niet', 'Nooit beantwoord']));
      expect(await profiel(dirk)).toEqual(expect.arrayContaining(['Liever niet', 'Nooit beantwoord']));
      weg(a);
      weg(b);
    }, TEST_TIMEOUT);

    it('must-deny: de koppeling verdwijnt met het doel, anders wijst ze het aan (review H1)', async () => {
      const d = await doel('Gekoppeld', [G.id], 'ja');
      const koppelingen = async (wie: TestUser) =>
        ((await db(wie).from('goal_group_links').select('goal_id').eq('goal_id', d)).data ?? []).length;
      expect(await koppelingen(dirk)).toBe(0);
      expect(await koppelingen(anna), 'de eigenaar ziet zijn koppeling').toBe(1);
      await bevestig(d, G.id, 'beschermd');
      expect(await koppelingen(dirk), 'must-allow na de bevestiging').toBe(1);
      weg(d);
    }, TEST_TIMEOUT);

    it('must-deny: een nieuwe titel trekt de bevestiging in, en dan gaat alles weer dicht (review M2)', async () => {
      const d = await doel('Voor de hernoeming', [G.id], 'ja');
      await bevestig(d, G.id, 'beschermd');
      expect(await tabel(dirk)).toContain('Voor de hernoeming');
      const u = await db(anna).from('goals').update({ title: 'Na de hernoeming' }).eq('id', d);
      expect(u.error).toBeNull();
      expect(await tabel(dirk)).not.toContain('Na de hernoeming');
      expect(((await db(dirk).from('goal_group_links').select('goal_id').eq('goal_id', d)).data ?? [])).toEqual([]);
      weg(d);
    }, TEST_TIMEOUT);

    it('must-deny: geen blind uitstelverzoek, en een oud verzoek verdwijnt mee (review M1)', async () => {
      const d = await doel('Uitstel', [G.id]);
      const datum = '2028-06-30';
      const vraag = await db(anna).rpc('vraag_deadline_verschuiving', {
        p_goal_id: d, p_group_id: G.id, p_new_date: datum, p_reason: 'Een maand ziek geweest, dus ik schuif op.',
      });
      expect((vraag.data as { ok: boolean }).ok, JSON.stringify(vraag.data)).toBe(true);
      const id = (vraag.data as { request_id?: string; id?: string }).request_id
        ?? psql(`select id from deadline_requests where goal_id = '${d}'`);
      const u = await db(anna).from('doel_gevoeligheid')
        .upsert({ goal_id: d, antwoord: 'ja' } as never, { onConflict: 'goal_id' }).select('goal_id');
      expect(u.data).toHaveLength(1);

      // Review ronde 2 (M-b): het open verzoek vervalt, anders hield het de straf tegen zonder dat iemand kon afwijzen.
      expect(psql(`select status from deadline_requests where id = '${id}'`)).toBe('withdrawn');
      const zichtbaar = await db(dirk).from('deadline_requests').select('id').eq('goal_id', d);
      expect(zichtbaar.data ?? []).toEqual([]);
      const beslis = await db(dirk).rpc('beslis_deadline_verzoek', { p_request_id: id, p_akkoord: true });
      expect(beslis.data).toEqual({ ok: false, reason: 'not_found' });
      psql(`update deadline_requests set status = 'open' where id = '${id}'`);
      const blind = await db(dirk).rpc('beslis_deadline_verzoek', { p_request_id: id, p_akkoord: true });
      expect(blind.data, 'ook een open verzoek niet blind').toEqual({ ok: false, reason: 'not_found' });
      expect(psql(`select target_date from goals where id = '${d}'`)).toBe('2027-12-30');

      psql(`update deadline_requests set status = 'withdrawn' where goal_id = '${d}'`);
      const opnieuw = await db(anna).rpc('vraag_deadline_verschuiving', {
        p_goal_id: d, p_group_id: G.id, p_new_date: datum, p_reason: 'Een maand ziek geweest, dus ik schuif op.',
      });
      expect(opnieuw.data).toEqual({ ok: false, reason: 'bevestiging_nodig' });
      weg(d);
    }, TEST_TIMEOUT);

    it('must-deny: geen systeembericht in een groep die het doel niet ziet (review M3)', async () => {
      const d = await doel('Bericht', [G.id, H.id], 'ja');
      await bevestig(d, H.id, 'open');
      const tel = (groepId: string) => Number(psql(`select count(*) from chat_messages
        where group_id = '${groepId}' and system_event = 'completion_pending' and subject_id = '${anna.id}'`));
      const voor = [tel(G.id), tel(H.id)];
      // Dezelfde aanroep als `meld_voltooiing()` (0387).
      psql(`select plaats_systeembericht_in_doelgroepen('${d}', 'completion_pending',
        'Een lid heeft een week afgerond en wacht op bevestiging.', '${anna.id}')`);
      expect([tel(G.id) - (voor[0] ?? 0), tel(H.id) - (voor[1] ?? 0)]).toEqual([0, 1]);
      weg(d);
    }, TEST_TIMEOUT);

    it('must-deny: de straf bij een uitstelverzoek, "deze week" en de mijlpaal wijzen het doel niet aan (review ronde 2)', async () => {
      const d = await doel('Verborgen', [G.id]);
      psql(`insert into commitments (goal_id, type, body, confirmed_at, beneficiary_group_id, status)
            values ('${d}', 'penalty', 'Een taart', now(), '${G.id}', 'set')`);
      const v = await db(anna).rpc('vraag_deadline_verschuiving', {
        p_goal_id: d, p_group_id: G.id, p_new_date: '2028-06-30', p_reason: 'Een maand ziek geweest, dus ik schuif op.',
      });
      expect((v.data as { ok: boolean }).ok, JSON.stringify(v.data)).toBe(true);
      // Een afgewezen verzoek: dat trekt blok 7 niet in, dus hier toetst H-a de functie zelf.
      psql(`update deadline_requests set status = 'rejected', decided_by = '${dirk.id}', decided_at = now() where goal_id = '${d}'`);
      const straf = async () =>
        ((await db(dirk).rpc('straffen_bij_uitstelverzoek', { p_goal_ids: [d] })).data as { goal_id: string }[] ?? [])
          .map((r) => r.goal_id);
      const deze = async () =>
        ((await db(dirk).rpc('groep_deze_week', { p_group_id: G.id, p_period_start: groupPeriod({ huddleDay: 0, tz: 'Europe/Amsterdam' }, new Date()).startDate })).data as { user_id: string }[] ?? [])
          .filter((r) => r.user_id === anna.id).length;
      await antwoord(anna, G.id, 'ja');
      psql(`delete from goals where owner_id = '${anna.id}' and title = 'Hardlopen'`);
      // "Deze week" telt alleen wie de hele week al ja zei en een doel had (0375): zet beide een week terug.
      psql(`set session_replication_role = replica;
            update groep_toestemming set beantwoord_op = now() - interval '14 days' where user_id = '${anna.id}' and group_id = '${G.id}';
            update goal_group_links set linked_at = now() - interval '14 days' where goal_id = '${d}'`);
      expect(await straf(), 'must-allow vóór het ja').toEqual([d]);
      const dezeVoor = await deze();

      const u = await db(anna).from('doel_gevoeligheid')
        .upsert({ goal_id: d, antwoord: 'ja' } as never, { onConflict: 'goal_id' }).select('goal_id');
      expect(u.data).toHaveLength(1);
      expect(await straf(), 'H-a').toEqual([]);
      expect(await deze(), 'H-b: zoals na ontkoppelen').toBe(0);

      const tel = () => Number(psql(`select count(*) from chat_messages
        where group_id = '${G.id}' and system_event = 'milestone_done' and subject_id = '${anna.id}'`));
      const voor = tel();
      const m = await db(anna).from('milestones').update({ status: 'done' }).eq('goal_id', d).select('id');
      expect(m.error).toBeNull();
      expect(tel() - voor, 'M-a').toBe(0);
      expect(dezeVoor, 'de toets op "deze week" zag Anna vóór het ja wel').toBe(1);

      weg(d);
      await antwoord(anna, G.id, 'nee');
      await doel('Hardlopen', [G.id]);
    }, TEST_TIMEOUT);

    it('de naad met 0435: een nieuwe mijlpaal wist het "nee", en het profiel blijft gevuld (ronde 3)', async () => {
      const d = await doel('Elke week zwemmen', [G.id], 'nee');
      const voor = await profiel(dirk);
      expect(voor, 'must-allow vooraf').toEqual(expect.arrayContaining(['Hardlopen', 'Elke week zwemmen']));
      const m = await db(anna).from('milestones').insert({ goal_id: d, title: 'Nog een baan', order_index: 9 } as never);
      expect(m.error).toBeNull();
      expect(psql(`select count(*) from doel_gevoeligheid where goal_id = '${d}'`), '0435 wist het nee').toBe('0');
      expect(await profiel(dirk), 'onbeantwoord telt niet mee (besluit 1)').toEqual(voor);
      expect(await profiel(anna), 'ook je eigen profiel').toEqual(expect.arrayContaining(voor));
      expect(await tabel(dirk), 'de tabel blijft open').toContain('Elke week zwemmen');
      expect(await telRijen(dirk, 'weekly_goals', d), 'en de week ook').toBe(1);
      weg(d);
    }, TEST_TIMEOUT);

    it('F1: een mijlpaal op een ja-doel en op een nee-doel geven hetzelfde profiel (ronde 3)', async () => {
      const ja = await doel('Minder suiker', [G.id], 'ja');
      await bevestig(ja, G.id, 'beschermd');
      const nee = await doel('Elke week fietsen', [G.id], 'nee');
      const voor = await profiel(dirk);
      expect(voor, 'must-allow: allebei zichtbaar').toEqual(expect.arrayContaining(['Minder suiker', 'Elke week fietsen']));
      const mijlpaal = async (d: string) => {
        const m = await db(anna).from('milestones').insert({ goal_id: d, title: 'Een stap', order_index: 9 } as never);
        expect(m.error).toBeNull();
        return profiel(dirk);
      };
      const naJa = await mijlpaal(ja);
      const naNee = await mijlpaal(nee);
      expect(naJa, 'mijlpaal op het ja-doel').toEqual(voor);
      expect(naNee, 'mijlpaal op het nee-doel: niet af te lezen welk doel ja is').toEqual(naJa);
      weg(ja);
      weg(nee);
    }, TEST_TIMEOUT);

    it('F2: wie het verborgen doel niet zou zien, ziet het profiel ook niet leeg worden (ronde 3)', async () => {
      await antwoord(anna, H.id, 'ja');
      const lezen = await doel('Lezen', [H.id], 'nee');
      const alleenG = await doel('Minder drinken in G', [G.id], 'nee');
      // De weken op het profiel (0373), met het besluit V7-A: dezelfde inperking als de doelen.
      const weken = async (wie: TestUser) =>
        ((await db(wie).rpc('profiel_weekdoelen_van_lid', { p_user: anna.id })).data as { titel: string }[])
          .map((r) => r.titel).sort();
      const wekenVoor = await weken(cor);
      expect(wekenVoor, 'must-allow: Cor ziet de week van Lezen').toContain('Week van Lezen');
      const corVoor = await profiel(cor);
      expect(corVoor, 'must-allow').toContain('Lezen');
      const u = await db(anna).from('doel_gevoeligheid')
        .upsert({ goal_id: alleenG, antwoord: 'ja' } as never, { onConflict: 'goal_id' }).select('goal_id');
      expect(u.data).toHaveLength(1);
      expect(await tabel(cor), 'de tabel toont Cor Lezen nog').toContain('Lezen');
      expect(await profiel(cor), 'Cor zit alleen in H: het profiel blijft gelijk').toEqual(corVoor);
      expect(await weken(cor), 'en de weken ook (besluit V7-A)').toEqual(wekenVoor);
      // ⚠️ Bram (G en H) ziet de week van Lezen nog: de weken tellen alleen een groep met een ja (0373), en in G zei Anna
      //    geen ja. Dat is de reikwijdte van 0373, niet een gat.
      expect(await weken(bram)).toContain('Week van Lezen');
      expect(await profiel(dirk), 'Dirk zit in G, waar het doel wacht: leeg, zoals de weken').toEqual([]);
      expect(await profiel(anna), 'Anna zelf: leeg').toEqual([]);
      weg(lezen);
      weg(alleenG);
      await antwoord(anna, H.id, 'nee');
    }, TEST_TIMEOUT);

    it('K1: een todo-week in een open groep met een ja is ook dicht (review ronde 3)', async () => {
      await antwoord(anna, H.id, 'ja');
      const d = await doel('Geen wijn doordeweeks', [H.id], 'nee');
      psql(`set session_replication_role = replica;
            insert into weekly_goals (goal_id, title, cycle_start_date, status)
            values ('${d}', 'Open week', public.eigenaarsdatum('${anna.id}'), 'todo')`);
      const weken = async () => {
        const { data, error } = await db(cor).from('weekly_goals').select('title').eq('goal_id', d);
        expect(error).toBeNull();
        return (data as { title: string }[]).map((r) => r.title).sort();
      };
      expect(await weken(), 'must-allow: de todo-week via mag_open_week_zien()').toContain('Open week');
      const u = await db(anna).from('doel_gevoeligheid')
        .upsert({ goal_id: d, antwoord: 'ja' } as never, { onConflict: 'goal_id' }).select('goal_id');
      expect(u.data).toHaveLength(1);
      expect(await weken(), 'K1').toEqual([]);
      await bevestig(d, H.id, 'open');
      expect(await weken(), 'must-allow na de bevestiging').toContain('Open week');
      weg(d);
      await antwoord(anna, H.id, 'nee');
    }, TEST_TIMEOUT);

    it('M1 en L1: applaus en de teller zien een verborgen doel als een ontkoppeld doel (review ronde 3)', async () => {
      const d = await doel('Elke dag wandelen', [G.id], 'nee');
      const c = psql(`set session_replication_role = replica;
        update weekly_goals set status = 'approved' where goal_id = '${d}';
        with w as (select id, cycle_start_date from weekly_goals where goal_id = '${d}' limit 1),
        c as (insert into completions (weekly_goal_id, user_id, achieved_level, cycle_start_date)
              select id, '${anna.id}', 'ceiling', cycle_start_date from w returning id),
        a as (insert into completion_approvals (completion_id, approver_id, subject_id, group_id, status)
              select id, '${bram.id}', '${anna.id}', '${G.id}', 'approved' from c returning completion_id)
        select completion_id from a`).split('\n').pop()!.trim();
      const teller = async () =>
        ((await db(dirk).rpc('groep_teller', { p_group_id: G.id })).data as { weken: number }).weken;
      const applaus = async () => (await db(dirk).rpc('geef_applaus', {
        p_completion_id: c, p_group_id: G.id, p_soort: 'applaus',
      })).data as { ok: boolean; reason?: string };
      const tellerVoor = await teller();
      const u = await db(anna).from('doel_gevoeligheid')
        .upsert({ goal_id: d, antwoord: 'ja' } as never, { onConflict: 'goal_id' }).select('goal_id');
      expect(u.data).toHaveLength(1);
      expect(await applaus(), 'M1: zoals na ontkoppelen').toEqual({ ok: false, reason: 'not_found' });
      expect(await teller(), 'L1: de teller daalt zoals na ontkoppelen').toBe(tellerVoor - 1);
      await bevestig(d, G.id, 'beschermd');
      expect(await teller(), 'must-allow na de bevestiging').toBe(tellerVoor);
      expect((await applaus()).ok, 'must-allow: applaus na de bevestiging').toBe(true);
      weg(d);
    }, TEST_TIMEOUT);

    it('M-1: een zelf bevestigde week van een verborgen doel telt niet voor het klassement van die groep (review ronde 3)', async () => {
      // De groep met goedkeuren uit roept `bevestig_week_zelf()` aan via `mark_weekly_goal_pending`. Hier rechtstreeks,
      // want de belofte is de `group_id` van de boeking: daar telt `klassement_boekingen()` op.
      const boekGroep = (d: string) => {
        const uit = psql(`set session_replication_role = replica;
          update weekly_goals set status = 'todo' where goal_id = '${d}';
          with w as (select id, cycle_start_date from weekly_goals where goal_id = '${d}' limit 1),
          c as (insert into completions (weekly_goal_id, user_id, achieved_level, cycle_start_date)
                select id, '${anna.id}', 'ceiling', cycle_start_date from w returning id)
          select public.bevestig_week_zelf(id) from c;
          select coalesce(group_id::text, 'geen') from points_ledger
           where goal_id = '${d}' and reason = 'completion_approved_ceiling'`);
        return uit.split('\n').pop()!.trim();
      };
      const zichtbaar = await doel('Gitaar oefenen', [G.id], 'nee');
      expect(boekGroep(zichtbaar), 'must-allow: een zichtbaar doel boekt op de groep').toBe(G.id);
      const verborgen = await doel('Minder roken', [G.id], 'nee');
      const u = await db(anna).from('doel_gevoeligheid')
        .upsert({ goal_id: verborgen, antwoord: 'ja' } as never, { onConflict: 'goal_id' }).select('goal_id');
      expect(u.data).toHaveLength(1);
      expect(boekGroep(verborgen), 'M-1: zoals een doel dat aan geen groep hangt').toBe('geen');
      weg(zichtbaar);
      weg(verborgen);
    }, TEST_TIMEOUT);

    it('must-deny: een niet-lid ziet niets, een uitgelogde krijgt geen rij', async () => {
      const d = await doel('Buiten', [G.id], 'ja');
      await bevestig(d, G.id, 'beschermd');
      expect(await tabel(eva)).toEqual([]);
      expect(await profiel(eva)).toEqual([]);
      const { data } = await (anonDb() as SupabaseClient).from('goals').select('title').eq('owner_id', anna.id);
      expect(data ?? []).toEqual([]);
      weg(d);
    }, TEST_TIMEOUT);
  },
);
