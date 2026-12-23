import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  leesGroepstaken,
  leesOmschrijvingDeelbaar,
  type GroepstaakRuw,
} from '../../src/modules/todos/groepstaken-lezen';
import { schrijfAfhandeldatum, schrijfDeling, schrijfOmschrijving } from '../../src/modules/todos/taakvelden';

import { createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Wat een groep van iemands to-do's leest — QS8-1013.
 *
 * ⚠️ **Dit speelt het verzoek van het scherm zelf af** (`src/modules/todos/groepstaken-lezen.ts`), onder een echte JWT.
 *    De policies staan apart onder test in `todo-lijst.test.ts` en `taakdetails.test.ts`; hier gaat het om de naad.
 *
 * IJKING — met de hand, 23-12-2026, één mutatie per grendel in `groepstaken-lezen.ts`:
 *   A  het filter op de groep weg -> drie rood, waaronder 'een groepsgenoot leest de taak …'
 *   B  de volgorde op `done_at`, en C die op `created_at` weg -> 'open eerst …'
 *   D  `todo_details(afhandeldatum)` erbij -> 'de datum zit in geen enkele rij …'
 *   E  de naam uit de select -> 'een groepsgenoot leest de taak met de naam …'
 *   F  de teamtoets, G `automatisch`, H `ontdekbaar`, I het spoor in `group_events`, J de onleesbare groep uit
 *      `leesOmschrijvingDeelbaar()` -> elk alleen de eigen test onder 'of de omschrijving deelbaar is …'
 *   K  het filter op het type gebeurtenis weg -> 'een gewone groep, ook als er iets anders …'
 *
 *   L  de teamtoets uit `zet_taakzichtbaarheid()`, M die uit `todo_items_select`, N de teamtoets vóór de
 *      lidmaatschapstoets -> alle drie 'een teamgroep: nee …', elk op de eigen regel
 *
 * ⚠️ Een filter op `visibility` stond er eerst ook en bleef bij het weghalen groen: de CHECK
 *    `todo_items_groep_hoort_bij_gedeeld` maakt `shared_group_id` en `visibility` al onlosmakelijk. Het is weg.
 */
const TIJD = 240_000;

let alice: TestUser;
let bob: TestUser;
let carla: TestUser;
let vreemde: TestUser;
/** Alice en Bob. */
let samen: string;
/** Alice en Carla. */
let apart: string;

const los = (wie: TestUser) => wie.db as unknown as SupabaseClient;

async function rpc(wie: TestUser, naam: string, invoer: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await los(wie).rpc(naam, invoer);
  if (error) throw new Error(`${naam}: ${error.message}`);
  if ((data as { ok?: boolean } | null)?.ok !== true) throw new Error(`${naam}: ${JSON.stringify(data)}`);
  return data;
}

async function maakGroep(naam: string, leden: readonly TestUser[]): Promise<string> {
  const { group } = (await rpc(alice, 'create_group', { group_name: naam })) as {
    group: { id: string; invite_code: string };
  };
  registreerGroep(group.id);
  for (const lid of leden) await rpc(lid, 'join_group_with_code', { code: group.invite_code });
  return group.id;
}

async function taak(eigenaar: TestUser, tekst: string, groep: string | null): Promise<string> {
  const { data, error } = await eigenaar.db
    .from('todo_items')
    .insert({ user_id: eigenaar.id, body: tekst })
    .select('id')
    .single();
  if (error) throw new Error(`taak: ${error.message}`);
  if (groep !== null) await rpc(eigenaar, 'zet_taakzichtbaarheid', { p_taak: data.id, p_group_id: groep });
  return data.id;
}

/** Alice deelt een taak met datum en omschrijving; `deel` geeft ook de omschrijving. */
async function volleTaak(tekst: string, groep: string, deel: boolean): Promise<string> {
  const id = await taak(alice, tekst, groep);
  const sleutel = { taakId: id, userId: alice.id };
  expect((await schrijfAfhandeldatum(los(alice), sleutel, '2027-01-15')).ok).toBe(true);
  expect((await schrijfOmschrijving(los(alice), sleutel, `ZZ bij ${tekst}`, null)).ok).toBe(true);
  if (deel) expect((await schrijfDeling(los(alice), id, groep)).ok).toBe(true);
  return id;
}

async function lees(wie: TestUser, groep: string, van = 0, tot = 49): Promise<GroepstaakRuw[]> {
  const { data, error } = await leesGroepstaken(los(wie), groep, { van, tot });
  if (error) throw new Error(`leesGroepstaken: ${error.message}`);
  return data;
}

async function deelbaar(wie: TestUser, groep: string): Promise<boolean> {
  const uit = await leesOmschrijvingDeelbaar(los(wie), groep);
  if (uit.fout) throw new Error(`leesOmschrijvingDeelbaar: ${uit.fout.message}`);
  return uit.deelbaar;
}

const STACK = stackBeschikbaarOfFaal(
  "select count(*) from pg_class where oid = to_regclass('public.todo_omschrijvingen')",
  import.meta.url,
);

describe.skipIf(!rlsTestsConfigured || !STACK)('de gedeelde to-do\'s van een groep', () => {
  beforeAll(async () => {
    [alice, bob, carla, vreemde] = await Promise.all([
      createTestUser('groepstaken-alice'),
      createTestUser('groepstaken-bob'),
      createTestUser('groepstaken-carla'),
      createTestUser('groepstaken-vreemde'),
    ]);
    samen = await maakGroep('Samen', [bob]);
    apart = await maakGroep('Apart', [carla]);
  }, TIJD);

  afterAll(async () => {
    await removeTestUsers();
  }, TIJD);

  it('een groepsgenoot leest de taak met de naam, en de omschrijving alleen als die apart gedeeld is', async () => {
    const met = await volleTaak('ZZ met', samen, true);
    const zonder = await volleTaak('ZZ zonder', samen, false);
    const prive = await taak(alice, 'ZZ prive', null);
    const elders = await volleTaak('ZZ elders', apart, true);

    const bijBob = await lees(bob, samen);
    const vind = (id: string) => bijBob.find((r) => r.id === id);
    expect(vind(met)).toMatchObject({
      user_id: alice.id,
      body: 'ZZ met',
      done_at: null,
      todo_omschrijvingen: { tekst: 'ZZ bij ZZ met', gedeeld_met: samen },
    });
    expect(vind(met)?.profiles?.display_name, 'de naam van een groepsgenoot').toBeTruthy();
    expect(vind(zonder), 'de taak zelf wel').toBeDefined();
    expect(vind(zonder)?.todo_omschrijvingen, 'een niet gedeelde omschrijving').toBeNull();

    // De eigenaar leest al haar taken; het verzoek zelf moet de andere groep en de privé taak weglaten.
    const bijAlice = (await lees(alice, samen)).map((r) => r.id);
    expect(bijAlice).toContain(met);
    expect(bijAlice).not.toContain(prive);
    expect(bijAlice).not.toContain(elders);
  }, TIJD);

  it('de datum zit in geen enkele rij, ook niet in die van de eigenaar', async () => {
    await volleTaak('ZZ datum', samen, true);
    for (const wie of [alice, bob]) {
      const rijen = await lees(wie, samen);
      expect(rijen.length).toBeGreaterThan(0);
      expect(JSON.stringify(rijen)).not.toMatch(/2027-01-15|afhandeldatum|todo_details/);
    }
  }, TIJD);

  it('een vreemde, een lid van een andere groep en een verwijderd lid lezen niets', async () => {
    const groep = await maakGroep('Weg', [bob]);
    await volleTaak('ZZ weg', groep, true);
    expect(await lees(bob, groep), 'MUST-ALLOW: een lid').toHaveLength(1);
    for (const wie of [carla, vreemde]) expect(await lees(wie, groep)).toEqual([]);
    await rpc(alice, 'verwijder_lid', { p_group_id: groep, p_user_id: bob.id, p_bevestigd: true });
    expect(await lees(bob, groep), 'een verwijderd lid').toEqual([]);
  }, TIJD);

  it('vertrekt wie de taak deelde, dan leest de groep hem niet meer', async () => {
    const groep = await maakGroep('Vertrek', [bob, carla]);
    await taak(bob, 'ZZ van Bob', groep);
    expect(await lees(carla, groep), 'MUST-ALLOW').toHaveLength(1);
    await rpc(alice, 'verwijder_lid', { p_group_id: groep, p_user_id: bob.id, p_bevestigd: true });
    expect(await lees(carla, groep)).toEqual([]);
  }, TIJD);

  it('open eerst, daarbinnen het nieuwste bovenaan, en twee bladzijden overlappen niet', async () => {
    const groep = await maakGroep('Volgorde', [bob]);
    const ids: string[] = [];
    for (const naam of ['een', 'twee', 'drie', 'vier', 'vijf', 'zes']) ids.push(await taak(alice, `ZZ ${naam}`, groep));
    const [een, twee, drie, vier, vijf, zes] = ids as [string, string, string, string, string, string];
    // Vier eerst en drie daarna, zodat de volgorde van klaar niet die van aanmaken is.
    for (const id of [vier, drie]) {
      const { error } = await alice.db.from('todo_items').update({ done_at: new Date().toISOString() }).eq('id', id);
      if (error) throw new Error(error.message);
    }
    const volgorde = [zes, vijf, twee, een, drie, vier];
    expect((await lees(bob, groep)).map((r) => r.id)).toEqual(volgorde);
    const delen = [...(await lees(bob, groep, 0, 2)), ...(await lees(bob, groep, 3, 5))];
    expect(delen.map((r) => r.id)).toEqual(volgorde);
  }, TIJD);

  /**
   * De eigenaar leest zijn eigen omschrijving ook als de groep hem niet leest. `leesOmschrijvingDeelbaar()` moet
   * daarom hetzelfde antwoord geven als de policy, en die twee staan op verschillende plekken.
   */
  describe('of de omschrijving deelbaar is, is hetzelfde antwoord als dat van de policy', () => {
    /** Wat een groepsgenoot van een deling leest die er al staat, langs de UPDATE-policy heen gezet. */
    async function vergelijk(groep: string, verwacht: boolean): Promise<void> {
      const id = await volleTaak('ZZ vergelijk', groep, false);
      psql(`update todo_omschrijvingen set gedeeld_met = '${groep}' where todo_id = '${id}'`);
      const rij = (await lees(bob, groep)).find((r) => r.id === id);
      expect(rij, 'MUST-ALLOW: de taak zelf').toBeDefined();
      expect(rij?.todo_omschrijvingen !== null, 'de policy').toBe(verwacht);
      expect(await deelbaar(alice, groep), 'het antwoord aan de eigenaar').toBe(verwacht);
    }

    it('een gewone groep, ook als er iets anders over in het logboek staat: ja', async () => {
      const groep = await maakGroep('Gewoon', [bob]);
      await rpc(alice, 'zet_groepsklassement', { p_group_id: groep, p_aan: false, p_bevestigd: true });
      expect(psql(`select count(*) > 0 from group_events where group_id = '${groep}'`).trim()).toBe('t');
      await vergelijk(groep, true);
    }, TIJD);

    it('een automatisch gevormde groep: nee', async () => {
      const groep = await maakGroep('Automatisch', [bob]);
      psql(`update groups set klassement_aan = false, automatisch = true where id = '${groep}'`);
      await vergelijk(groep, false);
    }, TIJD);

    it('een groep die vindbaar is zonder spoor: nee', async () => {
      const groep = await maakGroep('Vindbaar', [bob]);
      psql(`update groups set klassement_aan = false, categorie = 'fitness', ontdekbaar = true where id = '${groep}'`);
      await vergelijk(groep, false);
    }, TIJD);

    it('een groep die vindbaar was: nee', async () => {
      const groep = await maakGroep('Was vindbaar', [bob]);
      psql(`update groups set categorie = 'fitness' where id = '${groep}'`);
      for (const naar of [true, false]) {
        await rpc(alice, 'zet_groepsontdekbaarheid', { p_group_id: groep, p_naar: naar, p_bevestigd: true });
      }
      await vergelijk(groep, false);
    }, TIJD);

    it('een groep waar je geen lid van bent: nee', async () => {
      expect(await deelbaar(vreemde, samen)).toBe(false);
      expect(await deelbaar(alice, samen), 'MUST-ALLOW').toBe(true);
    }, TIJD);

    it('een teamgroep: nee, en ook de taak zelf niet (0384)', async () => {
      await laatOrganisatieAanmaken(alice);
      const { organization_id: org } = (await rpc(alice, 'maak_organisatie', { p_naam: 'ZZ Taken BV' })) as {
        organization_id: string;
      };
      try {
        const { group_id: team } = (await rpc(alice, 'maak_teamgroep', {
          p_organization_id: org,
          p_naam: 'ZZ Team',
        })) as { group_id: string };
        registreerGroep(team);
        psql(`insert into organization_members (organization_id, user_id) values ('${org}', '${bob.id}');
              insert into group_members (group_id, user_id) values ('${team}', '${alice.id}'), ('${team}', '${bob.id}');`);
        expect(await deelbaar(alice, team), 'het antwoord aan de eigenaar').toBe(false);

        const id = await taak(alice, 'ZZ team', null);
        const deel = (wie: TestUser) => los(wie).rpc('zet_taakzichtbaarheid', { p_taak: id, p_group_id: team });
        expect((await deel(alice)).data, 'de RPC').toEqual({ ok: false, reason: 'teamgroep' });
        expect(await lees(alice, team)).toEqual([]);

        const van = await taak(carla, 'ZZ van Carla', null);
        const buiten = await los(carla).rpc('zet_taakzichtbaarheid', { p_taak: van, p_group_id: team });
        expect(buiten.data, 'een buitenstaander hoort niet dat het een team is').toEqual({ ok: false, reason: 'geen_groepsgenoot' });

        psql(`select set_config('app.taak_gedeeld', '${id}', false);
              update todo_items set visibility = 'group', shared_group_id = '${team}' where id = '${id}';`);
        expect(await lees(alice, team), 'MUST-ALLOW: de opstelling deelt echt').toHaveLength(1);
        expect(await lees(bob, team), 'de SELECT-policy').toEqual([]);
      } finally {
        psql(`delete from groups where organization_id = '${org}';
              delete from organization_members where organization_id = '${org}';
              delete from organizations where id = '${org}';`);
      }
    }, TIJD);
  });
});
