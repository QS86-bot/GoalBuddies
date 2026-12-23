import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MELDINGSRUST, STANDAARD_MELDINGSRUST } from '../../src/modules/notifications/regels';

import {
  adminDb,
  createTestUser,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';

/**
 * Meldingsrust — QS8-933, migratie 0379.
 *
 * ⚠️ **De toets waarvoor dit bestand bestaat is dat een groepsgenoot de kolom niet leest,
 *    ook niet met één API-verzoek** (domeinregel 7: hoe iemand groepsnieuws wil, zegt iets
 *    over die persoon). RLS kan geen kolommen beperken; de kolomgrant van 0089 houdt het dicht.
 *    Rood gemaakt met de hand: `grant select (meldingsrust) on public.profiles to
 *    authenticated;` in 0367 -> "laat een groepsgenoot de kolom niet lezen" en "…ook niet met
 *    een ster" vallen om.
 *
 * ⚠️ **De tweede belofte is dat de bestaande stand niet verandert:** een profiel dat niets
 *    koos, staat op `direct`. Rood gemaakt met de hand: `default 'samenvatting'` in 0367 ->
 *    "geeft een nieuw profiel direct" valt om.
 *
 * ⚠️ **De derde is de naad tussen TypeScript en database:** `MELDINGSRUST` is een kopie van de
 *    CHECK `profiles_meldingsrust_bekend`, en de test legt ze in beide richtingen naast elkaar.
 *    Rood gemaakt met de hand: een derde waarde alleen in de TS-lijst, of alleen in de CHECK.
 */

const SETUP_TIMEOUT = 120_000;
const TEST_TIMEOUT = 30_000;

interface Fixture {
  anna: TestUser;
  /** Zit met Anna in één groep en mag haar keuze dus níét lezen. */
  bram: TestUser;
  groepId: string;
}

let f: Fixture;

describe.skipIf(!rlsTestsConfigured)('meldingsrust', () => {
  beforeAll(async () => {
    const anna = await createTestUser('rust-anna');
    const bram = await createTestUser('rust-bram');

    const groep = await anna.db.rpc('create_group', { group_name: 'Rust' });
    const gelezen = groep.data as unknown as {
      ok?: boolean;
      group?: { id: string; invite_code: string };
    };
    if (gelezen.ok !== true || !gelezen.group) throw new Error('groep aanmaken mislukte');

    const mee = await bram.db.rpc('join_group_with_code', { code: gelezen.group.invite_code });
    if ((mee.data as unknown as { ok?: boolean }).ok !== true) throw new Error('meedoen mislukte');

    f = { anna, bram, groepId: gelezen.group.id };
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await adminDb().from('groups').delete().eq('id', f.groepId);
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'laat precies de waarden toe die de app kent',
    async () => {
      const { data, error } = await adminDb().rpc('check_waarden', {
        p_tabel: 'profiles',
        p_constraint: 'profiles_meldingsrust_bekend',
      });

      expect(error).toBeNull();
      const inDeDatabase = [...(data ?? [])].sort();
      expect(inDeDatabase.length, 'de constraint geeft geen waarden terug').toBeGreaterThan(0);
      expect(inDeDatabase).toEqual([...MELDINGSRUST].sort());
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft een nieuw profiel direct, en dat is de standaard van de app',
    async () => {
      const uit = await f.anna.db.from('mijn_profiel').select('meldingsrust').single();

      expect(uit.error).toBeNull();
      expect((uit.data as { meldingsrust?: string } | null)?.meldingsrust).toBe('direct');
      expect(STANDAARD_MELDINGSRUST).toBe('direct');
    },
    TEST_TIMEOUT,
  );

  it(
    'laat de eigenaar de keuze schrijven en weer terugzetten',
    async () => {
      const zet = await f.anna.db
        .from('profiles')
        .update({ meldingsrust: 'samenvatting' } as never)
        .eq('id', f.anna.id);
      expect(zet.error, `schrijven: ${zet.error?.message}`).toBeNull();

      const na = await f.anna.db.from('mijn_profiel').select('meldingsrust').single();
      expect((na.data as { meldingsrust?: string } | null)?.meldingsrust).toBe('samenvatting');

      const terug = await f.anna.db
        .from('profiles')
        .update({ meldingsrust: 'direct' } as never)
        .eq('id', f.anna.id);
      expect(terug.error).toBeNull();
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert een onbekende waarde en een lege waarde',
    async () => {
      for (const waarde of ['vaak', '', 'DIRECT', null]) {
        const uit = await f.anna.db
          .from('profiles')
          .update({ meldingsrust: waarde } as never)
          .eq('id', f.anna.id);
        expect(uit.error, `"${String(waarde)}" werd geaccepteerd`).not.toBeNull();
      }
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een groepsgenoot de keuze van een ander niet schrijven',
    async () => {
      await f.bram.db
        .from('profiles')
        .update({ meldingsrust: 'samenvatting' } as never)
        .eq('id', f.anna.id);

      const na = await adminDb().from('profiles').select('meldingsrust').eq('id', f.anna.id).single();
      expect(
        (na.data as { meldingsrust?: string } | null)?.meldingsrust,
        'Bram schreef in het profiel van Anna',
      ).toBe('direct');
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een groepsgenoot de kolom niet lezen',
    async () => {
      const uit = await f.bram.db.from('profiles').select('meldingsrust').eq('id', f.anna.id);

      expect(uit.error?.code, 'een groepsgenoot kreeg de keuze gewoon terug').toBe('42501');
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een groepsgenoot de kolom ook niet lezen met een ster',
    async () => {
      const uit = await f.bram.db.from('profiles').select('*').eq('id', f.anna.id);

      expect(uit.error?.code).toBe('42501');
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft een groepsgenoot via mijn_profiel alleen zijn eigen rij',
    async () => {
      const uit = await f.bram.db
        .from('mijn_profiel')
        .select('id, meldingsrust')
        .eq('id', f.anna.id);

      expect(uit.error).toBeNull();
      expect(uit.data ?? [], 'Bram leest het profiel van Anna via de view').toEqual([]);
    },
    TEST_TIMEOUT,
  );
});
