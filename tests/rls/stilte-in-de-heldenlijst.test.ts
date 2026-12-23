import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  adminDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql } from './psql-stack';

/**
 * QS8-989 (migratie 0419): in een open groep toont `groep_helden()` de trigger `stilte` (drie dagen niets gedaan)
 * alleen nog van een lid dat ja zei op "meer laten zien". `mijlpaal` blijft voor iedereen zoals hij was.
 *
 * ⚠️⚠️ **De naad is niet "staat de stilte erin" maar "is hij af te leiden".** Een lid zonder ja wiens nieuwste
 *    verschijning `stilte` is en dat dan uit de lijst wégvalt, verraadt die stilte — `mijlpaal` wordt bij elke
 *    weekafsluiting geschreven. Daarom toetst het eerste geval dat de groep dan zijn ouder mijlpaal krijgt, en het
 *    tweede dat `totaal` niet meetelt wat er niet staat. Een filter ná `distinct on` maakt het eerste rood.
 *
 * Elke kijker is een echte JWT via PostgREST; de opstelling (verschijningen, de vlag `ooit_vindbaar`) gaat via
 * service_role of psql, omdat geen client die mag schrijven (0264, 0370).
 */

const TEST_TIMEOUT = 30_000;

interface Groep {
  id: string;
  code: string;
}

interface Heldenrij {
  user_id: string;
  hero_key: string;
  trigger: string;
  totaal: number;
}

async function maakGroep(eigenaar: TestUser, naam: string): Promise<Groep> {
  const { data, error } = await eigenaar.db.rpc('create_group', { group_name: naam, zichtbaarheid: 'open' });
  if (error) throw new Error(`groep ${naam} (HTTP): ${error.message}`);
  const gelezen = data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (gelezen.ok !== true || !gelezen.group) throw new Error(`groep ${naam} mislukte: ${JSON.stringify(data)}`);
  registreerGroep(gelezen.group.id);
  return { id: gelezen.group.id, code: gelezen.group.invite_code };
}

async function laatMeedoen(wie: TestUser, groep: Groep): Promise<void> {
  const { data, error } = await wie.db.rpc('join_group_with_code', { code: groep.code });
  if (error) throw new Error(`meedoen (HTTP): ${error.message}`);
  if ((data as { ok?: boolean }).ok !== true) throw new Error(`meedoen mislukte: ${JSON.stringify(data)}`);
}

/** Het antwoord van het lid zelf, met zijn eigen JWT — zoals de app het vraagt. */
async function antwoord(wie: TestUser, groep: Groep, a: 'ja' | 'nee'): Promise<void> {
  // Een losse client, zelfde vorm als de andere toestemmingstests (`tests/rls/groep-deze-week.test.ts`).
  const { data, error } = await (wie.db as SupabaseClient).rpc('zet_groepstoestemming', {
    p_group_id: groep.id,
    p_antwoord: a,
    p_tekstversie: 1,
  });
  if (error) throw new Error(`toestemming (HTTP): ${error.message}`);
  if ((data as { ok?: boolean }).ok !== true) throw new Error(`toestemming mislukte: ${JSON.stringify(data)}`);
}

