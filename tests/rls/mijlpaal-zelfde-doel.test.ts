import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, now, userCycle, type IsoDate, type TimeZone } from '../../src/shared/time';

import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { proefId } from './proefid';
import { psql } from './psql-stack';

/**
 * De mijlpaal van een weekdoel of weekplanstap hoort bij hetzelfde doel — QS8-1103, migratie 0453.
 *
 * ⚠️ **De belofte is niet "een vreemde mijlpaal wordt geweigerd".** Dat deed de oude foreign key
 *    voor een verzonnen id ook al, en precies dát was het lek: een verzonnen id faalde op 23503,
 *    een bestaand id van een ander landde. De belofte is: *een client kan aan het antwoord niet
 *    zien of een mijlpaal-id bestaat.* Daarom vergelijkt elke weigeringstoets hier twee antwoorden
 *    (een mijlpaal van een ander en een id dat nergens bestaat) en eist hij dat ze gelijk zijn op
 *    code en op tekst, met het id eruit geknipt (regel 18, vraag 2).
 *
 * ⚠️ **Beide kanten.** De eigen mijlpaal moet blijven werken, en het wissen van een eigen mijlpaal
 *    moet het weekdoel laten staan met een lege `milestone_id` en het doel erin: `set null`
 *    op de hele samengestelde sleutel zou `goal_id` leegmaken, en dat is `not null`.
 *
 * ⚠️ **De binding is aan het doel en niet aan de eigenaar.** Een mijlpaal van je eigen tweede doel
 *    hoort er ook niet in; een toets op `owner_id` zou die laten landen.
 *
 * IJKING — met de hand gedraaid op 31-12-2026, op de lokale stack:
 *
 *   A  het rollback-pad van 0453 afspelen (de foreign keys terug op één kolom)
 *      → rood: de drie toetsen "weigert …" en "een eigen tweede doel"; de drie
 *        "MUST-ALLOW"-toetsen blijven groen.
 *   B  alleen `weekly_plan_steps_milestone_id_fkey` terug op één kolom
 *      → rood: alleen "weigert een weekplanstap …".
 *   C  `weekly_goals_milestone_id_fkey` op `on delete set null` zonder kolomlijst
 *      → rood: alleen "MUST-ALLOW: wie zijn mijlpaal wist …" (`goal_id` is `not null`).
 *   D  `weekly_plan_steps_insert` een conjunct geven die een vreemde én een verzonnen mijlpaal met 42501
 *      weigert (de antwoorden zijn dan gelijk, maar de sleutel is niet geraakt)
 *      → rood: alleen "weigert een weekplanstap …", op `opDeSleutel()`.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 90_000;

/** Een uuid die gegarandeerd geen mijlpaal is. */
const NIEMANDS_ID = proefId(1);

interface Fout {
  readonly code?: string;
  readonly message?: string;
  readonly details?: string;
  readonly hint?: string | null;
}

/** De weigering zonder het id, dat de client zelf meegaf. Wat overblijft mag niets onderscheiden. */
function vorm(fout: Fout | null, id: string): string {
  if (fout === null) return 'geland';
  const tekst = `${fout.code ?? '?'} | ${fout.message ?? ''} | ${fout.details ?? ''} | ${fout.hint ?? ''}`;
  return tekst.split(id).join('<id>');
}

/**
 * ⚠️ Twee gelijke antwoorden zijn pas bewijs als de foreign key ze gaf (security-review QS8-1103, L1). Weigert de
 *    policy allebei met 42501, dan zijn ze ook gelijk, en dan is de sleutel eronder niet geraakt.
 */
function opDeSleutel(fout: Fout | null, sleutel: string): void {
  expect(fout?.code, `de weigering hoort van de foreign key te komen (kreeg "${fout?.message}")`).toBe('23503');
  expect(fout?.message ?? '').toContain(sleutel);
}

let anna: TestUser;
let bert: TestUser;
let cyclus: IsoDate;
let annaDoel: string;
let annaTweedeDoel: string;
let annaMijlpaal: string;
let annaTweedeMijlpaal: string;
let bertMijlpaal: string;

async function maakDoel(eigenaar: TestUser, titel: string): Promise<string> {
  const { data, error } = await adminDb()
    .from('goals')
    .insert({ owner_id: eigenaar.id, title: titel, target_date: addDays(cyclus, 90) })
    .select('id')
    .single();
  if (error || data === null) throw new Error(`doel: ${error?.message}`);
  return data.id;
}

async function maakMijlpaal(doel: string, titel: string, volgorde = 1): Promise<string> {
  const { data, error } = await adminDb()
    .from('milestones')
    .insert({ goal_id: doel, title: titel, order_index: volgorde })
    .select('id')
    .single();
  if (error || data === null) throw new Error(`mijlpaal: ${error?.message}`);
  return data.id;
}

function weekdoel(milestoneId: string | null, titel: string) {
  return anna.db
    .from('weekly_goals')
    .insert({ goal_id: annaDoel, milestone_id: milestoneId, title: titel, cycle_start_date: cyclus })
    .select('id')
    .maybeSingle();
}

