import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, localDateIn, now, weekdayOf, type IsoDate, type TimeZone } from '../../src/shared/time';

import { adminDb, createTestUser, koppelDoel, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

/**
 * Een foutmelding over een goedkeuring, straf of weekafsluiting vertelt een ander niets
 * — QS8-994, migratie 0367.
 *
 * ⚠️ **De belofte is "altijd hetzelfde antwoord" en niet "geen gevoelig woord".** Een
 *    before-trigger antwoordt vóór de policy, en elk verschil tussen twee pogingen is dan het
 *    lek. Daarom vergelijkt `perAntwoord()` status, code, tekst, details én hint, en wordt
 *    deze toets ook rood op een trigger die er later bij komt.
 *
 * ⚠️ De verhuizing via UPDATE staat apart: daar antwoordt `pin_week_review()` en niet de policy.
 *    Werpt de periodetrigger 42501 in plaats van te zwijgen, dan valt alleen die toets om.
 *
 * IJKING — met de hand gedraaid op 22-12-2026, telkens één ding gebroken. De tabel staat in
 * `docs/decisions/2026-12-22-vijf-antwoorden-voor-wie-niets-mag-weten.md` §4.
 */

const TIMEOUT = 120_000;

type Tabel = 'completion_approvals' | 'commitments' | 'week_reviews';

interface Antwoord {
  readonly status: number;
  readonly error: { code: string; message: string; details: string | null; hint: string | null } | null;
}

/** Alles wat de client terugkrijgt, want elk verschil is een antwoord. */
function lees(uit: Antwoord): string {
  if (uit.error === null) return `${uit.status} gelukt`;
  return [uit.status, uit.error.code, uit.error.message, uit.error.details, uit.error.hint].join(' | ');
}

function weigering(tabel: Tabel): string {
  return `403 | 42501 | new row violates row-level security policy for table "${tabel}" |  | `;
}

/** Doet elke poging en geeft per antwoord terug bij welke pogingen het hoorde. */
async function perAntwoord(pogingen: Record<string, () => PromiseLike<Antwoord>>): Promise<Record<string, string[]>> {
  const uit: Record<string, string[]> = {};
  for (const [naam, poging] of Object.entries(pogingen)) {
    const antwoord = lees(await poging());
    (uit[antwoord] ??= []).push(naam);
  }
  return uit;
}

let alice: TestUser;
let bob: TestUser;
let eva: TestUser;
let oudlid: TestUser;
let vandaag: IsoDate;
/** De groep van Alice en Bob, en een eigen groep van Eva en van Bob. */
let groep: string;
let groepVanEva: string;
let groepVanBob: string;
let gekoppeldDoel: string;
let actief: string;
let vervangen: string;
/** Een voltooiing van Alice op een doel dat aan geen groep hangt. */
let los: string;

function goed<T>(uit: { data: T; error: { message: string } | null }, wat: string): NonNullable<T> {
  if (uit.error || uit.data === null || uit.data === undefined) throw new Error(`${wat}: ${uit.error?.message ?? 'leeg'}`);
  return uit.data;
}

async function maakGroep(wie: TestUser): Promise<string> {
  const uit = goed(await wie.db.rpc('create_group', { group_name: 'ZWIJGT' }), 'groep') as unknown as {
    ok?: boolean;
    group?: { id: string };
  };
  if (uit.ok !== true || !uit.group) throw new Error(`groep: ${JSON.stringify(uit)}`);
  return uit.group.id;
}

async function voltooi(goalId: string, titel: string): Promise<{ id: string; week: string }> {
  const week = goed(
    await adminDb()
      .from('weekly_goals')
      .insert({ goal_id: goalId, title: titel, cycle_start_date: addDays(vandaag, -3) })
      .select('id')
      .single(),
    `week ${titel}`,
  );
  const voltooiing = goed(
    await alice.db
      .from('completions')
      .insert({
        weekly_goal_id: week.id,
        user_id: alice.id,
        achieved_level: 'ceiling',
        note: 'gedaan',
        cycle_start_date: '1970-01-01',
      })
      .select('id')
      .single(),
    `voltooiing ${titel}`,
  );
  return { id: voltooiing.id, week: week.id };
}

async function maakDoel(titel: string): Promise<string> {
  return goed(
    await alice.db
      .from('goals')
      .insert({ owner_id: alice.id, title: titel, target_date: '2035-01-01' })
      .select('id')
      .single(),
    `doel ${titel}`,
  ).id;
}

function keurGoed(wie: TestUser, voltooiing: string, alsWie: string, inGroep: string) {
  return wie.db.from('completion_approvals').insert({
    completion_id: voltooiing,
    approver_id: alsWie,
    subject_id: alsWie,
    group_id: inGroep,
    status: 'approved',
  });
}

function straf(wie: TestUser, doel: string, getuige: { persoon?: string; groep?: string }, extra: object = {}) {
  return wie.db.from('commitments').insert({
    goal_id: doel,
    type: 'penalty',
    body: 'ik trakteer',
    confirmed_at: now().toISOString(),
    ...(getuige.persoon === undefined ? {} : { beneficiary_user_id: getuige.persoon }),
    ...(getuige.groep === undefined ? {} : { beneficiary_group_id: getuige.groep }),
    ...extra,
  });
}

function sluitAf(wie: TestUser, inGroep: string, start: IsoDate, alsWie = wie.id) {
  return wie.db
    .from('week_reviews')
    .insert({ group_id: inGroep, user_id: alsWie, group_period_start: start, did_text: 'ZWIJGT' });
}

/** De zeven laatste dagen: precies één ervan is de huddledag. */
function zevenDagen(): IsoDate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(vandaag, -i));
}

