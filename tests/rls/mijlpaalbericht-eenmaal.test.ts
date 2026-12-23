/**
 * Een mijlpaal wordt per groep hooguit één keer gemeld — QS8-986, migratie 0367.
 *
 * De belofte: wie een mijlpaal terugzet en opnieuw haalt, geeft zijn groep geen
 * tweede "Een lid heeft een mijlpaal gehaald". Een groep die het nooit zag (het
 * doel is pas later gekoppeld), ziet het nog één keer (besluit Quinten, V1 = a).
 * Wat bij de uitrol al gehaald was, geldt als gemeld (V2 = a).
 *
 * De test telt berichten en kijkt niet naar de tabel die het onthoudt: waar het
 * onthouden wordt is een onderdeel, het aantal berichten is de belofte.
 */
import { readFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  adminDb,
  createTestUser,
  doelsoort,
  koppelDoel,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 30_000;

const MIGRATIE = new URL(
  '../../supabase/migrations/0367_een_mijlpaal_wordt_per_groep_hooguit_een_keer_gemeld.sql',
  import.meta.url,
);

const psqlKan =
  doelsoort === 'lokaal' && stackBeschikbaarOfFaal('select 1;', import.meta.url);

let alice: TestUser;
let bob: TestUser;
let volgorde = 0;

async function nieuweGroep(): Promise<string> {
  const { data, error } = await alice.db.rpc('create_group', { group_name: 'Mijlpaalgroep' });
  const uit = data as { ok?: boolean; group?: { id: string; invite_code: string } } | null;
  if (error || uit?.ok !== true || !uit.group) throw new Error(`groep: ${error?.message ?? 'geweigerd'}`);
  const mee = await bob.db.rpc('join_group_with_code', { code: uit.group.invite_code });
  if (mee.error) throw new Error(`meedoen: ${mee.error.message}`);
  return uit.group.id;
}

async function nieuweMijlpaal(): Promise<{ doel: string; mijlpaal: string }> {
  const doel = await alice.db
    .from('goals')
    .insert({
      owner_id: alice.id,
      title: 'Mijlpaaldoel',
      target_date: new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10),
    })
    .select('id')
    .single();
  if (doel.error) throw new Error(`doel: ${doel.error.message}`);
  volgorde += 1;
  const mijlpaal = await alice.db
    .from('milestones')
    .insert({ goal_id: doel.data.id, title: 'Stap', order_index: volgorde })
    .select('id')
    .single();
  if (mijlpaal.error) throw new Error(`mijlpaal: ${mijlpaal.error.message}`);
  return { doel: doel.data.id, mijlpaal: mijlpaal.data.id };
}

async function koppel(doel: string, groep: string): Promise<void> {
  const { error } = await koppelDoel(alice.db, { goal_id: doel, group_id: groep });
  if (error) throw new Error(`koppelen: ${error.message}`);
}

async function zet(mijlpaal: string, status: 'todo' | 'done' | 'dropped'): Promise<void> {
  const { data, error } = await alice.db
    .from('milestones')
    .update({ status })
    .eq('id', mijlpaal)
    .select('status');
  if (error || data?.[0]?.status !== status) throw new Error(`${status}: ${error?.message ?? 'geen rij'}`);
}

/** Wat een groepslid ziet: bob leest onder zijn eigen JWT. */
async function berichten(groep: string): Promise<number> {
  const { data, error } = await bob.db
    .from('chat_messages')
    .select('id')
    .eq('group_id', groep)
    .eq('system_event', 'milestone_done');
  if (error) throw new Error(`lezen: ${error.message}`);
  return data.length;
}

