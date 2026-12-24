import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  adminDb,
  anonDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';

/**
 * Een beheerder ziet de naam van een onbekende aanvrager — QS8-1028, migratie 0425 (regel 18, de naad).
 *
 * Besluit Quinten 23-12-2026 (optie A): alleen zolang de aanvraag `pending` is, alleen voor een actieve beheerder, en via
 * `aanvragers_van_groep()` die alleen `request_id` en `display_name` teruggeeft. Elke toets loopt met een echt JWT door de
 * echte PostgREST naar de functie, dus de rol, de grant en de toets in het functielichaam doen allemaal mee.
 *
 * ⚠️ **"Vreemd" is de kern van het geval.** De aanvrager deelt geen enkele groep met de beheerder, dus `profiles_select`
 *    geeft zijn naam niet; elke naam die hier doorkomt, komt door de functie. De laatste toets legt dat vast: dezelfde
 *    beheerder leest het profiel rechtstreeks en krijgt niets.
 *
 * ⚠️ **Een ingetrokken aanvraag bestaat niet**: `group_join_requests_delete` is `using (false)` (0144). De twee
 *    uitgangen zijn `accepted` en `declined`, en allebei staan ze hieronder.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd** (📏 23-12-2026, lokale stack, 422 migraties), één mutatie per
 *    grendel, op de database zelf en daarna hersteld (12 groen):
 *
 *    1. `and r.status = 'pending'` weg → "na een besluit" en "must-allow" rood (de lijst is niet meer alleen de open
 *       aanvraag); de rest groen.
 *    2. `and is_group_admin(p_group_id)` weg → "een gewoon lid", "een aanvrager", "een niet-lid" en "een uitgezette
 *       beheerder" rood; de rest groen.
 *    3. `p.avatar_url` als derde kolom in `returns table` → "geen andere kolommen" en "must-allow" rood.
 *    4. `grant execute … to anon` erbij → alleen "anon" rood.
 *    5. `and not blokkade_met_groep(…)` weg → "blokkeert" en "must-allow" rood.
 */

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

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

async function maakVindbaar(beheerder: TestUser, groep: Groep): Promise<void> {
  const gezet = await beheerder.db
    .from('groups')
    .update({ categorie: 'fitness', omschrijving: 'NAAMA wij lopen samen.', voertaal: 'nl' })
    .eq('id', groep.id);
  if (gezet.error) throw new Error(`kolommen zetten: ${gezet.error.message}`);
  await okRpc(beheerder, 'zet_groepsontdekbaarheid', { p_group_id: groep.id, p_naar: true, p_bevestigd: true });
}

type Rij = Record<string, unknown>;

/** De ene aanroep die elk geval hieronder doet: echt JWT, echte PostgREST. */
async function namen(db: TestUser['db'], groupId: string): Promise<{ rijen: Rij[]; fout: string | null }> {
  const { data, error } = await db.rpc('aanvragers_van_groep' as never, { p_group_id: groupId } as never);
  return { rijen: (data as Rij[] | null) ?? [], fout: error ? (error.code ?? error.message) : null };
}

async function aanvraagVan(wie: TestUser, groupId: string): Promise<string> {
  const { data, error } = await adminDb()
    .from('group_join_requests')
    .select('id')
    .eq('group_id', groupId)
    .eq('user_id', wie.id)
    .single();
  if (error || !data) throw new Error(`aanvraag van ${wie.id}: ${error?.message ?? 'niet gevonden'}`);
  return (data as { id: string }).id;
}

