import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { groupPeriod } from '../../src/shared/time';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

/**
 * Een doel dat eerst privé is en later gedeeld wordt, krijgt de gezondheidsvraag vóórdat de groep het ziet — QS8-1068,
 * K30 (besluit Quinten 24-12-2026).
 *
 * ⚠️⚠️ **De belofte is een eigenschap van de naad, niet van een scherm.** `/doel/nieuw` stelt de vraag sinds K30 niet
 *    meer: een nieuw doel heeft dus geen antwoord. Dat mag alleen omdat de groep het doel pas ziet na een koppeling, en
 *    omdat de database élke koppeling zonder antwoord weigert (trigger `goal_group_links_gevoelig_bewaakt`, 0368). Deze
 *    test volgt precies dat pad: een doel zonder antwoord, met een mijlpaal, gemaakt zoals het formulier het nu maakt; dan
 *    probeert de eigenaar het te delen langs elke deur die een client heeft. Pas na het antwoord (en bij "ja" na de
 *    bevestiging voor díe groep) ziet de groepsgenoot iets.
 *
 * ⚠️ Wat de groepsgenoot ziet, wordt gelezen met zijn eigen sleutel: `goals`, `milestones` en `group_overview()`. Een
 *    test die met `service_role` telt, toetst de tabel en niet wat hij kan uitlezen.
 *
 * ⚠️ **Ijking** (met de hand, 24-12-2026, lokale stack): de tak `if v_gevoelig is null then raise …` uit
 *    `bewaak_gevoelige_koppeling()` gehaald → de eerste twee gevallen worden rood (de knop koppelt, en de groepsgenoot
 *    leest de titel). Teruggezet → groen.
 */

const TIMEOUT = 240_000;

type Uitkomst = { ok: boolean; reason?: string } & Record<string, unknown>;

async function rpc(wie: TestUser, naam: string, args: Record<string, unknown>): Promise<Uitkomst> {
  const { data, error } = await wie.db.rpc(naam as never, args as never);
  expect(error).toBeNull();
  return data as unknown as Uitkomst;
}

/**
 * ⚠️ `group_overview()` toont per lid één doel: dat met de vroegste streefdatum. Elk volgend doel krijgt daarom een
 *    eerdere datum, anders leest de toets het doel van het vorige geval.
 */
let jaar = 2099;

/** Zoals `maakDoel()` het nu doet: een doel en een mijlpaal, en géén rij in `doel_gevoeligheid`. */
async function privéDoel(wie: TestUser, title: string): Promise<string> {
  jaar -= 1;
  const { data, error } = await wie.db
    .from('goals')
    .insert({ owner_id: wie.id, title, category: 'fitness', target_date: `${jaar}-01-01` })
    .select('id')
    .single();
  expect(error).toBeNull();
  const m = await wie.db.from('milestones').insert({ goal_id: data!.id, title: `Stap van ${title}`, order_index: 0 } as never);
  expect(m.error).toBeNull();
  return data!.id;
}

/** Precies de upsert van `koppelDoelAanGroep()`. */
async function knop(wie: TestUser, goal_id: string, group_id: string) {
  const { error } = await wie.db
    .from('goal_group_links')
    .upsert({ goal_id, group_id }, { onConflict: 'goal_id,group_id', ignoreDuplicates: true });
  return error as { details?: string } | null;
}

async function antwoord(wie: TestUser, goal_id: string, keuze: 'ja' | 'nee' | 'liever_niet'): Promise<void> {
  const { error } = await wie.db
    .from('doel_gevoeligheid' as never)
    .upsert({ goal_id, antwoord: keuze } as never, { onConflict: 'goal_id' });
  expect(error).toBeNull();
}

