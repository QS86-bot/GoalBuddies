import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een gehaalde mijlpaal mag binnen 24 uur terug naar open — QS8-919, migratie 0388.
 *
 * ⚠️ **De belofte is domeinregel 10 met één gat erin**: voortgang loopt alleen
 *    omhoog, behalve om een mis-tik te herstellen. Een test die alleen de
 *    weigering toetst is ook groen als het herstel stuk is, en andersom; daarom
 *    staan beide randen van het venster hier, een minuut aan weerszijden.
 *
 * ⚠️ Een oud tijdstempel is langs geen enkele client te zetten: 0196 weigert het
 *    voor elke rol. Vandaar psql met `session_replication_role`, dat alleen in
 *    die ene transactie geldt; `disable trigger` geldt voor iedereen (QS8-481).
 */

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 30_000;

const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'bewaak_mijlpaal_terugzetten'",
  import.meta.url,
);

let alice: TestUser;
let doel: string;
let volgende = 0;

describe.skipIf(!rlsTestsConfigured || !beschikbaar)('een gehaalde mijlpaal terugzetten', () => {
  beforeAll(async () => {
    alice = await createTestUser('terugzet-alice');
    const { data, error } = await alice.db
      .from('goals')
      .insert({
        owner_id: alice.id,
        title: 'Terugzetdoel',
        target_date: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10),
      })
      .select('id')
      .single();
    if (error) throw new Error(`doel: ${error.message}`);
    doel = data.id;
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  async function nieuw(): Promise<string> {
    volgende += 1;
    const { data, error } = await alice.db
      .from('milestones')
      .insert({ goal_id: doel, title: 'Mijlpaal', order_index: volgende })
      .select('id')
      .single();
    if (error) throw new Error(`mijlpaal: ${error.message}`);
    return data.id;
  }

  const zet = (id: string, status: string, db = alice.db) =>
    db.from('milestones').update({ status }).eq('id', id).select('status, completed_at');

  /** Een gehaalde mijlpaal, afgevinkt langs de echte weg en daarna verouderd. */
  async function gehaald(oud?: string): Promise<string> {
    const id = await nieuw();
    const af = await zet(id, 'done');
    if (af.error) throw new Error(`afvinken: ${af.error.message}`);
    if (oud !== undefined) {
      psql(`begin;
        set local session_replication_role = replica;
        update public.milestones set completed_at = ${oud} where id = '${id}'::uuid;
        commit;`);
    }
    return id;
  }

  const stand = async (id: string) => {
    const { data, error } = await adminDb()
      .from('milestones')
      .select('status, completed_at')
      .eq('id', id)
      .single();
    if (error) throw new Error(`stand: ${error.message}`);
    return data;
  };

  async function verwachtWeigering(id: string, status: string, db = alice.db) {
    const voor = await stand(id);
    const poging = await zet(id, status, db);
    expect(poging.error?.code).toBe('23514');
    expect(await stand(id), 'een geweigerde overgang laat de rij staan').toEqual(voor);
    return poging.error?.message ?? '';
  }

  it('MUST-ALLOW: meteen na een mis-tik gaat hij terug naar open', async () => {
    const id = await gehaald();
    expect((await zet(id, 'todo')).error).toBeNull();
    expect(await stand(id)).toEqual({ status: 'todo', completed_at: null });
  }, TEST_TIMEOUT);

  it('MUST-ALLOW: een minuut voor het einde van het venster kan het nog', async () => {
    const id = await gehaald("now() - interval '23 hours 59 minutes'");
    expect((await zet(id, 'todo')).error).toBeNull();
    expect((await stand(id)).status).toBe('todo');
  }, TEST_TIMEOUT);

  it('een minuut na het venster niet meer', async () => {
    const id = await gehaald("now() - interval '24 hours 1 minute'");
    expect(await verwachtWeigering(id, 'todo')).toContain('tot 24 uur');
  }, TEST_TIMEOUT);

  it('laten vallen kan nooit, ook niet meteen', async () => {
    expect(await verwachtWeigering(await gehaald(), 'dropped')).toContain('alleen terug naar open');
  }, TEST_TIMEOUT);

  it('zonder tijdstempel is het venster dicht', async () => {
    await verwachtWeigering(await gehaald('null'), 'todo');
  }, TEST_TIMEOUT);

  it('onder een afgerond doel kan het niet, ook niet meteen (V4)', async () => {
    const eigen = await alice.db
      .from('goals')
      .insert({
        owner_id: alice.id,
        title: 'Afgerond doel',
        target_date: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10),
      })
      .select('id')
      .single();
    if (eigen.error) throw new Error(`doel: ${eigen.error.message}`);
    const m = await alice.db
      .from('milestones')
      .insert({ goal_id: eigen.data.id, title: 'Laatste stap', order_index: 1 })
      .select('id')
      .single();
    if (m.error) throw new Error(`mijlpaal: ${m.error.message}`);
    expect((await zet(m.data.id, 'done')).error).toBeNull();
    // De echte weg, want die laat ook de straf vervallen.
    const af = await alice.db.rpc('rond_doel_af', { p_goal_id: eigen.data.id });
    expect(af.data).toMatchObject({ ok: true });
    expect(await verwachtWeigering(m.data.id, 'todo')).toContain('afgerond doel');
  }, TEST_TIMEOUT);

  it('geldt ook voor service_role', async () => {
    const id = await gehaald("now() - interval '2 days'");
    await verwachtWeigering(id, 'todo', adminDb() as unknown as TestUser['db']);
  }, TEST_TIMEOUT);

  it('MUST-ALLOW: een oude gehaalde mijlpaal blijft te bewerken', async () => {
    const id = await gehaald("now() - interval '2 days'");
    const voor = await stand(id);
    const { error } = await alice.db.from('milestones').update({ title: 'Typefout weg' }).eq('id', id);
    expect(error).toBeNull();
    // Opnieuw `done` sturen is geen overgang en hoort dus ook niet te weigeren.
    expect((await zet(id, 'done')).error).toBeNull();
    expect(await stand(id)).toEqual(voor);
  }, TEST_TIMEOUT);

  it('MUST-ALLOW: een open mijlpaal mag vallen en weer terugkomen', async () => {
    const id = await nieuw();
    expect((await zet(id, 'dropped')).error).toBeNull();
    expect((await zet(id, 'todo')).error).toBeNull();
    expect((await stand(id)).status).toBe('todo');
  }, TEST_TIMEOUT);
});
