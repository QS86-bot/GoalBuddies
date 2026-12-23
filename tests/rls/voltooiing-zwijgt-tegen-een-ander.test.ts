import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, localDateIn, now, type IsoDate, type TimeZone } from '../../src/shared/time';

import { adminDb, createTestUser, koppelDoel, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

/**
 * Een foutmelding vertelt een ander niets over je week — QS8-983, migratie 0415.
 *
 * ⚠️ **De belofte is "altijd hetzelfde antwoord" en niet "geen aantal dagen".** Elke
 *    before-trigger op `completions` antwoordt vóór de policy. Verschilt zijn antwoord
 *    per week, dan is dat verschil het lek, ook zonder getal erin. Daarom legt de eerste
 *    toets negen pogingen naast elkaar, en wordt hij ook rood op een trigger die later
 *    bijkomt.
 *
 * ⚠️ De groep is **beschermd** en Bob leest de id's zelf via zijn eigen verbinding: dat
 *    is de route waarlangs het lek bereikbaar was.
 *
 * IJKING — met de hand gedraaid op 22-12-2026:
 *   de zwijgregel weg bij één `raise`, voor elk van de vijf apart
 *     → telkens 1 rood: 'elke week van een ander geeft hetzelfde antwoord'
 *   `weekdoel_van_een_ander()` altijd waar → 1 rood: 'de eigenaar krijgt zijn eigen reden wél'
 *   de regel bovenaan de functies in plaats van bij de `raise` → groen hier, maar 3 rood in
 *     `opruiming` en `naam-in-de-body`: de weekstart wordt dan niet meer ingevuld.
 */

const TIMEOUT = 120_000;

let alice: TestUser;
let bob: TestUser;
let vandaag: IsoDate;
/** De weken van Alice, op titel. */
const weken: Record<string, string> = {};

interface Invoer {
  readonly note?: string;
}

function dienIn(wie: TestUser, week: string, invoer: Invoer = { note: 'gedaan' }) {
  return wie.db.from('completions').insert({
    weekly_goal_id: week,
    user_id: wie.id,
    achieved_level: 'ceiling',
    cycle_start_date: '1970-01-01',
    ...invoer,
  });
}

async function maakGroep(eisVanGroep: 'note_required' | 'note_and_attachment'): Promise<string> {
  const groep = await alice.db.rpc('create_group', { group_name: 'ZWIJGT' });
  const uit = groep.data as unknown as { ok?: boolean; group?: { id: string } };
  if (uit.ok !== true || !uit.group) throw new Error(`groep: ${JSON.stringify(groep)}`);
  const lid = await adminDb().from('group_members').insert({ group_id: uit.group.id, user_id: bob.id });
  if (lid.error) throw new Error(`lid: ${lid.error.message}`);
  const eis = await adminDb().from('groups').update({ evidence_policy: eisVanGroep }).eq('id', uit.group.id);
  if (eis.error) throw new Error(`eis: ${eis.error.message}`);
  return uit.group.id;
}

async function maakDoel(eisVanGroep: 'note_required' | 'note_and_attachment'): Promise<string> {
  const groep = await maakGroep(eisVanGroep);
  const doel = await alice.db
    .from('goals')
    .insert({ owner_id: alice.id, title: 'ZWIJGT', target_date: '2035-01-01', ritme: 'daily' })
    .select('id')
    .single();
  if (doel.error) throw new Error(`doel: ${doel.error.message}`);
  const koppel = await koppelDoel(alice.db, { goal_id: doel.data.id, group_id: groep });
  if (koppel.error) throw new Error(`koppeling: ${koppel.error.message}`);
  return doel.data.id;
}

async function maakWeek(goalId: string, titel: string, ritme: boolean, afgevinkt: number, start = addDays(vandaag, -4)): Promise<void> {
  const week = await adminDb()
    .from('weekly_goals')
    .insert({
      goal_id: goalId,
      title: titel,
      cycle_start_date: start,
      ...(ritme ? { floor_days: 3, ceiling_days: 5 } : {}),
    })
    .select('id')
    .single();
  if (week.error) throw new Error(`week ${titel}: ${week.error.message}`);
  weken[titel] = week.data.id;

  const dagen = Array.from({ length: afgevinkt }, (_, i) => ({
    weekly_goal_id: week.data.id,
    local_date: addDays(start, i),
  }));
  if (dagen.length === 0) return;
  const uit = await adminDb().from('day_checkins').insert(dagen);
  if (uit.error) throw new Error(`afvinken ${titel}: ${uit.error.message}`);
}

function week(titel: string): string {
  const id = weken[titel];
  if (id === undefined) throw new Error(`geen week ${titel}`);
  return id;
}

describe.skipIf(!rlsTestsConfigured)('een foutmelding over de week van een ander', () => {
  beforeAll(async () => {
    alice = await createTestUser('zwijgt-alice');
    bob = await createTestUser('zwijgt-bob');
    vandaag = localDateIn('UTC' as TimeZone, now());

    const doel = await maakDoel('note_required');
    const fotodoel = await maakDoel('note_and_attachment');
    await maakWeek(fotodoel, 'foto gevraagd', false, 0);
    await maakWeek(doel, 'geen dagen', true, 0);
    await maakWeek(doel, 'onder de vloer', true, 2);
    await maakWeek(doel, 'vloer gehaald', true, 3);
    await maakWeek(doel, 'gewone week', false, 0);
    await maakWeek(doel, 'nog niet begonnen', false, 0, addDays(vandaag, 10));
    await maakWeek(doel, 'al ingediend', true, 5);
    const ingediend = await dienIn(alice, week('al ingediend'));
    if (ingediend.error) throw new Error(`indienen: ${ingediend.error.message}`);
    await maakWeek(doel, 'gemist', true, 1);
    const gemist = await adminDb().from('weekly_goals').update({ status: 'missed' }).eq('id', week('gemist'));
    if (gemist.error) throw new Error(`gemist: ${gemist.error.message}`);
  }, TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, TIMEOUT);

  it('elke week van een ander geeft hetzelfde antwoord', async () => {
    const zichtbaar = await bob.db.from('weekly_goals').select('id').in('id', Object.values(weken));
    // De gemiste week leest hij niet: de groep is beschermd. ⚠️ Sinds 0420 (QS8-969, batch ronde 2) leest hij in een
    //    beschermde groep ook geen week op `todo` meer, dus alleen de ingediende; de week die nog moet beginnen
    //    valt sinds 0432 (QS8-1041) ook buiten het venster. De pogingen hieronder krijgen alle
    //    id's toch, uit `adminDb()`: de belofte is dat het antwoord niets zegt, ook als je het id kent.
    expect(zichtbaar.data?.map((w) => w.id).sort(), 'Bob leest alleen de ingediende week').toEqual([week('al ingediend')]);
    const dagen = await bob.db.from('day_checkins').select('id').in('weekly_goal_id', Object.values(weken));
    expect(dagen.data).toEqual([]);

    const pogingen = {
      'geen dagen': await dienIn(bob, week('geen dagen')),
      'onder de vloer': await dienIn(bob, week('onder de vloer')),
      'vloer gehaald': await dienIn(bob, week('vloer gehaald')),
      'gewone week zonder notitie': await dienIn(bob, week('gewone week'), {}),
      'foto gevraagd': await dienIn(bob, week('foto gevraagd')),
      'nog niet begonnen': await dienIn(bob, week('nog niet begonnen')),
      'al ingediend': await dienIn(bob, week('al ingediend')),
      gemist: await dienIn(bob, week('gemist')),
      'onbekend weekdoel': await dienIn(bob, crypto.randomUUID()),
    };

    const antwoorden = Object.fromEntries(
      Object.entries(pogingen).map(([naam, p]) => [naam, `${p.error?.code} ${p.error?.message}`]),
    );
    const weigering = '42501 new row violates row-level security policy for table "completions"';
    expect(antwoorden).toEqual(Object.fromEntries(Object.keys(pogingen).map((naam) => [naam, weigering])));
  }, TIMEOUT);

  it('de eigenaar krijgt zijn eigen reden wél', async () => {
    const vloer = await dienIn(alice, week('onder de vloer'));
    expect(vloer.error?.code).toBe('23514');
    expect(vloer.error?.message).toContain('2 van de 3 dagen');

    const notitie = await dienIn(alice, week('gewone week'), {});
    expect(notitie.error?.message).toContain('korte notitie');

    const gehaald = await alice.db
      .from('completions')
      .insert({
        weekly_goal_id: week('vloer gehaald'),
        user_id: alice.id,
        achieved_level: 'ceiling',
        note: 'gedaan',
        cycle_start_date: '1970-01-01',
      })
      .select('achieved_level, cycle_start_date')
      .single();
    expect(gehaald.data).toEqual({ achieved_level: 'floor', cycle_start_date: addDays(vandaag, -4) });
  }, TIMEOUT);
});