async function noteer(wie: TestUser, trigger: 'stilte' | 'mijlpaal', dagenGeleden: number): Promise<void> {
  const held = trigger === 'stilte' ? 'lucerna' : 'strix';
  const wanneer = new Date(Date.now() - dagenGeleden * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await adminDb()
    .from('hero_appearances')
    .insert({ user_id: wie.id, hero_key: held, trigger, shown_at: wanneer });
  if (error) throw new Error(`verschijning: ${error.message}`);
}

async function helden(kijker: TestUser, groep: Groep): Promise<readonly Heldenrij[]> {
  const { data, error } = await kijker.db.rpc('groep_helden', { p_group_id: groep.id });
  if (error) throw new Error(`groep_helden: ${error.message}`);
  return (data ?? []) as unknown as readonly Heldenrij[];
}

const rijVan = (rijen: readonly Heldenrij[], id: string) => rijen.find((r) => r.user_id === id);

describe.skipIf(!rlsTestsConfigured)('groep_helden() — stilte alleen met een ja (QS8-989)', () => {
  /** Kijker in alle groepen. */
  let anna: TestUser;
  /** Geen antwoord. Stilte van gisteren, mijlpaal van vijf dagen terug. */
  let bram: TestUser;
  /** Geen antwoord. Alleen stilte. */
  let cor: TestUser;
  /** Ja. Alleen stilte. */
  let dirk: TestUser;
  /** Nee. Alleen stilte. */
  let eva: TestUser;
  /** Eerst ja, daarna nee. Alleen stilte. */
  let frida: TestUser;
  /** Ja, en blokkeert Anna. Alleen stilte. */
  let gerrit: TestUser;
  /** Ja, en wordt door Anna geblokkeerd. Alleen stilte. */
  let henk: TestUser;

  let open: Groep;

  beforeAll(async () => {
    anna = await createTestUser('stilteja-anna');
    bram = await createTestUser('stilteja-bram');
    cor = await createTestUser('stilteja-cor');
    dirk = await createTestUser('stilteja-dirk');
    eva = await createTestUser('stilteja-eva');
    frida = await createTestUser('stilteja-frida');
    gerrit = await createTestUser('stilteja-gerrit');
    henk = await createTestUser('stilteja-henk');

    open = await maakGroep(anna, 'Stilte-open');
    for (const wie of [bram, cor, dirk, eva, frida, gerrit, henk]) await laatMeedoen(wie, open);

    await antwoord(dirk, open, 'ja');
    await antwoord(eva, open, 'nee');
    await antwoord(frida, open, 'ja');
    await antwoord(frida, open, 'nee');
    await antwoord(gerrit, open, 'ja');
    await antwoord(henk, open, 'ja');

    const b1 = await gerrit.db.rpc('blokkeer', { p_user: anna.id });
    const b2 = await anna.db.rpc('blokkeer', { p_user: henk.id });
    if (b1.error || b2.error) throw new Error(`blokkeren: ${(b1.error ?? b2.error)?.message}`);

    await noteer(bram, 'mijlpaal', 5);
    await noteer(bram, 'stilte', 1);
    for (const wie of [cor, dirk, eva, frida, gerrit, henk]) await noteer(wie, 'stilte', 1);
  }, 120_000);

  afterAll(async () => {
    await removeTestUsers();
  }, 120_000);

  it(
    'zonder ja krijgt de groep de oudere mijlpaal, niet de nieuwere stilte — en het lid valt niet weg',
    async () => {
      const bij = rijVan(await helden(anna, open), bram.id);
      expect(bij, 'wegvallen zou de stilte zelf verraden').toBeDefined();
      expect(bij?.trigger).toBe('mijlpaal');
      expect(bij?.hero_key).toBe('strix');
    },
    TEST_TIMEOUT,
  );

  it(
    'zonder ja en met alleen stilte staat het lid er niet, en telt het niet mee in totaal',
    async () => {
      const rijen = await helden(anna, open);
      expect(rijVan(rijen, cor.id)).toBeUndefined();
      // Bram (mijlpaal) en Dirk (ja) staan erin, en verder niemand.
      expect(rijen.map((r) => r.user_id).sort()).toEqual([bram.id, dirk.id].sort());
      expect(Number(rijen[0]?.totaal)).toBe(2);
    },
    TEST_TIMEOUT,
  );

  it(
    'met ja ziet de groep de stilte',
    async () => {
      expect(rijVan(await helden(anna, open), dirk.id)?.trigger).toBe('stilte');
      expect(rijVan(await helden(bram, open), dirk.id)?.trigger).toBe('stilte');
    },
    TEST_TIMEOUT,
  );

  it(
    'nee, en ja dat weer is ingetrokken, houden de stilte dicht',
    async () => {
      const rijen = await helden(anna, open);
      expect(rijVan(rijen, eva.id), 'nee').toBeUndefined();
      expect(rijVan(rijen, frida.id), 'ja en daarna nee').toBeUndefined();
    },
    TEST_TIMEOUT,
  );

  it(
    'een blokkade, in welke richting ook, houdt de stilte dicht voor die kijker — niet voor de rest',
    async () => {
      const voorAnna = await helden(anna, open);
      expect(rijVan(voorAnna, gerrit.id), 'Gerrit blokkeert Anna').toBeUndefined();
      expect(rijVan(voorAnna, henk.id), 'Anna blokkeert Henk').toBeUndefined();
      const voorBram = await helden(bram, open);
      expect(rijVan(voorBram, gerrit.id)?.trigger).toBe('stilte');
      expect(rijVan(voorBram, henk.id)?.trigger).toBe('stilte');
    },
    TEST_TIMEOUT,
  );

  it(
    'geen uitzondering voor jezelf: zonder ja zie je je eigen stilte ook niet in de lijst',
    async () => {
      expect(rijVan(await helden(cor, open), cor.id)).toBeUndefined();
      expect(rijVan(await helden(bram, open), bram.id)?.trigger).toBe('mijlpaal');
    },
    TEST_TIMEOUT,
  );

  it(
    'een open groep die ooit vindbaar was, toont van niemand stilte — ook niet bij een ja',
    async () => {
      const g = await maakGroep(anna, 'Stilte-ooit-vindbaar');
      await laatMeedoen(dirk, g);
      await antwoord(dirk, g, 'ja');
      expect(rijVan(await helden(anna, g), dirk.id)?.trigger, 'opstelling').toBe('stilte');
      // Alleen de vlag, zonder de triggers die het ja ook laten vervallen: anders toetst dit het vervallen en niet de
      // poort. `ruim_standaard` en `klassement_aan` uit, want CHECK's laten die niet samengaan met `ooit_vindbaar`.
      psql(
        `set session_replication_role = replica; update groups set ruim_standaard = false, klassement_aan = false, ` +
          `ooit_vindbaar = true where id = '${g.id}'`,
      );
      expect(psql(`select antwoord from groep_toestemming where group_id = '${g.id}' and user_id = '${dirk.id}'`)).toBe(
        'ja',
      );
      expect(rijVan(await helden(anna, g), dirk.id)).toBeUndefined();
    },
    TEST_TIMEOUT,
  );
});
