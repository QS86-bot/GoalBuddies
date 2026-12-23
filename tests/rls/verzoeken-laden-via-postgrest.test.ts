import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

/**
 * De lijst met lidmaatschapsaanvragen laadt — QS8-1023 (regel 18, de naad).
 *
 * Hier draait `fetchOpenstaandeVerzoeken()`, de functie van `VerzoekenKaart`, zelf, met de gedeelde client vervangen
 * door die van de beheerder. De keten is dus scherm → PostgREST → `group_join_requests` (RLS) → de ingebedde
 * `profiles` (RLS), zonder een kopie van de selectie ertussen.
 *
 * ⚠️ **Waarom op deze naad en niet op de tabel.** `tests/rls/ontdekken.test.ts` las de aanvraag al als beheerder, maar
 *    met een eigen `select('id, user_id, bericht, status')`. Die toets was groen terwijl het scherm nooit één aanvraag
 *    heeft getoond: `group_join_requests` wijst twee keer naar `profiles` (`user_id` en `decided_by`), en de kale
 *    `profiles(display_name)` van het scherm weigerde PostgREST met PGRST201. Het onderdeel klopte, het geheel niet.
 *
 * ⚠️ **De naam volgt `profiles_select`, en die is hier niet verruimd.** Een aanvrager die al een andere groep met de
 *    beheerder deelt, komt met zijn naam door; een vreemde als `ontdek.onbekend_lid`. Beide staan hieronder, zodat
 *    deze toets ook rood wordt als iemand de embed op de verkeerde verwijzing zet (`decided_by` is bij een open
 *    aanvraag leeg, en dan krijgt ook de bekende aanvrager geen naam).
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 23-12-2026, lokale stack, 369 migraties):
 *
 *    1. De kale `profiles(display_name)` terug in `ontdekken.ts` → alle drie de gevallen rood: de functie werpt
 *       `ontdek.verzoeken_mislukt` (PGRST201).
 *    2. De embed op `profiles!group_join_requests_decided_by_fkey(display_name)` → alleen "met zijn naam" rood: de
 *       lijst laadt, maar de bekende aanvrager heet `Iemand`.
 */

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

let actief: TestUser | null = null;

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => {
    const wie = actief;
    if (wie === null) throw new Error('verzoeken-laden: geen actieve gebruiker');
    return wie.db;
  },
}));

async function als<T>(wie: TestUser, stap: () => Promise<T>): Promise<T> {
  const vorige = actief;
  actief = wie;
  try {
    return await stap();
  } finally {
    actief = vorige;
  }
}

const buddies = await import('../../src/modules/buddies');
const { t } = await import('../../src/shared/i18n');

interface Groep {
  readonly id: string;
  readonly code: string;
}

async function maakGroep(eigenaar: TestUser, naam: string): Promise<Groep> {
  const { data, error } = await eigenaar.db.rpc('create_group', { group_name: naam, zichtbaarheid: 'beschermd' });
  if (error) throw new Error(`groep ${naam} (HTTP): ${error.message}`);
  const gelezen = data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (gelezen.ok !== true || !gelezen.group) throw new Error(`groep ${naam} mislukte: ${JSON.stringify(data)}`);
  registreerGroep(gelezen.group.id);
  return { id: gelezen.group.id, code: gelezen.group.invite_code };
}

async function okRpc(wie: TestUser, naam: string, args: Record<string, unknown>): Promise<void> {
  const { data, error } = await wie.db.rpc(naam as never, args as never);
  if (error) throw new Error(`${naam} (HTTP): ${error.message}`);
  const gelezen = data as { ok?: boolean; reason?: string } | null;
  if (gelezen?.ok !== true) throw new Error(`${naam} mislukte: ${JSON.stringify(data)}`);
}

describe.runIf(rlsTestsConfigured)('de beheerder krijgt de lidmaatschapsaanvragen geladen (QS8-1023)', () => {
  let anna: TestUser; // beheerder van de vindbare groep
  let bekend: TestUser; // deelt al een andere groep met anna
  let vreemd: TestUser; // deelt niets met anna
  let vindbaar: Groep;
  let gedeeld: Groep;

  beforeAll(async () => {
    [anna, bekend, vreemd] = await Promise.all([
      createTestUser('vlaad-anna'),
      createTestUser('vlaad-bekend'),
      createTestUser('vlaad-vreemd'),
    ]);
    vindbaar = await maakGroep(anna, 'VLAAD vindbaar');
    gedeeld = await maakGroep(anna, 'VLAAD gedeeld');
    await okRpc(bekend, 'join_group_with_code', { code: gedeeld.code });

    const gezet = await anna.db
      .from('groups')
      .update({ categorie: 'fitness', omschrijving: 'VLAAD wij lopen samen.', voertaal: 'nl' })
      .eq('id', vindbaar.id);
    if (gezet.error) throw new Error(`kolommen zetten: ${gezet.error.message}`);
    await okRpc(anna, 'zet_groepsontdekbaarheid', { p_group_id: vindbaar.id, p_naar: true, p_bevestigd: true });

    await okRpc(bekend, 'vraag_lidmaatschap_aan', { p_group_id: vindbaar.id, p_bericht: 'VLAAD bekend' });
    await okRpc(vreemd, 'vraag_lidmaatschap_aan', { p_group_id: vindbaar.id, p_bericht: 'VLAAD vreemd' });
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    for (const groep of [vindbaar, gedeeld]) await adminDb().from('groups').delete().eq('id', groep.id);
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'laadt beide openstaande aanvragen zonder fout',
    async () => {
      const verzoeken = await als(anna, () => buddies.fetchOpenstaandeVerzoeken(vindbaar.id));
      expect(verzoeken.map((v) => v.userId).sort()).toEqual([bekend.id, vreemd.id].sort());
      expect(verzoeken.map((v) => v.bericht).sort()).toEqual(['VLAAD bekend', 'VLAAD vreemd']);
    },
    TEST_TIMEOUT,
  );

  it(
    'toont een aanvrager die al een groep met de beheerder deelt met zijn naam',
    async () => {
      const verzoeken = await als(anna, () => buddies.fetchOpenstaandeVerzoeken(vindbaar.id));
      expect(verzoeken.find((v) => v.userId === bekend.id)?.naam).toBe('Test vlaad-bekend');
    },
    TEST_TIMEOUT,
  );

  it(
    'toont een vreemde zonder naam, want profiles_select is niet verruimd',
    async () => {
      const verzoeken = await als(anna, () => buddies.fetchOpenstaandeVerzoeken(vindbaar.id));
      expect(verzoeken.find((v) => v.userId === vreemd.id)?.naam).toBe(t('ontdek.onbekend_lid'));
    },
    TEST_TIMEOUT,
  );
});
