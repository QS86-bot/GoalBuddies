import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

/**
 * Een gehaalde mijlpaal is niet los te verwijderen — QS8-914, migratie 0389.
 *
 * ⚠️ **De naad is "de trigger weigert" tegen "de cascade moet door".** Een grendel
 *    die alles weigert, houdt ook `verwijder_doel()` en accountverwijdering tegen.
 *    Die twee lopen hier daarom langs de echte RPC's.
 *
 * IJKING — met de hand; zie het beslisdocument voor de uitslag per mutatie:
 *   A  `old.status = 'done'` weg   -> 'een open mijlpaal gaat gewoon weg' rood
 *   B  de doeltoets weg            -> de twee cascadetests rood
 *   C  de trigger weg              -> de weigeringen rood
 *   D  de tekst van de `raise` anders -> 'de app zegt waarom' rood
 */

let actief: TestUser | null = null;

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => {
    if (actief === null) throw new Error('gehaalde-mijlpaal-blijft: geen actieve gebruiker');
    return actief.db;
  },
}));

const { verwijderMijlpaal } = await import('../../src/modules/goals');

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

describe.skipIf(!rlsTestsConfigured)('een gehaalde mijlpaal blijft staan (QS8-914)', () => {
  let alice: TestUser;
  let vera: TestUser;
  let doel: string;
  let volgende = 0;

  async function nieuwDoel(wie: TestUser): Promise<string> {
    const { data, error } = await wie.db
      .from('goals')
      .insert({
        owner_id: wie.id,
        title: 'Blijfdoel',
        target_date: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10),
      })
      .select('id')
      .single();
    if (error) throw new Error(`doel: ${error.message}`);
    return data.id;
  }

  /** Aangemaakt en op zijn status gezet langs de weg van de app: insert en dan update. */
  async function mijlpaal(wie: TestUser, goalId: string, status: 'todo' | 'done' | 'dropped'): Promise<string> {
    volgende += 1;
    const { data, error } = await wie.db
      .from('milestones')
      .insert({ goal_id: goalId, title: 'Stap', order_index: volgende })
      .select('id')
      .single();
    if (error) throw new Error(`mijlpaal: ${error.message}`);
    if (status !== 'todo') {
      const zet = await wie.db.from('milestones').update({ status }).eq('id', data.id);
      if (zet.error) throw new Error(`status: ${zet.error.message}`);
    }
    return data.id;
  }

  async function over(ids: readonly string[]): Promise<number> {
    const { data, error } = await adminDb().from('milestones').select('id').in('id', [...ids]);
    if (error) throw new Error(error.message);
    return data.length;
  }

  beforeAll(async () => {
    [alice, vera] = await Promise.all([createTestUser('blijft-alice'), createTestUser('blijft-vera')]);
    doel = await nieuwDoel(alice);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('weigert de eigenaar, en de mijlpaal staat er nog', async () => {
    const id = await mijlpaal(alice, doel, 'done');
    const { error } = await alice.db.from('milestones').delete().eq('id', id);
    expect(error?.code).toBe('23514');
    expect(await over([id])).toBe(1);
  }, TEST_TIMEOUT);

  // De naad: de app herkent de weigering aan de tekst van de echte `raise`.
  it('de app zegt waarom, en niet dat het verwijderen mislukte', async () => {
    const id = await mijlpaal(alice, doel, 'done');
    actief = alice;
    expect(await verwijderMijlpaal(id)).toEqual({ ok: false, melding: 'Deze mijlpaal is gehaald en blijft staan.' });
    const open = await mijlpaal(alice, doel, 'todo');
    expect(await verwijderMijlpaal(open)).toEqual({ ok: true, waarde: true });
  }, TEST_TIMEOUT);

  it('weigert ook service_role: het is geen RLS-grendel', async () => {
    const id = await mijlpaal(alice, doel, 'done');
    const { error } = await adminDb().from('milestones').delete().eq('id', id);
    expect(error?.code).toBe('23514');
    expect(await over([id])).toBe(1);
  }, TEST_TIMEOUT);

  it('één gehaalde in een bulkverwijdering houdt de hele opdracht tegen', async () => {
    const open = await mijlpaal(alice, doel, 'todo');
    const gehaald = await mijlpaal(alice, doel, 'done');
    const { error } = await alice.db.from('milestones').delete().in('id', [open, gehaald]);
    expect(error?.code).toBe('23514');
    expect(await over([open, gehaald])).toBe(2);
  }, TEST_TIMEOUT);

  // De trigger leest `goals` onder de RLS van de aanroeper. Verbergt `goals_select` ooit
  // zo'n doel voor zijn eigenaar, dan laat hij de verwijdering door en wordt dit rood.
  it.each(['archived', 'completed'] as const)('weigert ook onder een doel op %s', async (status) => {
    const stil = await nieuwDoel(alice);
    const id = await mijlpaal(alice, stil, 'done');
    const zet = await adminDb().from('goals').update({ status }).eq('id', stil).select('status').single();
    expect(zet.error).toBeNull();
    expect(zet.data?.status).toBe(status);
    expect((await alice.db.from('milestones').delete().eq('id', id)).error?.code).toBe('23514');
    expect(await over([id])).toBe(1);
  }, TEST_TIMEOUT);

  it.each(['todo', 'dropped'] as const)('een open mijlpaal gaat gewoon weg (%s)', async (status) => {
    const id = await mijlpaal(alice, doel, status);
    expect((await alice.db.from('milestones').delete().eq('id', id)).error).toBeNull();
    expect(await over([id])).toBe(0);
  }, TEST_TIMEOUT);

  it('een ander verwijdert niets, gehaald of open, en hoort niet of hij bestaat', async () => {
    const ids = [await mijlpaal(alice, doel, 'todo'), await mijlpaal(alice, doel, 'done')];
    const { data, error } = await vera.db.from('milestones').delete().in('id', ids).select('id');
    expect(error).toBeNull();
    expect(data).toEqual([]);
    expect(await over(ids)).toBe(2);
  }, TEST_TIMEOUT);

  it('een doel weggooien ruimt ook zijn gehaalde mijlpaal op', async () => {
    const weg = await nieuwDoel(alice);
    const ids = [await mijlpaal(alice, weg, 'done'), await mijlpaal(alice, weg, 'todo')];
    const { data, error } = await alice.db.rpc('verwijder_doel', { p_goal_id: weg });
    expect(error).toBeNull();
    expect(data).toEqual({ ok: true });
    expect(await over(ids)).toBe(0);
  }, TEST_TIMEOUT);

  it('een account verwijderen ruimt ook een gehaalde mijlpaal op', async () => {
    const wie = await createTestUser(`blijft-weg-${randomUUID().slice(0, 8)}`);
    const id = await mijlpaal(wie, await nieuwDoel(wie), 'done');
    const { error } = await wie.db.rpc('verwijder_mijn_account');
    expect(error).toBeNull();
    expect(await over([id])).toBe(0);
  }, TEST_TIMEOUT);
});