describe.skipIf(!rlsTestsConfigured)('een mijlpaal hoort bij het doel van zijn weekdoel (QS8-1103)', () => {
  beforeAll(async () => {
    [anna, bert] = await Promise.all([createTestUser('mz-anna'), createTestUser('mz-bert')]);
    psql(`update profiles set tz = 'Europe/Amsterdam', week_start_day = 1 where id in ('${anna.id}', '${bert.id}')`);
    cyclus = userCycle({ weekStartDay: 1, tz: 'Europe/Amsterdam' as TimeZone }, now()).startDate;

    annaDoel = await maakDoel(anna, 'MZ-anna');
    annaTweedeDoel = await maakDoel(anna, 'MZ-anna-twee');
    const bertDoel = await maakDoel(bert, 'MZ-bert');
    annaMijlpaal = await maakMijlpaal(annaDoel, 'eigen');
    annaTweedeMijlpaal = await maakMijlpaal(annaTweedeDoel, 'eigen, ander doel');
    bertMijlpaal = await maakMijlpaal(bertDoel, 'van bert');
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'MUST-ALLOW: een weekdoel met een mijlpaal van zijn eigen doel landt',
    async () => {
      const { data, error } = await weekdoel(annaMijlpaal, 'eigen mijlpaal');
      expect(error, `de eigen mijlpaal hoort te mogen: ${error?.message}`).toBeNull();
      expect(data?.id).toBeTruthy();
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert een weekdoel met de mijlpaal van een ander, en net zo als een id dat niet bestaat',
    async () => {
      const vreemd = await weekdoel(bertMijlpaal, 'vreemde mijlpaal');
      const niemand = await weekdoel(NIEMANDS_ID, 'niemands mijlpaal');

      expect(vreemd.error, 'de mijlpaal van bert hoort niet in het weekdoel van anna').not.toBeNull();
      opDeSleutel(vreemd.error, 'weekly_goals_milestone_id_fkey');
      expect(
        vorm(vreemd.error, bertMijlpaal),
        'een bestaand id van een ander en een verzonnen id horen hetzelfde antwoord te geven (id-orakel)',
      ).toBe(vorm(niemand.error, NIEMANDS_ID));

      const { count } = await adminDb()
        .from('weekly_goals')
        .select('id', { count: 'exact', head: true })
        .eq('milestone_id', bertMijlpaal);
      expect(count, 'er wijst geen weekdoel naar de mijlpaal van bert').toBe(0);
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert het omzetten van een eigen weekdoel naar de mijlpaal van een ander',
    async () => {
      const { data } = await weekdoel(null, 'nog zonder mijlpaal');
      const id = data?.id;
      if (!id) throw new Error('opbouw: weekdoel');

      const zet = (mijlpaal: string) =>
        anna.db.from('weekly_goals').update({ milestone_id: mijlpaal }).eq('id', id).select('id');
      const vreemd = await zet(bertMijlpaal);
      const niemand = await zet(NIEMANDS_ID);

      expect(vreemd.error, 'omzetten naar de mijlpaal van bert hoort geweigerd').not.toBeNull();
      opDeSleutel(vreemd.error, 'weekly_goals_milestone_id_fkey');
      expect(vorm(vreemd.error, bertMijlpaal)).toBe(vorm(niemand.error, NIEMANDS_ID));

      const { data: rij } = await adminDb().from('weekly_goals').select('milestone_id').eq('id', id).single();
      expect(rij?.milestone_id ?? null).toBeNull();
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert een weekplanstap met de mijlpaal van een ander, en net zo als een id dat niet bestaat',
    async () => {
      const stap = (mijlpaal: string) =>
        anna.db
          .from('weekly_plan_steps')
          .insert({ goal_id: annaDoel, milestone_id: mijlpaal, title: 'stap', order_index: 1 })
          .select('id');
      const vreemd = await stap(bertMijlpaal);
      const niemand = await stap(NIEMANDS_ID);

      expect(vreemd.error, 'de mijlpaal van bert hoort niet in de weekplanstap van anna').not.toBeNull();
      opDeSleutel(vreemd.error, 'weekly_plan_steps_milestone_id_fkey');
      expect(vorm(vreemd.error, bertMijlpaal)).toBe(vorm(niemand.error, NIEMANDS_ID));
    },
    TEST_TIMEOUT,
  );

  it(
    'MUST-ALLOW: een weekplanstap met een mijlpaal van zijn eigen doel landt',
    async () => {
      const { error } = await anna.db
        .from('weekly_plan_steps')
        .insert({ goal_id: annaDoel, milestone_id: annaMijlpaal, title: 'eigen stap', order_index: 2 })
        .select('id');
      expect(error, `de eigen mijlpaal hoort te mogen: ${error?.message}`).toBeNull();
    },
    TEST_TIMEOUT,
  );

  it(
    'een mijlpaal van een eigen tweede doel hoort er ook niet in',
    async () => {
      const { error } = await weekdoel(annaTweedeMijlpaal, 'ander eigen doel');
      expect(error, 'de binding is aan het doel, niet aan de eigenaar').not.toBeNull();
      opDeSleutel(error, 'weekly_goals_milestone_id_fkey');
    },
    TEST_TIMEOUT,
  );

  it(
    'MUST-ALLOW: wie zijn mijlpaal wist, houdt het weekdoel met een leeg mijlpaalveld en hetzelfde doel',
    async () => {
      const mijlpaal = await maakMijlpaal(annaDoel, 'wordt gewist', 2);
      const { data } = await weekdoel(mijlpaal, 'wijst naar wat verdwijnt');
      const id = data?.id;
      if (!id) throw new Error('opbouw: weekdoel');

      const { error } = await anna.db.from('milestones').delete().eq('id', mijlpaal);
      expect(error, `de eigen open mijlpaal hoort te wissen: ${error?.message}`).toBeNull();

      const { data: rij } = await adminDb().from('weekly_goals').select('goal_id, milestone_id').eq('id', id).single();
      expect(rij).toEqual({ goal_id: annaDoel, milestone_id: null });
    },
    TEST_TIMEOUT,
  );
});
