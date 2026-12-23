import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { ProefplanDatabase } from '../../src/modules/goals/proefplan-mee.tijdelijk';
import { DRUKTES, ERVARINGEN, PROEFPLAN_BEWAARDAGEN } from '../../src/modules/goals/proefplan';

import { anonDb, createTestUser, doelsoort, removeTestUsers, type TestDb, type TestUser } from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een proefplan gaat tijdelijk mee naar het account — 0367, QS8-952.
 *
 * De belofte: een bezoeker zonder account zet één plan weg, alleen wie de sleutel heeft én is ingelogd haalt het op,
 * precies één account krijgt het, en na de termijn is het weg.
 *
 * ⚠️ De naad staat hier en niet in de onderdelen: bewaren gaat als `anon` over HTTP, ophalen als een echte gebruiker.
 */
const LIMIET = 120;

type Db = SupabaseClient<ProefplanDatabase>;
const met = (db: TestDb): Db => db as unknown as Db;

const beschikbaar =
  stackBeschikbaarOfFaal("select count(*) from pg_class where relname = 'goals' and relkind = 'r'", import.meta.url) &&
  doelsoort === 'lokaal';

const PLAN = { p_doel: 'Elke week hardlopen', p_dagen: 3, p_drukte: 'gewoon', p_ervaring: 'nieuw' };

async function bewaar(plan: Partial<typeof PLAN> = {}) {
  const { data, error } = await met(anonDb()).rpc('bewaar_proefplan', { ...PLAN, ...plan });
  if (error) throw new Error(`bewaren (HTTP): ${error.message}`);
  return data as { ok: boolean; sleutel?: string; reason?: string };
}

async function sleutelVan(plan: Partial<typeof PLAN> = {}): Promise<string> {
  const { sleutel } = await bewaar(plan);
  if (!sleutel) throw new Error('geen sleutel');
  return sleutel;
}

async function haal(wie: TestUser, sleutel: string | null) {
  const { data, error } = await met(wie.db).rpc('mijn_proefplan', sleutel === null ? {} : { p_sleutel: sleutel });
  if (error) throw new Error(`ophalen (HTTP): ${error.message}`);
  return data as Record<string, unknown> | null;
}

const aantal = () => Number(psql('select count(*) from proefplannen'));

