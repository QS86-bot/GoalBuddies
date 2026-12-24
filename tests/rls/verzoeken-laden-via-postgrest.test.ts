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
 * ⚠️ **Sinds QS8-1028 (migratie 0425) komt de naam uit `aanvragers_van_groep()`**, niet meer uit een embed op
 *    `profiles`. Een aanvrager die al een groep met de beheerder deelt én een vreemde krijgen dus allebei hun naam;
 *    `profiles_select` is daarvoor niet verruimd. De grenzen van die functie staan in
 *    `tests/rls/naam-van-een-aanvrager.test.ts`; hier staat de keten vanaf de schermfunctie.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 23-12-2026, lokale stack, 369 migraties):
 *
 *    1. De kale `profiles(display_name)` terug in `ontdekken.ts` → alle drie de gevallen rood: de functie werpt
 *       `ontdek.verzoeken_mislukt` (PGRST201).
 *    2. (QS8-1028, 📏 23-12-2026, 422 migraties) De RPC-naam in `namenVanAanvragers()` verkeerd gespeld → beide
 *       naamgevallen rood (de lijst laadt, iedereen heet `Iemand`), de eerste toets blijft groen.
 */

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

let actief: TestUser | null = null;

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => {
    const wie = actief;
    if (wie === null) throw new Error('verzoeken-laden: geen actieve gebruiker');
    // ⚠️ De testclient draagt het JWT als header en heeft geen sessie; `fetchMijnOpenAanvragen()` leest de id uit
    //    `auth.getSession()`. Alleen die ene aanroep wordt hier ingevuld, de rest is de echte client.
    const sessie = { data: { session: { user: { id: wie.id } } }, error: null };
    return new Proxy(wie.db, {
      get: (doel, sleutel) =>
        sleutel === 'auth' ? { getSession: () => Promise.resolve(sessie) } : Reflect.get(doel, sleutel),
    });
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
    'toont ook een vreemde met zijn naam, via aanvragers_van_groep() (QS8-1028)',
    async () => {
      const verzoeken = await als(anna, () => buddies.fetchOpenstaandeVerzoeken(vindbaar.id));
      expect(verzoeken.find((v) => v.userId === vreemd.id)?.naam).toBe('Test vlaad-vreemd');
      expect(verzoeken.map((v) => v.naam)).not.toContain(t('ontdek.onbekend_lid'));
    },
    TEST_TIMEOUT,
  );

  it(
    'mijn open aanvragen: de aanvrager ziet zijn groep, de beheerder niet die van anderen (QS8-1028)',
    async () => {
      // ⚠️ Zonder `.eq('user_id', mij)` in `fetchMijnOpenAanvragen()` krijgt anna hier de twee aanvragen bij haar groep
      //    terug: `group_join_requests_select` laat een beheerder ze lezen. 📏 Met de hand weggehaald → deze toets rood.
      expect(await als(vreemd, () => buddies.fetchMijnOpenAanvragen())).toEqual([vindbaar.id]);
      expect(await als(anna, () => buddies.fetchMijnOpenAanvragen())).toEqual([]);
    },
    TEST_TIMEOUT,
  );
});