/** Wat de groepsgenoot van dit doel kan uitlezen: de titel, de mijlpalen, en of het in het groepsoverzicht staat. */
async function zietHet(kijker: TestUser, goal: string, group: string, title: string): Promise<[boolean, boolean, boolean]> {
  const doel = await kijker.db.from('goals').select('title').eq('id', goal);
  expect(doel.error).toBeNull();
  const mijlpalen = await kijker.db.from('milestones').select('id').eq('goal_id', goal);
  expect(mijlpalen.error).toBeNull();
  const periode = groupPeriod({ huddleDay: 0, tz: 'Europe/Amsterdam' }, new Date());
  const overzicht = await kijker.db.rpc('group_overview', { p_group_id: group, p_period_start: periode.startDate });
  expect(overzicht.error).toBeNull();
  return [(doel.data ?? []).length > 0, (mijlpalen.data ?? []).length > 0, JSON.stringify(overzicht.data).includes(title)];
}

describe.skipIf(!rlsTestsConfigured)('eerst privé, dan gedeeld: de vraag komt vóór de groep (K30, QS8-1068)', () => {
  let anna: TestUser; // eigenaar
  let bob: TestUser; // groepsgenoot
  let groep: string;

  beforeAll(async () => {
    [anna, bob] = (await Promise.all(['prive-anna', 'prive-bob'].map(createTestUser))) as [TestUser, TestUser];
    const r = await rpc(bob, 'create_group', { group_name: 'eerst prive' });
    const g = r['group'] as { id: string; invite_code: string };
    groep = g.id;
    registreerGroep(groep);
    expect((await rpc(anna, 'join_group_with_code', { code: g.invite_code })).ok).toBe(true);
  }, TIMEOUT);

  afterAll(async () => {
    const admin = adminDb();
    await admin.from('group_members').delete().eq('group_id', groep);
    await admin.from('groups').delete().eq('id', groep);
    await removeTestUsers();
  }, TIMEOUT);

  it('een privé doel zonder antwoord is voor de groep onzichtbaar, en blijft dat na elke poging om het te delen', async () => {
    const doel = await privéDoel(anna, 'Privé zonder antwoord');
    expect(await zietHet(bob, doel, groep, 'Privé zonder antwoord')).toEqual([false, false, false]);

    // De knop: de database weigert, en zegt de eigenaar waarom.
    expect((await knop(anna, doel, groep))?.details).toBe('gevoelig_niet_beantwoord');
    // De bevestiging: ook die eist eerst het antwoord.
    expect((await rpc(anna, 'bevestig_delen', {
      p_goal_id: doel, p_group_id: groep, p_zichtbaarheid: 'beschermd', p_bevestigd: true,
    })).reason).toBe('niet_beantwoord');
    // Ook `service_role` komt er niet langs: de grendel zit op de tabel en niet in de client.
    const admin = await adminDb().from('goal_group_links').insert({ goal_id: doel, group_id: groep });
    expect((admin.error as { details?: string } | null)?.details).toBe('gevoelig_niet_beantwoord');

    expect(await zietHet(bob, doel, groep, 'Privé zonder antwoord')).toEqual([false, false, false]);
  }, TIMEOUT);

  it('na "nee" deelt de knop het, en pas dán ziet de groep het', async () => {
    const doel = await privéDoel(anna, 'Privé dan nee');
    expect((await knop(anna, doel, groep))?.details).toBe('gevoelig_niet_beantwoord');
    expect(await zietHet(bob, doel, groep, 'Privé dan nee')).toEqual([false, false, false]);

    await antwoord(anna, doel, 'nee');
    expect(await knop(anna, doel, groep)).toBeNull();
    expect(await zietHet(bob, doel, groep, 'Privé dan nee')).toEqual([true, true, true]);
  }, TIMEOUT);

  it('na "ja" weigert de knop nog steeds, en ziet de groep het pas na de bevestiging voor deze groep', async () => {
    const doel = await privéDoel(anna, 'Privé dan ja');
    await antwoord(anna, doel, 'ja');

    expect((await knop(anna, doel, groep))?.details).toBe('gevoelig_niet_bevestigd');
    expect(await zietHet(bob, doel, groep, 'Privé dan ja')).toEqual([false, false, false]);

    expect((await rpc(anna, 'bevestig_delen', {
      p_goal_id: doel, p_group_id: groep, p_zichtbaarheid: 'beschermd', p_bevestigd: true,
    })).ok).toBe(true);
    expect(await zietHet(bob, doel, groep, 'Privé dan ja')).toEqual([true, true, true]);
  }, TIMEOUT);
});