describe.skipIf(!beschikbaar)('een proefplan gaat mee naar het account (0367)', () => {
  let alice: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    [alice, bob] = await Promise.all([createTestUser('proefplan-alice'), createTestUser('proefplan-bob')]);
  }, 60_000);

  beforeEach(() => {
    psql("delete from proefplannen; delete from dagtellers where domein = 'proefplan'");
  });

  afterAll(async () => {
    psql("delete from proefplannen; delete from dagtellers where domein = 'proefplan'");
    await removeTestUsers();
  }, 60_000);

  it('een bezoeker bewaart zijn plan en haalt het na het aanmelden op', async () => {
    const sleutel = await sleutelVan();
    const plan = await haal(alice, sleutel);
    expect(plan).toMatchObject({ doel: PLAN.p_doel, dagen: 3, drukte: 'gewoon', ervaring: 'nieuw' });
    // Een tweede keer, zonder sleutel (de pagina is herladen): het hangt nu aan het account.
    expect(await haal(alice, null)).toEqual(plan);
  });

  it('haalt het plan ook op met de sleutel uit de aanmelding, op een ander toestel', async () => {
    const sleutel = await sleutelVan();
    psql(
      `update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('proefplan', '${sleutel}') where id = '${alice.id}'`,
    );
    try {
      expect(await haal(bob, null)).toBeNull();
      expect(await haal(alice, null)).toMatchObject({ doel: PLAN.p_doel });
    } finally {
      psql(`update auth.users set raw_user_meta_data = raw_user_meta_data - 'proefplan' where id = '${alice.id}'`);
    }
  });

  it('geeft een plan aan één account: dezelfde sleutel geeft een ander niets', async () => {
    const sleutel = await sleutelVan();
    expect(await haal(alice, sleutel)).not.toBeNull();
    expect(await haal(bob, sleutel)).toBeNull();
    expect(await haal(alice, null)).not.toBeNull();
  });

  it('bewaart alleen de hash van de sleutel', async () => {
    const sleutel = await sleutelVan();
    expect(sleutel).toMatch(/^[0-9a-f]{64}$/);
    expect(psql(`select count(*) from proefplannen p where p::text like '%${sleutel}%'`).trim()).toBe('0');
    // En de hash zelf is geen sleutel.
    const hash = psql('select sleutel_hash from proefplannen').trim();
    expect(await haal(alice, hash)).toBeNull();
  });

  it('bewaart niets over de bezoeker: de kolommen zijn een vaste lijst', () => {
    const kolommen = psql(
      "select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'proefplannen'",
    ).trim();
    expect(kolommen).toBe('dagen,doel,drukte,ervaring,id,sleutel_hash,user_id,verloopt_op');
  });

  describe('rechten', () => {
    it.each(['SELECT', 'INSERT', 'UPDATE', 'DELETE'])('geen client heeft %s op de tabel, ook niet per kolom', (recht) => {
      for (const rol of ['anon', 'authenticated']) {
        expect(psql(`select has_table_privilege('${rol}', 'proefplannen', '${recht}')`).trim(), rol).toBe('f');
        if (recht !== 'DELETE') {
          expect(psql(`select has_any_column_privilege('${rol}', 'proefplannen', '${recht}')`).trim(), rol).toBe('f');
        }
      }
    });

    it.each([
      ['bewaar_proefplan(text,integer,text,text)', 't', 'f'],
      ['mijn_proefplan(text)', 'f', 't'],
      ['wis_proefplan(text)', 't', 'f'],
      ['wis_mijn_proefplan()', 'f', 't'],
      ['wis_verlopen_proefplannen(integer)', 'f', 'f'],
      ['proefplan_bewaartermijn()', 'f', 'f'],
    ])('%s: anon %s, authenticated %s', (functie, anon, ingelogd) => {
      expect(psql(`select has_function_privilege('anon', '${functie}', 'EXECUTE')`).trim()).toBe(anon);
      expect(psql(`select has_function_privilege('authenticated', '${functie}', 'EXECUTE')`).trim()).toBe(ingelogd);
    });
  });

  describe('de rem', () => {
    const zetTeller = (stand: number, geleden = '0 minutes') =>
      psql(
        `insert into dagtellers (domein, soort, sleutel, venster_start, aantal) values ('proefplan', 'iedereen', 'bewaren', now() - interval '${geleden}', ${stand})`,
      );

    it('laat het laatste plan door en weigert het volgende, met een eigen reden en zonder rij', async () => {
      zetTeller(LIMIET - 1);
      expect((await bewaar()).ok).toBe(true);
      expect(await bewaar()).toEqual({ ok: false, reason: 'vol' });
      expect(aantal()).toBe(1);
    });

    it('loopt weer zodra het uur voorbij is', async () => {
      zetTeller(LIMIET + 5, '61 minutes');
      expect((await bewaar()).ok).toBe(true);
    });

    it('een volle rem houdt het ophalen niet tegen', async () => {
      const sleutel = await sleutelVan();
      psql("update dagtellers set aantal = 100000 where domein = 'proefplan'");
      expect(await haal(alice, sleutel)).not.toBeNull();
    });

    it('telt ook een geweigerde rij: onzin insturen is niet gratis', async () => {
      await bewaar({ p_dagen: 9 });
      expect(psql("select aantal from dagtellers where domein = 'proefplan'").trim()).toBe('1');
    });
  });

  it.each([
    ['een te kort doel', { p_doel: 'ab' }],
    ['een doel van spaties', { p_doel: '     ' }],
    ['een doel boven de 200', { p_doel: 'a'.repeat(201) }],
    ['een regelovergang', { p_doel: 'regel een\nregel twee' }],
    ['een schrijfrichtingsteken', { p_doel: 'hard\u202elopen' }],
    ['een nul-pixelteken', { p_doel: 'hard\u200blopen' }],
    ['nul dagen', { p_dagen: 0 }],
    ['acht dagen', { p_dagen: 8 }],
    ['een onbekende drukte', { p_drukte: 'anders' }],
    ['een onbekende ervaring', { p_ervaring: 'anders' }],
    ['een leeg doel', { p_doel: null as unknown as string }],
  ])('weigert %s zonder de tekst terug te geven', async (_naam, plan) => {
    expect(await bewaar(plan)).toEqual({ ok: false, reason: 'ongeldig' });
    expect(aantal()).toBe(0);
  });

  it('kent dezelfde keuzes als het scherm, en telt een emoji als één teken', async () => {
    for (const p_drukte of DRUKTES) expect((await bewaar({ p_drukte })).ok).toBe(true);
    for (const p_ervaring of ERVARINGEN) expect((await bewaar({ p_ervaring })).ok).toBe(true);
    expect((await bewaar({ p_doel: '😀'.repeat(200) })).ok).toBe(true);
  });

  describe('de termijn', () => {
    it('is hetzelfde getal als het scherm noemt', async () => {
      await sleutelVan();
      expect(psql('select extract(epoch from proefplan_bewaartermijn())::int').trim()).toBe(String(PROEFPLAN_BEWAARDAGEN * 86_400));
      expect(
        psql("select verloopt_op between now() + proefplan_bewaartermijn() - interval '1 minute' and now() + proefplan_bewaartermijn() from proefplannen").trim(),
      ).toBe('t');
    });

    it('geeft een verlopen plan niet meer, ook niet aan wie het al had', async () => {
      const sleutel = await sleutelVan();
      psql("update proefplannen set verloopt_op = now() - interval '1 second'");
      expect(await haal(alice, sleutel)).toBeNull();
      expect(psql('select count(*) from proefplannen where user_id is not null').trim()).toBe('0');
      psql(`update proefplannen set user_id = '${alice.id}'`);
      expect(await haal(alice, null)).toBeNull();
    });

    it('ophalen verlengt de termijn niet', async () => {
      const sleutel = await sleutelVan();
      psql("update proefplannen set verloopt_op = now() + interval '1 hour'");
      await haal(alice, sleutel);
      expect(psql("select verloopt_op <= now() + interval '1 hour' from proefplannen").trim()).toBe('t');
    });

    it('de wisser haalt verlopen plannen weg, met en zonder account, en laat de rest staan', async () => {
      await haal(alice, await sleutelVan({ p_doel: 'verlopen met account' }));
      await sleutelVan({ p_doel: 'verlopen zonder account' });
      psql("update proefplannen set verloopt_op = now() - interval '1 second'");
      await sleutelVan({ p_doel: 'nog geldig' });
      expect(psql('select wis_verlopen_proefplannen()').trim()).toBe('2');
      expect(psql('select doel from proefplannen').trim()).toBe('nog geldig');
    });
  });

  it('wissen haalt alleen je eigen plan weg', async () => {
    await haal(alice, await sleutelVan());
    await haal(bob, await sleutelVan({ p_doel: 'het plan van bob' }));
    await sleutelVan({ p_doel: 'nog van niemand' });
    const { error } = await met(alice.db).rpc('wis_mijn_proefplan');
    expect(error).toBeNull();
    expect(await haal(alice, null)).toBeNull();
    expect(await haal(bob, null)).toMatchObject({ doel: 'het plan van bob' });
    expect(aantal()).toBe(2);
  });

  it('de bezoeker trekt zijn plan in zonder account: alleen met zijn sleutel, en niet als het al aan een account hangt', async () => {
    const trekIn = async (sleutel: string) => {
      const { data, error } = await met(anonDb()).rpc('wis_proefplan', { p_sleutel: sleutel });
      expect(error).toBeNull();
      return data;
    };
    const eerste = await sleutelVan({ p_doel: 'ingetrokken' });
    const tweede = await sleutelVan({ p_doel: 'blijft staan' });
    const gekoppeld = await sleutelVan({ p_doel: 'van alice' });
    await haal(alice, gekoppeld);
    const antwoorden = [await trekIn(eerste), await trekIn('f'.repeat(64)), await trekIn(gekoppeld)];
    expect(new Set(antwoorden).size).toBe(1); // geen orakel
    expect(psql("select string_agg(doel, ',' order by doel) from proefplannen").trim()).toBe('blijft staan,van alice');
    expect(await haal(bob, tweede)).not.toBeNull();
  });

  it('gaat mee weg met het account', async () => {
    const weg = await createTestUser('proefplan-weg');
    await haal(weg, await sleutelVan());
    const { data, error } = await weg.db.rpc('verwijder_mijn_account');
    expect(error).toBeNull();
    expect(data).toMatchObject({ ok: true });
    expect(aantal()).toBe(0);
  }, 30_000);
});