describe.skipIf(!rlsTestsConfigured)('een mijlpaal wordt per groep één keer gemeld', () => {
  beforeAll(async () => {
    [alice, bob] = await Promise.all([createTestUser('mm-alice'), createTestUser('mm-bob')]);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'geeft na terugzetten en opnieuw halen geen tweede bericht',
    async () => {
      const groep = await nieuweGroep();
      const { doel, mijlpaal } = await nieuweMijlpaal();
      await koppel(doel, groep);

      await zet(mijlpaal, 'done');
      expect(await berichten(groep)).toBe(1);
      await zet(mijlpaal, 'todo');
      await zet(mijlpaal, 'done');

      expect(await berichten(groep)).toBe(1);
    },
    TEST_TIMEOUT,
  );

  it(
    'meldt een tweede mijlpaal van hetzelfde doel gewoon',
    async () => {
      const groep = await nieuweGroep();
      const eerste = await nieuweMijlpaal();
      await koppel(eerste.doel, groep);
      volgorde += 1;
      const tweede = await alice.db
        .from('milestones')
        .insert({ goal_id: eerste.doel, title: 'Nog een', order_index: volgorde })
        .select('id')
        .single();
      if (tweede.error) throw new Error(tweede.error.message);

      await zet(eerste.mijlpaal, 'done');
      await zet(tweede.data.id, 'done');

      expect(await berichten(groep)).toBe(2);
    },
    TEST_TIMEOUT,
  );

  it(
    'meldt het een later gekoppelde groep één keer, en de eerste niet opnieuw',
    async () => {
      const eerste = await nieuweGroep();
      const later = await nieuweGroep();
      const { doel, mijlpaal } = await nieuweMijlpaal();
      await koppel(doel, eerste);
      await zet(mijlpaal, 'done');
      await koppel(doel, later);

      for (let keer = 0; keer < 2; keer += 1) {
        await zet(mijlpaal, 'todo');
        await zet(mijlpaal, 'done');
      }

      expect(await berichten(eerste)).toBe(1);
      expect(await berichten(later)).toBe(1);
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een client niet lezen, schrijven of wissen wat er al gemeld is',
    async () => {
      const groep = await nieuweGroep();
      const { doel, mijlpaal } = await nieuweMijlpaal();
      await koppel(doel, groep);
      await zet(mijlpaal, 'done');
      // De tegenproef: de rij is er, dus een weigering hieronder is geen lege tabel.
      const admin = await adminDb()
        .from('milestone_announcements' as never)
        .select('group_id')
        .eq('milestone_id', mijlpaal);
      expect(admin.data).toHaveLength(1);

      for (const wie of [alice, bob]) {
        const tabel = () => wie.db.from('milestone_announcements' as never);
        const lezen = await tabel().select('group_id');
        const schrijven = await tabel().insert({ milestone_id: mijlpaal, group_id: groep } as never);
        const wissen = await tabel().delete().eq('milestone_id', mijlpaal);
        for (const antwoord of [lezen, schrijven, wissen]) {
          expect(antwoord.error?.code).toBe('42501');
        }
      }
    },
    TEST_TIMEOUT,
  );

  it.skipIf(!psqlKan)(
    'rekent wat bij de uitrol al gehaald was als gemeld',
    async () => {
      const groep = await nieuweGroep();
      const { doel, mijlpaal } = await nieuweMijlpaal();
      // Gehaald vóór er iets onthouden werd: eerst gehaald, dan pas de stap uit
      // de migratie over de bestaande voorraad.
      await koppel(doel, groep);
      await zet(mijlpaal, 'done');
      await adminDb()
        .from('milestone_announcements' as never)
        .delete()
        .eq('milestone_id', mijlpaal);

      const vullen = /^insert into public\.milestone_announcements[\s\S]*?;$/m.exec(
        readFileSync(MIGRATIE, 'utf8'),
      );
      if (vullen === null) throw new Error('de vulstap staat niet meer in 0367');
      psqlMetInvoer(vullen[0]);

      await zet(mijlpaal, 'todo');
      await zet(mijlpaal, 'done');
      expect(await berichten(groep)).toBe(1);
    },
    TEST_TIMEOUT,
  );
});