describe.runIf(rlsTestsConfigured)('aanvragers_van_groep: de naam van een onbekende aanvrager (QS8-1028)', () => {
  let anna: TestUser; // beheerder van de vindbare groep
  let bram: TestUser; // tweede beheerder, wordt uitgezet
  let lid: TestUser; // gewoon lid van de vindbare groep
  let buiten: TestUser; // niet-lid, beheert een eigen vindbare groep
  let vreemd: TestUser; // vraagt aan en blijft open
  let blokker: TestUser; // vraagt aan en blokkeert daarna de beheerder
  let aangenomen: TestUser; // vraagt aan, wordt aangenomen
  let afgewezen: TestUser; // vraagt aan, wordt afgewezen
  let vindbaar: Groep;
  let andere: Groep;
  let vreemdAanvraag: string;

  beforeAll(async () => {
    [anna, bram, lid, buiten, vreemd, aangenomen, afgewezen, blokker] = await Promise.all([
      createTestUser('naama-anna'),
      createTestUser('naama-bram'),
      createTestUser('naama-lid'),
      createTestUser('naama-buiten'),
      createTestUser('naama-vreemd'),
      createTestUser('naama-aangenomen'),
      createTestUser('naama-afgewezen'),
      createTestUser('naama-blokker'),
    ]);
    vindbaar = await maakGroep(anna, 'NAAMA vindbaar');
    andere = await maakGroep(buiten, 'NAAMA andere');
    await okRpc(lid, 'join_group_with_code', { code: vindbaar.code });
    await okRpc(bram, 'join_group_with_code', { code: vindbaar.code });
    const rol = await adminDb()
      .from('group_members')
      .update({ role: 'admin' })
      .eq('group_id', vindbaar.id)
      .eq('user_id', bram.id);
    if (rol.error) throw new Error(`bram beheerder maken: ${rol.error.message}`);

    await maakVindbaar(anna, vindbaar);
    await maakVindbaar(buiten, andere);

    for (const wie of [vreemd, aangenomen, afgewezen, blokker]) {
      await okRpc(wie, 'vraag_lidmaatschap_aan', { p_group_id: vindbaar.id, p_bericht: `NAAMA ${wie.id.slice(0, 4)}` });
    }
    // Ook bij de andere groep, zodat "een beheerder van een andere groep" iets te zien heeft in zíjn groep.
    await okRpc(vreemd, 'vraag_lidmaatschap_aan', { p_group_id: andere.id, p_bericht: 'NAAMA andere' });

    vreemdAanvraag = await aanvraagVan(vreemd, vindbaar.id);
    const blok = await blokker.db.rpc('blokkeer' as never, { p_user: anna.id } as never);
    if (blok.error || (blok.data as { ok?: boolean } | null)?.ok !== true) {
      throw new Error(`blokkeer: ${blok.error?.message ?? JSON.stringify(blok.data)}`);
    }
    await okRpc(anna, 'beslis_lidmaatschapsverzoek', {
      p_request_id: await aanvraagVan(aangenomen, vindbaar.id),
      p_naar: 'accepted',
    });
    await okRpc(anna, 'beslis_lidmaatschapsverzoek', {
      p_request_id: await aanvraagVan(afgewezen, vindbaar.id),
      p_naar: 'declined',
    });

    const uit = await adminDb()
      .from('group_members')
      .update({ status: 'inactive' })
      .eq('group_id', vindbaar.id)
      .eq('user_id', bram.id);
    if (uit.error) throw new Error(`bram uitzetten: ${uit.error.message}`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    for (const groep of [vindbaar, andere]) await adminDb().from('groups').delete().eq('id', groep.id);
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'must-allow: een actieve beheerder ziet de naam van de vreemde aanvrager',
    async () => {
      const { rijen, fout } = await namen(anna.db, vindbaar.id);
      expect(fout).toBeNull();
      expect(rijen).toEqual([{ request_id: vreemdAanvraag, display_name: 'Test naama-vreemd' }]);
    },
    TEST_TIMEOUT,
  );

  it(
    'geen andere kolommen: alleen request_id en display_name',
    async () => {
      const { rijen } = await namen(anna.db, vindbaar.id);
      expect(rijen.length).toBeGreaterThan(0);
      for (const rij of rijen) expect(Object.keys(rij).sort()).toEqual(['display_name', 'request_id']);
    },
    TEST_TIMEOUT,
  );

  it(
    'na een besluit geen naam meer: aangenomen en afgewezen staan er niet in',
    async () => {
      const { rijen } = await namen(anna.db, vindbaar.id);
      const ids = rijen.map((r) => r.request_id);
      expect(ids).not.toContain(await aanvraagVan(aangenomen, vindbaar.id));
      expect(ids).not.toContain(await aanvraagVan(afgewezen, vindbaar.id));
      expect(rijen.map((r) => r.display_name)).not.toContain('Test naama-afgewezen');
      expect(rijen.map((r) => r.display_name)).not.toContain('Test naama-aangenomen');
    },
    TEST_TIMEOUT,
  );

  it(
    'een aanvrager die de beheerder blokkeert, verdwijnt uit de lijst (security-review)',
    async () => {
      const { rijen } = await namen(anna.db, vindbaar.id);
      expect(rijen.map((r) => r.request_id)).not.toContain(await aanvraagVan(blokker, vindbaar.id));
      expect(rijen.map((r) => r.display_name)).not.toContain('Test naama-blokker');
    },
    TEST_TIMEOUT,
  );

  it(
    'een gewoon lid ziet niets',
    async () => {
      expect(await namen(lid.db, vindbaar.id)).toEqual({ rijen: [], fout: null });
    },
    TEST_TIMEOUT,
  );

  it(
    'een aanvrager ziet niets, ook zijn eigen naam niet',
    async () => {
      expect(await namen(vreemd.db, vindbaar.id)).toEqual({ rijen: [], fout: null });
    },
    TEST_TIMEOUT,
  );

  it(
    'een niet-lid, zelf beheerder van een andere groep, ziet niets van deze groep',
    async () => {
      expect(await namen(buiten.db, vindbaar.id)).toEqual({ rijen: [], fout: null });
      // En in zijn eigen groep wel, zodat de nul hierboven niet aan een kapotte opzet ligt.
      const eigen = await namen(buiten.db, andere.id);
      expect(eigen.rijen.map((r) => r.display_name)).toEqual(['Test naama-vreemd']);
    },
    TEST_TIMEOUT,
  );

  it(
    'een uitgezette beheerder ziet niets',
    async () => {
      expect(await namen(bram.db, vindbaar.id)).toEqual({ rijen: [], fout: null });
    },
    TEST_TIMEOUT,
  );

  it(
    'anon mag de functie niet uitvoeren',
    async () => {
      const { data, error } = await anonDb().rpc('aanvragers_van_groep' as never, { p_group_id: vindbaar.id } as never);
      expect(error).not.toBeNull();
      expect(data).toBeNull();
    },
    TEST_TIMEOUT,
  );

  it(
    'profiles blijft dicht: dezelfde beheerder leest het profiel van de vreemde rechtstreeks niet',
    async () => {
      const { data, error } = await anna.db.from('profiles').select('id, display_name').eq('id', vreemd.id);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    },
    TEST_TIMEOUT,
  );
});

/**
 * Intrekken — QS8-1028, besluit Quinten 23-12-2026, migratie 0429: "zijn naam verdwijnt dan meteen bij de beheerder".
 *
 * ⚠️ **Met de hand gebroken** (📏 23-12-2026, lokale stack), één mutatie per grendel, daarna hersteld:
 *    A. `and user_id = (select auth.uid())` weg in `trek_lidmaatschapsaanvraag_in()` → "een ander kan hem niet intrekken" rood.
 *    B. `and status = 'pending'` weg → "een beslist verzoek trek je niet meer in" rood.
 *    C. `grant execute … to anon` erbij → "anon" rood. 📏 Eerst bleef hij groen: de toets vroeg alleen "een fout", en
 *       de `Niet ingelogd` in de functie gaf die ook. Nu vraagt hij 42501 (geen recht) en niet P0001.
 *    D. `bericht = null` weg → "het bericht" rood: de beheerder leest het dan met één select terug, terwijl de
 *       aanvrager vooraf leest dat het weg is (bevinding security-review).
 *    E. intrekken als `delete` in plaats van een status → "dagrem" rood (tien keer aanvragen en intrekken telt dan niet),
 *       en "must-allow" en "het bericht" ook, want de rij is dan weg.
 */
describe.runIf(rlsTestsConfigured)('trek_lidmaatschapsaanvraag_in: de naam verdwijnt meteen (QS8-1028)', () => {
  let beheer: TestUser;
  let aanvrager: TestUser;
  let ander: TestUser;
  let afgewezen: TestUser;
  let groep: Groep;

  beforeAll(async () => {
    [beheer, aanvrager, ander, afgewezen] = await Promise.all([
      createTestUser('intrek-beheer'),
      createTestUser('intrek-aanvrager'),
      createTestUser('intrek-ander'),
      createTestUser('intrek-afgewezen'),
    ]);
    groep = await maakGroep(beheer, 'INTREK vindbaar');
    await maakVindbaar(beheer, groep);
    for (const wie of [aanvrager, afgewezen]) {
      await okRpc(wie, 'vraag_lidmaatschap_aan', { p_group_id: groep.id, p_bericht: 'INTREK hallo' });
    }
    await okRpc(beheer, 'beslis_lidmaatschapsverzoek', {
      p_request_id: await aanvraagVan(afgewezen, groep.id),
      p_naar: 'declined',
    });
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await adminDb().from('groups').delete().eq('id', groep.id);
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  const trekIn = async (wie: TestUser['db']) => {
    const { data, error } = await wie.rpc('trek_lidmaatschapsaanvraag_in' as never, { p_group_id: groep.id } as never);
    return { data: data as { ok?: boolean; reason?: string } | null, fout: error?.code ?? null };
  };
  const status = async (wie: TestUser) =>
    ((await adminDb().from('group_join_requests').select('status').eq('id', await aanvraagVan(wie, groep.id)).single())
      .data as { status: string } | null)?.status;

  it(
    'anon mag de functie niet uitvoeren',
    async () => {
      // ⚠️ De code en niet "een fout": de functie werpt zelf ook `Niet ingelogd` (P0001) zonder `auth.uid()`. Zonder
      //    deze code bleef de toets groen met een grant aan anon, want dan nam de tweede grendel het over.
      expect((await trekIn(anonDb())).fout).toBe('42501');
    },
    TEST_TIMEOUT,
  );

  it(
    'een ander kan hem niet intrekken, ook de beheerder niet',
    async () => {
      expect((await trekIn(ander.db)).data).toEqual({ ok: false, reason: 'not_pending' });
      expect((await trekIn(beheer.db)).data).toEqual({ ok: false, reason: 'not_pending' });
      expect(await status(aanvrager)).toBe('pending');
      expect((await namen(beheer.db, groep.id)).rijen.map((r) => r.display_name)).toEqual(['Test intrek-aanvrager']);
    },
    TEST_TIMEOUT,
  );

  it(
    'een beslist verzoek trek je niet meer in',
    async () => {
      expect((await trekIn(afgewezen.db)).data).toEqual({ ok: false, reason: 'not_pending' });
      expect(await status(afgewezen)).toBe('declined');
    },
    TEST_TIMEOUT,
  );

  it(
    'must-allow: de aanvrager trekt in, en de beheerder ziet zijn naam meteen niet meer',
    async () => {
      expect((await trekIn(aanvrager.db)).data).toEqual({ ok: true });
      expect(await status(aanvrager)).toBe('withdrawn');
      expect(await namen(beheer.db, groep.id)).toEqual({ rijen: [], fout: null });
      // En aannemen kan ook niet meer.
      const { data } = await beheer.db.rpc('beslis_lidmaatschapsverzoek' as never, {
        p_request_id: await aanvraagVan(aanvrager, groep.id),
        p_naar: 'accepted',
      } as never);
      expect(data).toEqual({ ok: false, reason: 'already_decided' });
      // Twee keer intrekken: niets meer open.
      expect((await trekIn(aanvrager.db)).data).toEqual({ ok: false, reason: 'not_pending' });
    },
    TEST_TIMEOUT,
  );

  it(
    'het bericht: de beheerder leest het na intrekken ook buiten de app om niet meer',
    async () => {
      const { data, error } = await beheer.db
        .from('group_join_requests')
        .select('bericht, status')
        .eq('id', await aanvraagVan(aanvrager, groep.id));
      expect(error).toBeNull();
      expect(data).toEqual([{ bericht: null, status: 'withdrawn' }]);
    },
    TEST_TIMEOUT,
  );

  it(
    'dagrem: aanvragen en intrekken telt elke keer mee',
    async () => {
      const lus = await createTestUser('intrek-lus');
      for (let i = 0; i < 10; i++) {
        await okRpc(lus, 'vraag_lidmaatschap_aan', { p_group_id: groep.id, p_bericht: null });
        expect((await trekIn(lus.db)).data).toEqual({ ok: true });
      }
      const { data } = await lus.db.rpc('vraag_lidmaatschap_aan' as never, {
        p_group_id: groep.id,
        p_bericht: null,
      } as never);
      expect(data).toEqual({ ok: false, reason: 'rate_limited' });
    },
    SETUP_TIMEOUT,
  );
});