async function huddledagVan(groupId: string): Promise<number> {
  return goed(await adminDb().from('groups').select('huddle_day').eq('id', groupId).single(), 'huddledag').huddle_day;
}

describe.skipIf(!rlsTestsConfigured)('een foutmelding vertelt een ander niets', () => {
  beforeAll(async () => {
    alice = await createTestUser('zwijgt2-alice');
    bob = await createTestUser('zwijgt2-bob');
    eva = await createTestUser('zwijgt2-eva');
    oudlid = await createTestUser('zwijgt2-oudlid');
    vandaag = localDateIn('UTC' as TimeZone, now());

    groep = await maakGroep(alice);
    groepVanEva = await maakGroep(eva);
    groepVanBob = await maakGroep(bob);
    const leden = await adminDb().from('group_members').insert([
      { group_id: groep, user_id: bob.id, status: 'active' },
      { group_id: groep, user_id: oudlid.id, status: 'inactive' },
    ]);
    if (leden.error) throw new Error(`leden: ${leden.error.message}`);

    gekoppeldDoel = await maakDoel('gekoppeld');
    const koppeling = await koppelDoel(alice.db, { goal_id: gekoppeldDoel, group_id: groep });
    if (koppeling.error) throw new Error(`koppeling: ${koppeling.error.message}`);

    actief = (await voltooi(gekoppeldDoel, 'actief')).id;
    const oud = await voltooi(gekoppeldDoel, 'vervangen');
    vervangen = oud.id;
    const opnieuw = goed(
      await alice.db.rpc('dien_opnieuw_in', { p_weekly_goal_id: oud.week, p_achieved_level: 'ceiling', p_note: 'beter' }),
      'opnieuw',
    ) as { ok?: boolean };
    if (opnieuw.ok !== true) throw new Error(`opnieuw: ${JSON.stringify(opnieuw)}`);
    los = (await voltooi(await maakDoel('los'), 'los')).id;
  }, TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, TIMEOUT);

  it('completion_approvals: een buitenstaander krijgt altijd hetzelfde antwoord', async () => {
    const wie = { eva: eva.id, eigenaar: alice.id, lid: bob.id, oudlid: oudlid.id, onbekend: crypto.randomUUID() };
    const wat = { actief, vervangen, los, onbekend: crypto.randomUUID() };
    const waar = { groep, 'eigen groep': groepVanEva, onbekend: crypto.randomUUID() };
    const pogingen: Record<string, () => PromiseLike<Antwoord>> = {};
    for (const [w, voltooiing] of Object.entries(wat)) {
      for (const [a, alsWie] of Object.entries(wie)) {
        for (const [g, inGroep] of Object.entries(waar)) {
          pogingen[`${w} als ${a} in ${g}`] = () => keurGoed(eva, voltooiing, alsWie, inGroep);
        }
      }
    }
    expect(await perAntwoord(pogingen)).toEqual({ [weigering('completion_approvals')]: Object.keys(pogingen) });
  }, TIMEOUT);

  it('completion_approvals: een lid en een oud-lid leren niets over wat niet van hun groep is', async () => {
    const pogingen: Record<string, () => PromiseLike<Antwoord>> = {
      'lid, losse voltooiing': () => keurGoed(bob, los, bob.id, groep),
      'lid, onbekende voltooiing': () => keurGoed(bob, crypto.randomUUID(), bob.id, groep),
      'lid, in zijn andere groep': () => keurGoed(bob, actief, bob.id, groepVanBob),
      'lid, vervangen in zijn andere groep': () => keurGoed(bob, vervangen, bob.id, groepVanBob),
      'lid namens de eigenaar': () => keurGoed(bob, los, alice.id, groep),
      'lid namens een niet-lid': () => keurGoed(bob, actief, eva.id, groep),
      'oud-lid, actief': () => keurGoed(oudlid, actief, oudlid.id, groep),
      'oud-lid, vervangen': () => keurGoed(oudlid, vervangen, oudlid.id, groep),
      'oud-lid namens een lid, vervangen': () => keurGoed(oudlid, vervangen, bob.id, groep),
    };
    expect(await perAntwoord(pogingen)).toEqual({ [weigering('completion_approvals')]: Object.keys(pogingen) });
  }, TIMEOUT);

  it('completion_approvals: wie het mag weten, krijgt zijn reden wél', async () => {
    expect(lees(await keurGoed(alice, actief, alice.id, groep))).toContain('Je kunt je eigen voltooiing niet goedkeuren');
    expect(lees(await keurGoed(bob, vervangen, bob.id, groep))).toContain('Deze voltooiing is vervangen');
    expect(lees(await keurGoed(bob, actief, bob.id, groep))).toBe('201 gelukt');
  }, TIMEOUT);

  it('commitments: wie een straf op andermans doel zet, krijgt altijd hetzelfde antwoord', async () => {
    const pogingen: Record<string, () => PromiseLike<Antwoord>> = {};
    for (const [w, wie] of Object.entries({ eva, bob })) {
      for (const [d, doel] of Object.entries({ doel: gekoppeldDoel, onbekend: crypto.randomUUID() })) {
        Object.assign(pogingen, {
          [`${w}, ${d}, getuige eigenaar`]: () => straf(wie, doel, { persoon: alice.id }),
          [`${w}, ${d}, getuige lid`]: () => straf(wie, doel, { persoon: bob.id }),
          [`${w}, ${d}, getuige zichzelf`]: () => straf(wie, doel, { persoon: wie.id }),
          [`${w}, ${d}, beloning voor de eigenaar`]: () => straf(wie, doel, { persoon: alice.id }, { type: 'reward' }),
          [`${w}, ${d}, weekbelofte aan de eigenaar`]: () =>
            straf(wie, doel, { persoon: alice.id }, { periode_start: vandaag }),
          [`${w}, ${d}, groep`]: () => straf(wie, doel, { groep }),
          [`${w}, ${d}, zonder getuige`]: () => straf(wie, doel, {}),
        });
      }
    }
    expect(await perAntwoord(pogingen)).toEqual({ [weigering('commitments')]: Object.keys(pogingen) });
  }, TIMEOUT);

  it('commitments: de eigenaar krijgt zijn reden wél', async () => {
    expect(lees(await straf(alice, gekoppeldDoel, { persoon: alice.id }))).toContain('Je kunt niet je eigen getuige zijn');
    expect(lees(await straf(alice, gekoppeldDoel, {}))).toContain('Een straf heeft een begunstigde nodig');
    expect(lees(await straf(alice, gekoppeldDoel, { persoon: bob.id }))).toBe('201 gelukt');
  }, TIMEOUT);

  it('week_reviews: een niet-lid ziet niet welke dag de huddledag is', async () => {
    const pogingen: Record<string, () => PromiseLike<Antwoord>> = {
      'buiten het venster': () => sluitAf(eva, groep, addDays(vandaag, -60)),
      'onbekende groep': () => sluitAf(eva, crypto.randomUUID(), vandaag),
    };
    for (const dag of zevenDagen()) {
      pogingen[`eva ${dag}`] = () => sluitAf(eva, groep, dag);
      pogingen[`eva namens alice ${dag}`] = () => sluitAf(eva, groep, dag, alice.id);
      pogingen[`oud-lid ${dag}`] = () => sluitAf(oudlid, groep, dag);
    }
    expect(await perAntwoord(pogingen)).toEqual({ [weigering('week_reviews')]: Object.keys(pogingen) });
  }, TIMEOUT);

  it('week_reviews: verhuizen van een eigen weekafsluiting verklapt de huddledag ook niet', async () => {
    const huddledag = await huddledagVan(groepVanEva);
    const start = zevenDagen().find((dag) => weekdayOf(dag) === huddledag);
    if (start === undefined) throw new Error('geen huddledag in zeven dagen');
    const eigen = goed(
      await eva.db
        .from('week_reviews')
        .insert({ group_id: groepVanEva, user_id: eva.id, group_period_start: start, did_text: 'ZWIJGT' })
        .select('id')
        .single(),
      'eigen weekafsluiting',
    ).id;
    const verhuis = (naar: string, dag: IsoDate) => () =>
      eva.db.from('week_reviews').update({ group_id: naar, group_period_start: dag }).eq('id', eigen);

    const pogingen: Record<string, () => PromiseLike<Antwoord>> = { onbekend: verhuis(crypto.randomUUID(), vandaag) };
    for (const dag of zevenDagen()) pogingen[dag] = verhuis(groep, dag);
    const uit = await perAntwoord(pogingen);
    expect(Object.values(uit), JSON.stringify(uit)).toEqual([Object.keys(pogingen)]);
    expect(Object.keys(uit)[0]).toContain('Een weekafsluiting hoort bij één groep');
  }, TIMEOUT);

  it('week_reviews: een lid krijgt zijn reden wél', async () => {
    const huddledag = await huddledagVan(groep);
    const antwoorden = await perAntwoord(
      Object.fromEntries(zevenDagen().map((dag) => [String(weekdayOf(dag)), () => sluitAf(bob, groep, dag)])),
    );
    expect(antwoorden['201 gelukt']).toEqual([String(huddledag)]);
    const rest = Object.keys(antwoorden).filter((antwoord) => antwoord !== '201 gelukt');
    expect(rest).toHaveLength(6);
    for (const antwoord of rest) expect(antwoord).toContain('is geen periodestart van deze groep');
  }, TIMEOUT);
});
