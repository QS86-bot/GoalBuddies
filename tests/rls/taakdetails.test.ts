import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  TAAKSELECT,
  leesTaken,
  leesGeslotenGroepen,
  schrijfAfhandeldatum,
  schrijfDeling,
  schrijfOmschrijving,
  wisOmschrijving,
  type Schrijfuitkomst,
} from '../../src/modules/todos/taakvelden';
import { taakVolgorde } from '../../src/modules/todos/volgorde';

import {
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { proefId } from './proefid';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De afhandeldatum blijft van jou, en de omschrijving deel je per taak — QS8-906, migratie 0383.
 *
 * ⚠️ **Dit bestand speelt de verzoeken van de datalaag zelf af** (`src/modules/todos/taakvelden.ts`), onder een
 *    echte JWT. Een kopie van de query zou groen blijven als de datalaag morgen iets anders vraagt.
 *
 * ⚠️ De must-allow weegt even zwaar als de must-deny: een policy die alles dichthoudt, haalt elke must-deny en
 *    breekt de feature.
 *
 * IJKING — met de hand gedraaid op 23-12-2026, een mutatie per grendel. De tests zijn verkort genoemd:
 *
 *   A  SELECT-policy: de taaktoets (`exists … shared_group_id = gedeeld_met`) weg -> 'een achtergebleven deling …'
 *   B  SELECT-policy: `gedeeld_met` weg, dus meeliften met de taak -> 4 rood, waaronder 'een gedeelde taak deelt …'
 *   C  SELECT-policy: de hele groepstak weg -> 4 rood op hun MUST-ALLOW
 *   D  `gedeeld_met` in de INSERT-grant -> 'een nieuwe omschrijving kan niet gedeeld beginnen'
 *   E  UPDATE-policy: de groepstoets uit de `with check` -> 'hij gaat niet naar een andere groep dan de taak'
 *   F  de trigger `todo_items_omschrijving_sluiten` weg -> alle vier onder 'verandert het publiek …'
 *   G  de trigger alleen bij intrekken -> 'een achtergebleven deling …', en alleen die
 *   H  `todo_details_select` open voor wie de taak leest -> 3 rood, waaronder 'een groepsgenoot krijgt hem …'
 *   I  `afhandeldatum` als kolom op `todo_items` -> 'een groepsgenoot krijgt hem …'
 *   J  de sleutel van `todo_details` terug naar `todo_id` alleen -> PGRST118 en een lijst in plaats van een object:
 *      5 rood, waaronder 'De Lijst komt in de volgorde …'
 *   K  de foreign key zonder `user_id` -> 5 rood, waaronder 'de foreign key weigert …'
 *   L  `with check (true)` bij het invoegen van details -> 'en op naam van de eigenaar …'
 *   M  de eigenaartoets uit de insert-policy van de omschrijving -> 'en op naam van de eigenaar …'
 *   N  `using (true)` bij het bijwerken van de omschrijving -> 'en op naam van de eigenaar …'
 *   O  `using (true)` bij het verwijderen -> 'en op naam van de eigenaar …'
 *   R  een trigger die `todo_items.updated_at` meebeweegt -> 'een datum of omschrijving raakt de taak … niet'
 *   S  de taaktoets uit de insert-policy -> 'een ander krijgt bij elke taak dezelfde weigering' (23503 in plaats van 42501)
 *   T  een tabelbrede SELECT op `todo_items`, en op `todo_omschrijvingen` -> 'een groepsgenoot leest geen systeemkolommen'
 *   U  de rem weg, de rem alleen op `tekst`, en de rem zonder `pg_trigger_depth()` -> 'een verzoek schrijft hoogstens
 *      twintig …', elk op een eigen regel
 *   V  de statistiek terug naar de standaard -> 'de schatting van de planner …'
 *   X  de tweede poging uit `schrijfOmschrijving()` -> 'een achtergebleven deling …', op 'bewerken loopt vast'
 *   W  de teamtoets, de automatisch-toets, `ontdekbaar` en het spoor in `group_events`, elk uit de UPDATE-policy en uit de
 *      SELECT-policy: acht mutaties, elk rood in de eigen test op de regel van de gebroken policy
 *
 * ⚠️ **Twee mutaties bleven groen, en dat is een redundantie en geen gat.** `mag_groep_lezen(gedeeld_met)` weg uit de
 *    SELECT-policy: de subquery leest `todo_items` onder dezelfde RLS, en `todo_items_select` stelt die vraag al. Hij
 *    wordt dragend zodra die policy verruimd wordt. En de bidi-CHECK weg: de nul-pixel-CHECK weigert U+202E ook;
 *    `nulpixelkolommen.test.ts` toetst dat beide er staan.
 *
 * 📏 De gelijktijdigheid is los nagespeeld met twee sessies. Loopt het delen van de omschrijving nog als de taak wordt
 *    teruggetrokken, dan wacht de trigger en sluit hij. Andersom landt `gedeeld_met` op een prive taak: precies de
 *    stand die 'een achtergebleven deling …' nabouwt.
 */

const TIJD = 240_000;
const DATUM = '2027-01-15';

let alice: TestUser;
let bob: TestUser;
let carla: TestUser;
let vreemde: TestUser;
/** Alice en Bob. */
let samen: string;
/** Alice en Carla. */
let apart: string;

/** Ongetypeerd, om de reden die in de kop van `taakvelden.ts` staat. */
function los(wie: TestUser): SupabaseClient {
  return wie.db as unknown as SupabaseClient;
}

function code(uit: Schrijfuitkomst): string {
  if (uit.ok) return 'ok';
  return uit.fout === null ? 'nul rijen' : (uit.fout.code ?? 'zonder code');
}

async function rpc(wie: TestUser, naam: string, invoer: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await los(wie).rpc(naam, invoer);
  if (error) throw new Error(`${naam}: ${error.message}`);
  if ((data as { ok?: boolean } | null)?.ok !== true) throw new Error(`${naam}: ${JSON.stringify(data)}`);
  return data;
}

async function maakGroep(eigenaar: TestUser, naam: string, leden: readonly TestUser[]): Promise<string> {
  const data = (await rpc(eigenaar, 'create_group', { group_name: naam })) as {
    group: { id: string; invite_code: string };
  };
  registreerGroep(data.group.id);
  for (const lid of leden) await rpc(lid, 'join_group_with_code', { code: data.group.invite_code });
  return data.group.id;
}

async function taak(eigenaar: TestUser, tekst: string, groep: string | null = null): Promise<string> {
  const { data, error } = await eigenaar.db
    .from('todo_items')
    .insert({ user_id: eigenaar.id, body: tekst })
    .select('id')
    .single();
  if (error) throw new Error(`taak: ${error.message}`);
  if (groep !== null) await zetGroep(eigenaar, data.id, groep);
  return data.id;
}

async function zetGroep(eigenaar: TestUser, taakId: string, groep: string | null): Promise<void> {
  await rpc(eigenaar, 'zet_taakzichtbaarheid', { p_taak: taakId, p_group_id: groep });
}

/** Een taak met datum en omschrijving, en desgewenst gedeeld. */
async function volleTaak(
  eigenaar: TestUser,
  groep: string | null,
  deelOmschrijving: boolean,
): Promise<string> {
  const id = await taak(eigenaar, 'ZZ taak met alles', groep);
  const sleutel = { taakId: id, userId: eigenaar.id };
  expect(code(await schrijfAfhandeldatum(los(eigenaar), sleutel, DATUM))).toBe('ok');
  expect(code(await schrijfOmschrijving(los(eigenaar), sleutel, 'ZZ omschrijving', null))).toBe('ok');
  if (deelOmschrijving) expect(code(await schrijfDeling(los(eigenaar), id, groep))).toBe('ok');
  return id;
}

/** Hoeveel rijen `wie` van een tabel leest bij deze taak, met `select=*`. */
async function rijen(wie: TestUser, tabel: string, taakId: string): Promise<number> {
  const { data, error } = await los(wie).from(tabel).select('*').eq('todo_id', taakId);
  if (error) throw new Error(`${tabel}: ${error.message}`);
  return (data ?? []).length;
}
const omschrijvingen = (wie: TestUser, id: string) => rijen(wie, 'todo_omschrijvingen', id);
const details = (wie: TestUser, id: string) => rijen(wie, 'todo_details', id);

/** De stand in de database zelf, langs de RLS heen. */
function gedeeldMet(taakId: string): string {
  return psql(`select coalesce(gedeeld_met::text, 'null') from todo_omschrijvingen where todo_id = '${taakId}'`).trim();
}

const STACK = stackBeschikbaarOfFaal(
  "select count(*) from pg_class where oid = to_regclass('public.todo_omschrijvingen')",
  import.meta.url,
);

describe.skipIf(!rlsTestsConfigured || !STACK)('de datum en de omschrijving van een to-do', () => {
  beforeAll(async () => {
    [alice, bob, carla, vreemde] = await Promise.all([
      createTestUser('details-alice'),
      createTestUser('details-bob'),
      createTestUser('details-carla'),
      createTestUser('details-vreemde'),
    ]);
    samen = await maakGroep(alice, 'Samen', [bob]);
    apart = await maakGroep(alice, 'Apart', [carla]);
  }, TIJD);

  afterAll(async () => {
    await removeTestUsers();
  }, TIJD);

  describe('de afhandeldatum leest alleen de eigenaar', () => {
    it('een groepsgenoot krijgt hem op geen enkele manier, ook niet als alles gedeeld is', async () => {
      const id = await volleTaak(alice, samen, true);
      const db = los(bob);

      expect(await details(bob, id), 'een kaal verzoek').toBe(0);

      const viaTaak = await db.from('todo_items').select('id, todo_details(*)').eq('id', id);
      expect(viaTaak.data, 'ingebed bij de gedeelde taak').toEqual([{ id, todo_details: null }]);

      const gefilterd = await db
        .from('todo_items')
        .select('id, todo_details!inner(todo_id)')
        .eq('todo_details.afhandeldatum', DATUM);
      expect(gefilterd.error).toBeNull();
      expect(gefilterd.data, 'raden met een filter').toEqual([]);

      const kolom = await db.from('todo_items').select('afhandeldatum').eq('id', id);
      expect(kolom.error?.code, 'de datum staat als kolom op de groepszichtbare tabel').toBe('42703');
    }, TIJD);

    it('sorteren op de datum verraadt niets aan een groepsgenoot', async () => {
      const laat = await taak(alice, 'ZZ sorteer laat', samen);
      const vroeg = await taak(alice, 'ZZ sorteer vroeg', samen);
      await schrijfAfhandeldatum(los(alice), { taakId: laat, userId: alice.id }, '2027-12-31');
      await schrijfAfhandeldatum(los(alice), { taakId: vroeg, userId: alice.id }, '2027-01-01');

      const volgorde = async (wie: TestUser, oplopend: boolean) => {
        const { data, error } = await los(wie)
          .from('todo_items')
          .select('id, todo_details(afhandeldatum)')
          .in('id', [laat, vroeg])
          .order('todo_details(afhandeldatum)', { ascending: oplopend })
          .order('created_at');
        if (error) throw new Error(error.message);
        return (data as { id: string }[]).map((r) => r.id);
      };

      expect(await volgorde(alice, true), 'MUST-ALLOW: de eigenaar sorteert wel').toEqual([vroeg, laat]);
      expect(await volgorde(bob, true)).toEqual([laat, vroeg]);
      expect(await volgorde(bob, false)).toEqual([laat, vroeg]);
    }, TIJD);
  });

  it('een groepsgenoot leest geen systeemkolommen, want die verraden wanneer iemand iets prive toevoegt', async () => {
    const id = await volleTaak(alice, samen, true);
    for (const kolom of ['xmin', 'xmax', 'ctid']) {
      const vanTaak = await los(bob).from('todo_items').select(kolom).eq('id', id);
      const vanTekst = await los(bob).from('todo_omschrijvingen').select(kolom).eq('todo_id', id);
      expect([vanTaak.error?.code, vanTekst.error?.code], kolom).toEqual(['42501', '42501']);
    }
    const alles = await bob.db.from('todo_items').select('*').eq('id', id);
    expect(alles.data?.length, 'MUST-ALLOW: select=* werkt nog').toBe(1);
  }, TIJD);

  it('de schatting van de planner verraadt niet hoeveel datums en omschrijvingen iemand heeft', async () => {
    const wie = await createTestUser('details-schatting');
    const lijst = Array.from({ length: 20 }, (_, i) => ({ user_id: wie.id, body: `ZZ ${i}` }));
    const { data } = await wie.db.from('todo_items').insert(lijst).select('id');
    const sleutels = (data ?? []).map((r) => ({ todo_id: r.id, user_id: wie.id }));
    const db = los(wie);
    expect((await db.from('todo_details').insert(sleutels.map((s) => ({ ...s, afhandeldatum: DATUM })))).error).toBeNull();
    expect((await db.from('todo_omschrijvingen').insert(sleutels.map((s) => ({ ...s, tekst: 'ZZ' })))).error).toBeNull();
    psql('analyze public.todo_details; analyze public.todo_omschrijvingen;');

    const schatting = async (tabel: string, kolom: string, waarde: string): Promise<number | null> => {
      const uit = await los(bob).from(tabel).select('*', { count: 'planned', head: true }).eq(kolom, waarde);
      expect(uit.error).toBeNull();
      return uit.count;
    };
    for (const tabel of ['todo_details', 'todo_omschrijvingen']) {
      expect(await schatting(tabel, 'user_id', wie.id), tabel).toBe(await schatting(tabel, 'user_id', vreemde.id));
    }
    expect(await schatting('todo_details', 'afhandeldatum', DATUM), 'welke datum').toBe(
      await schatting('todo_details', 'afhandeldatum', '2031-07-09'),
    );
  }, TIJD);

  it('een verzoek schrijft hoogstens twintig omschrijvingen, en sluiten telt daar niet in mee', async () => {
    const wie = await createTestUser('details-veel');
    const groep = await maakGroep(wie, 'Veel', []);
    const lijst = Array.from({ length: 21 }, (_, i) => ({ user_id: wie.id, body: `ZZ ${i}` }));
    const { data } = await wie.db.from('todo_items').insert(lijst).select('id');
    const rijenVoor = (data ?? []).map((r) => ({ todo_id: r.id, user_id: wie.id, tekst: 'ZZ' }));
    const db = los(wie);

    expect((await db.from('todo_omschrijvingen').insert(rijenVoor)).error?.code).toBe('23514');
    expect((await db.from('todo_omschrijvingen').insert(rijenVoor.slice(0, 20))).error, 'MUST-ALLOW').toBeNull();
    expect((await db.from('todo_omschrijvingen').insert(rijenVoor.slice(20))).error).toBeNull();
    for (const wijziging of [{ tekst: 'ZZ nieuw' }, { gedeeld_met: null }]) {
      const alles = await db.from('todo_omschrijvingen').update(wijziging).eq('user_id', wie.id);
      expect(alles.error?.code, `een klein verzoek dat alles herschrijft: ${Object.keys(wijziging)[0]}`).toBe('23514');
    }

    for (const r of rijenVoor) {
      await zetGroep(wie, r.todo_id, groep);
      expect(code(await schrijfDeling(db, r.todo_id, groep))).toBe('ok');
    }
    await rpc(wie, 'verlaat_groep', { p_group_id: groep, p_bevestigd: true });
    expect(
      psql(`select count(*) from todo_omschrijvingen where user_id = '${wie.id}' and gedeeld_met is not null`).trim(),
    ).toBe('0');
  }, TIJD);

  describe('de omschrijving gaat alleen open met een eigen handeling', () => {
    it('een gedeelde taak deelt zijn omschrijving niet mee; delen en intrekken doen dat wel', async () => {
      const id = await volleTaak(alice, samen, false);
      expect(await omschrijvingen(bob, id), 'de omschrijving lift mee met de taak').toBe(0);

      expect(code(await schrijfDeling(los(alice), id, samen))).toBe('ok');
      const gelezen = await los(bob).from('todo_items').select(TAAKSELECT).eq('id', id).single();
      expect(gelezen.data, 'MUST-ALLOW: de keten van delen naar lezen').toMatchObject({
        todo_details: null,
        todo_omschrijvingen: { tekst: 'ZZ omschrijving', gedeeld_met: samen },
      });

      expect(code(await schrijfDeling(los(alice), id, null))).toBe('ok');
      expect(await omschrijvingen(bob, id)).toBe(0);
    }, TIJD);

    it('een nieuwe omschrijving kan niet gedeeld beginnen', async () => {
      const id = await taak(alice, 'ZZ nieuw', samen);
      const rij = { todo_id: id, user_id: alice.id, tekst: 'ZZ', gedeeld_met: samen };
      const nieuw = await los(alice).from('todo_omschrijvingen').insert(rij);
      expect(nieuw.error?.code).toBe('42501');
      const upsert = await los(alice).from('todo_omschrijvingen').upsert(rij);
      expect(upsert.error?.code).toBe('42501');
      expect(await omschrijvingen(alice, id)).toBe(0);

      // ⚠️ De grant en de policy weigeren allebei met 42501, dus het verzoek hierboven ziet niet welke van de twee
      //    wegvalt. De grant krijgt daarom een eigen toets.
      const recht = "select has_column_privilege('authenticated', 'public.todo_omschrijvingen', 'gedeeld_met', 'INSERT')";
      expect(psql(recht).trim(), 'gedeeld_met staat in de INSERT-grant').toBe('f');
    }, TIJD);

    it('hij gaat niet naar een andere groep dan de taak', async () => {
      const id = await volleTaak(alice, samen, false);
      expect(code(await schrijfDeling(los(alice), id, apart)), 'een andere eigen groep').toBe('42501');
      const prive = await volleTaak(alice, null, false);
      expect(code(await schrijfDeling(los(alice), prive, samen)), 'een prive taak').toBe('42501');
      expect([gedeeldMet(id), gedeeldMet(prive)]).toEqual(['null', 'null']);
    }, TIJD);

    describe('niet in een groep waar onbekenden of collega\'s in kunnen zitten (besluiten Quinten 23-12-2026)', () => {
      /**
       * Delen wordt geweigerd, en een deling die er toch staat leest niemand. De taak zelf blijft deelbaar, behalve in
       * een teamgroep (0384): daar zet deze opstelling hem langs de RPC heen, zodat de omschrijving los getoetst wordt.
       */
      async function weigertOmschrijving(groep: string, taakDeelbaar = true): Promise<void> {
        const id = await volleTaak(alice, taakDeelbaar ? groep : null, false);
        if (!taakDeelbaar) {
          psql(`select set_config('app.taak_gedeeld', '${id}', false);
                update todo_items set visibility = 'group', shared_group_id = '${groep}' where id = '${id}';`);
        }
        const vanBob = await bob.db.from('todo_items').select('body').eq('id', id);
        expect(vanBob.data?.length, 'de taak zelf').toBe(taakDeelbaar ? 1 : 0);

        expect(code(await schrijfDeling(los(alice), id, groep)), 'de UPDATE-policy').toBe('42501');
        psql(`update todo_omschrijvingen set gedeeld_met = '${groep}' where todo_id = '${id}'`);
        expect(gedeeldMet(id)).toBe(groep);
        expect(await omschrijvingen(bob, id), 'de SELECT-policy').toBe(0);
        expect(await omschrijvingen(alice, id), 'MUST-ALLOW: de eigenaar').toBe(1);
        expect(code(await schrijfDeling(los(alice), id, null)), 'MUST-ALLOW: weghalen').toBe('ok');
        // De naad met het scherm (QS8-908): wat de policy weigert, noemt `leesGeslotenGroepen()` dicht.
        expect(await dicht(groep), 'het scherm biedt hier geen schakelaar aan').toEqual([groep]);
      }

      async function dicht(groep: string): Promise<readonly string[] | null> {
        const { data } = await alice.db
          .from('groups')
          .select('id, organization_id, automatisch, ontdekbaar')
          .eq('id', groep)
          .single();
        return leesGeslotenGroepen(los(alice), [data as Parameters<typeof leesGeslotenGroepen>[1][number]]);
      }

      it('een gewone groep is niet dicht (MUST-ALLOW)', async () => {
        expect(await dicht(samen)).toEqual([]);
      }, TIJD);

      it('een teamgroep', async () => {
        await laatOrganisatieAanmaken(alice);
        const { organization_id: org } = (await rpc(alice, 'maak_organisatie', { p_naam: 'ZZ Details BV' })) as {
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
          await weigertOmschrijving(team, false);
        } finally {
          psql(`delete from groups where organization_id = '${org}';
                delete from organization_members where organization_id = '${org}';
                delete from organizations where id = '${org}';`);
        }
      }, TIJD);

      it('een automatisch gevormde groep', async () => {
        const groep = await maakGroep(alice, 'Automatisch', [bob]);
        psql(`update groups set klassement_aan = false, automatisch = true where id = '${groep}'`);
        await weigertOmschrijving(groep);
      }, TIJD);

      it('een groep die vindbaar wordt, ook nadat hij dat niet meer is', async () => {
        const groep = await maakGroep(alice, 'Vindbaar', [bob]);
        const eerder = await volleTaak(alice, groep, true);
        expect(await omschrijvingen(bob, eerder), 'MUST-ALLOW: vóór de wissel').toBe(1);

        psql(`update groups set categorie = 'fitness' where id = '${groep}'`);
        const zet = (naar: boolean) =>
          rpc(alice, 'zet_groepsontdekbaarheid', { p_group_id: groep, p_naar: naar, p_bevestigd: true });
        await zet(true);
        expect(await omschrijvingen(bob, eerder), 'een eerdere deling in een vindbare groep').toBe(0);
        await weigertOmschrijving(groep);

        await zet(false);
        expect(await omschrijvingen(bob, eerder), 'een eerdere deling, na het uitzetten').toBe(0);
        await weigertOmschrijving(groep);
      }, TIJD);

      it('een groep die vindbaar is zonder spoor in group_events', async () => {
        const groep = await maakGroep(alice, 'Zonder spoor', [bob]);
        psql(`update groups set klassement_aan = false, categorie = 'fitness', ontdekbaar = true where id = '${groep}'`);
        await weigertOmschrijving(groep);
      }, TIJD);
    });

    it('een vreemde en een lid van een andere groep van de eigenaar lezen niets', async () => {
      const id = await volleTaak(alice, samen, true);
      for (const wie of [carla, vreemde]) {
        expect(await omschrijvingen(wie, id)).toBe(0);
        expect(await details(wie, id)).toBe(0);
      }
      expect(await omschrijvingen(bob, id), 'MUST-ALLOW').toBe(1);
    }, TIJD);

    // QS8-908: een scherm dat nog "niet gedeeld" toont, schrijft niets in een omschrijving die intussen gedeeld is.
    it('bewerken met een verouderde deelstand raakt niets', async () => {
      const id = await volleTaak(alice, samen, true);
      const sleutel = { taakId: id, userId: alice.id };
      const uit = await schrijfOmschrijving(los(alice), sleutel, 'ZZ geheim', null);
      expect(uit).toEqual({ ok: false, fout: null });
      const { data } = await los(bob).from('todo_omschrijvingen').select('tekst').eq('todo_id', id).single();
      expect((data as { tekst: string }).tekst, 'de groep leest de nieuwe tekst niet').toBe('ZZ omschrijving');
    }, TIJD);

    it('bewerken laat de deling staan; leegmaken en opnieuw schrijven niet', async () => {
      const id = await volleTaak(alice, samen, true);
      const sleutel = { taakId: id, userId: alice.id };
      expect(code(await schrijfOmschrijving(los(alice), sleutel, 'ZZ aangepast', samen))).toBe('ok');
      expect(gedeeldMet(id)).toBe(samen);

      expect(code(await wisOmschrijving(los(alice), id))).toBe('ok');
      expect(code(await schrijfOmschrijving(los(alice), sleutel, 'ZZ opnieuw', null))).toBe('ok');
      expect(gedeeldMet(id)).toBe('null');
    }, TIJD);
  });

  describe('verandert het publiek van de taak, dan gaat de omschrijving dicht', () => {
    it('bij intrekken, en hij blijft dicht als de taak opnieuw gedeeld wordt', async () => {
      const id = await volleTaak(alice, samen, true);
      await zetGroep(alice, id, null);
      expect(gedeeldMet(id)).toBe('null');
      await zetGroep(alice, id, samen);
      expect(gedeeldMet(id)).toBe('null');
      expect(await omschrijvingen(bob, id)).toBe(0);
    }, TIJD);

    it('bij een andere groep leest geen van beide groepen hem', async () => {
      const id = await volleTaak(alice, samen, true);
      await zetGroep(alice, id, apart);
      expect(gedeeldMet(id)).toBe('null');
      expect([await omschrijvingen(bob, id), await omschrijvingen(carla, id)]).toEqual([0, 0]);
    }, TIJD);

    /**
     * ⚠️ De stand die een gelijktijdige schrijfactie kan achterlaten: de taak is prive en `gedeeld_met` staat nog.
     *    Twee grendels: de SELECT-policy toetst de taak opnieuw, en de trigger sluit ook bij opnieuw delen.
     */
    it('een achtergebleven deling is onleesbaar en gaat bij opnieuw delen niet vanzelf open', async () => {
      const id = await volleTaak(alice, samen, true);
      await zetGroep(alice, id, null);
      psql(`update todo_omschrijvingen set gedeeld_met = '${samen}' where todo_id = '${id}'`);
      expect(await omschrijvingen(bob, id), 'de policy leunt alleen op gedeeld_met').toBe(0);

      const sleutel = { taakId: id, userId: alice.id };
      expect(code(await schrijfOmschrijving(los(alice), sleutel, 'ZZ later', samen)), 'bewerken loopt vast').toBe('ok');
      expect(gedeeldMet(id)).toBe('null');
      psql(`update todo_omschrijvingen set gedeeld_met = '${samen}' where todo_id = '${id}'`);

      await zetGroep(alice, id, samen);
      expect(gedeeldMet(id), 'de deling ging open zonder handeling').toBe('null');
      expect(await omschrijvingen(bob, id)).toBe(0);
    }, TIJD);

    it('als de eigenaar de groep verlaat, en als de groep verdwijnt', async () => {
      const weg = await maakGroep(alice, 'Vertrek', [bob]);
      const vanBob = await volleTaak(bob, weg, true);
      expect(await omschrijvingen(alice, vanBob), 'de opstelling deelt niets').toBe(1);
      await rpc(bob, 'verlaat_groep', { p_group_id: weg, p_bevestigd: true });
      expect(gedeeldMet(vanBob)).toBe('null');
      expect(await omschrijvingen(alice, vanBob)).toBe(0);

      const vanAlice = await volleTaak(alice, weg, true);
      psql(`delete from groups where id = '${weg}'`);
      expect(gedeeldMet(vanAlice)).toBe('null');
      expect(await omschrijvingen(alice, vanAlice), 'MUST-ALLOW: de eigenaar houdt zijn tekst').toBe(1);
    }, TIJD);
  });

  it('wie uit de groep is, leest niets meer; een gearchiveerde groep leest door, net als bij de taak', async () => {
    const groep = await maakGroep(alice, 'Archief', [bob, carla]);
    const id = await volleTaak(alice, groep, true);
    await rpc(alice, 'verwijder_lid', { p_group_id: groep, p_user_id: carla.id, p_bevestigd: true });
    expect(await omschrijvingen(carla, id)).toBe(0);

    psql(`update groups set status = 'archived' where id = '${groep}'`);
    expect(await omschrijvingen(bob, id)).toBe(1);
  }, TIJD);

  describe('schrijven kan alleen bij je eigen taak', () => {
    /**
     * ⚠️ Het antwoord mag niet verklappen of een taak een datum heeft. En het moet van de policy komen (42501) en niet
     *    van de foreign key (23503): die weigert pas als alle rijen al geschreven zijn.
     */
    it('een ander krijgt bij elke taak dezelfde weigering, ook bij een die niet bestaat', async () => {
      const vol = await volleTaak(alice, samen, false);
      const kaal = await taak(alice, 'ZZ kaal', samen);
      const uit: string[] = [];
      for (const id of [vol, kaal, proefId(906)]) {
        const sleutel = { taakId: id, userId: bob.id };
        uit.push(code(await schrijfAfhandeldatum(los(bob), sleutel, DATUM)));
        uit.push(code(await schrijfOmschrijving(los(bob), sleutel, 'ZZ van Bob', null)));
      }
      expect(uit).toEqual(Array(6).fill('42501'));
    }, TIJD);

    it('de foreign key weigert een rij van een ander ook zonder de policy', () => {
      const poging = (tabel: string, kolom: string) =>
        psql(
          `do $$ begin insert into ${tabel} (todo_id, user_id${kolom}) ` +
            `select id, '${bob.id}'${kolom === '' ? '' : ", 'ZZ'"} from todo_items where user_id = '${alice.id}' limit 1; ` +
            `raise exception 'geland'; exception when foreign_key_violation then null; end $$`,
        );
      expect(() => poging('todo_details', '')).not.toThrow();
      expect(() => poging('todo_omschrijvingen', ', tekst')).not.toThrow();
    });

    it('en op naam van de eigenaar of in zijn rij kan hij ook niets', async () => {
      const id = await volleTaak(alice, samen, true);
      const kaal = await taak(alice, 'ZZ kaal twee', samen);
      const db = los(bob);
      const alsAlice = { taakId: kaal, userId: alice.id };
      expect(code(await schrijfAfhandeldatum(db, alsAlice, DATUM))).toBe('42501');
      expect(code(await schrijfOmschrijving(db, alsAlice, 'ZZ', null))).toBe('42501');
      expect(code(await schrijfDeling(db, id, null))).toBe('nul rijen');
      await wisOmschrijving(db, id);
      const tekst = await db.from('todo_omschrijvingen').update({ tekst: 'ZZ gekaapt' }).eq('todo_id', id).select('todo_id');
      expect(tekst.data).toEqual([]);
      expect(psql(`select tekst from todo_omschrijvingen where todo_id = '${id}'`).trim()).toBe('ZZ omschrijving');
    }, TIJD);
  });

  it('de tekstgrenzen zijn die van de rest van de groepszichtbare tekst', async () => {
    const id = await taak(alice, 'ZZ grenzen');
    const db = los(alice);
    const poging = async (tekst: string) => {
      await wisOmschrijving(db, id);
      return code(await schrijfOmschrijving(db, { taakId: id, userId: alice.id }, tekst, null));
    };
    expect(await poging('a\u202Eb'), 'bidi').toBe('23514');
    expect(await poging('a\u200Bb'), 'nulpixel').toBe('23514');
    for (const leeg of ['', '   ', '\n', '\u00A0', '\u3000']) expect(await poging(leeg), 'leeg').toBe('23514');
    expect(await poging('a'.repeat(2001)), 'te lang').toBe('23514');
    expect(await poging('\u{1F600}'.repeat(2000)), 'MUST-ALLOW: 2000 codepunten').toBe('ok');
    expect(await poging('regel een\nregel twee'), 'MUST-ALLOW: alinea').toBe('ok');

    const datum = (d: string | null) => schrijfAfhandeldatum(db, { taakId: id, userId: alice.id }, d);
    expect(code(await datum('2101-01-01'))).toBe('23514');
    expect(code(await datum('infinity'))).toBe('23514');
    expect(code(await datum('2020-01-01')), 'MUST-ALLOW: te laat mag').toBe('ok');
    expect(code(await datum(null)), 'MUST-ALLOW: weer wissen').toBe('ok');
  }, TIJD);

  it('een datum of omschrijving raakt de taak, de punten en de reeks niet', async () => {
    const id = await taak(alice, 'ZZ stil', samen);
    const stand = () =>
      psql(
        `select (select updated_at from todo_items where id = '${id}'), ` +
          `(select count(*) from points_ledger where user_id = '${alice.id}'), ` +
          `(select count(*) from user_streaks where user_id = '${alice.id}'), ` +
          `(select count(*) from completion_approvals where subject_id = '${alice.id}')`,
      ).trim();
    const voor = stand();
    const sleutel = { taakId: id, userId: alice.id };
    await schrijfAfhandeldatum(los(alice), sleutel, DATUM);
    await schrijfAfhandeldatum(los(alice), sleutel, '2027-02-02');
    await schrijfOmschrijving(los(alice), sleutel, 'ZZ een', null);
    await schrijfOmschrijving(los(alice), sleutel, 'ZZ twee', null);
    await schrijfDeling(los(alice), id, samen);
    expect(stand()).toBe(voor);
  }, TIJD);

  it('De Lijst komt in de volgorde van de datalaag, en alleen met je eigen taken', async () => {
    const wie = vreemde;
    const ids: Record<string, string> = {};
    for (const naam of ['zonder', 'later', 'eerder', 'klaar']) ids[naam] = await taak(wie, naam);
    await schrijfAfhandeldatum(los(wie), { taakId: ids.later ?? '', userId: wie.id }, '2027-06-01');
    await schrijfAfhandeldatum(los(wie), { taakId: ids.eerder ?? '', userId: wie.id }, '2027-03-01');
    await schrijfAfhandeldatum(los(wie), { taakId: ids.klaar ?? '', userId: wie.id }, '2027-01-01');
    await wie.db.from('todo_items').update({ done_at: '2026-12-23T08:00:00Z' }).eq('id', ids.klaar ?? '');

    const lijst = await leesTaken(los(wie), wie.id, { van: 0, tot: 19 });
    expect(lijst.error).toBeNull();
    expect(lijst.count).toBe(4);
    expect((lijst.data ?? []).map((r) => r.body)).toEqual(['eerder', 'later', 'zonder', 'klaar']);
    expect(lijst.data?.[0]?.todo_details).toEqual({ afhandeldatum: '2027-03-01', foto_id: null });
    expect(lijst.data?.[2]?.todo_details, 'geen rij is null en geen lijst').toBeNull();

    await taak(alice, 'ZZ voor de groep', samen);
    await taak(bob, 'ZZ van Bob zelf');
    const vanBob = await leesTaken(los(bob), bob.id, { van: 0, tot: 19 });
    const eigen = psql(`select count(*) from todo_items where user_id = '${bob.id}'`).trim();
    expect(vanBob.count, 'gedeelde taken van een ander staan in Bobs lijst').toBe(Number(eigen));
    expect((vanBob.data ?? []).map((r) => r.body)).toContain('ZZ van Bob zelf');
  }, TIJD);

  it('taakVolgorde() geeft dezelfde volgorde als de server, op dezelfde rijen', async () => {
    const wie = carla;
    // De naam zegt de plek niet; datum, order_index en afvinkmoment door elkaar (QS8-907).
    const rijen: [string, number, string | null, string | null][] = [
      ['a', 3, null, null],
      ['b', 1, null, null],
      ['c', 2, '2027-06-01', null],
      ['d', 5, '2027-03-01', null],
      ['e', 4, '2027-03-01', null],
      ['f', 0, '2027-01-01', '2026-12-22T08:00:00.5Z'],
      ['g', 6, null, '2026-12-22T08:00:00Z'],
    ];
    for (const [naam, order, datum, klaar] of rijen) {
      const id = await taak(wie, `volg-${naam}`);
      await wie.db.from('todo_items').update({ order_index: order, done_at: klaar }).eq('id', id);
      if (datum) await schrijfAfhandeldatum(los(wie), { taakId: id, userId: wie.id }, datum);
    }

    const lijst = await leesTaken(los(wie), wie.id, { van: 0, tot: 19 });
    expect(lijst.error).toBeNull();
    const server = (lijst.data ?? []).map((r) => r.body);
    const client = (lijst.data ?? [])
      .map((r) => ({ ...r, afhandeldatum: r.todo_details?.afhandeldatum ?? null }))
      .reverse()
      .sort(taakVolgorde)
      .map((r) => r.body);

    expect(server).toEqual(['e', 'd', 'c', 'b', 'a', 'g', 'f'].map((n) => `volg-${n}`));
    expect(client).toEqual(server);
  }, TIJD);

  it('een taak weggooien of een account verwijderen laat geen rij achter', async () => {
    const tel = (waar: string) =>
      psql(
        `select (select count(*) from todo_details where ${waar}) + (select count(*) from todo_omschrijvingen where ${waar})`,
      ).trim();

    const id = await volleTaak(alice, samen, true);
    expect(tel(`todo_id = '${id}'`)).toBe('2');
    await alice.db.from('todo_items').delete().eq('id', id);
    expect(tel(`todo_id = '${id}'`)).toBe('0');

    const vertrekker = await createTestUser('details-weg');
    await volleTaak(vertrekker, null, false);
    expect(tel(`user_id = '${vertrekker.id}'`)).toBe('2');
    await rpc(vertrekker, 'verwijder_mijn_account', {});
    expect(tel(`user_id = '${vertrekker.id}'`)).toBe('0');
  }, TIJD);
});

/** Zonder database: de datalaag leest de twee velden echt mee. */
it('de select van De Lijst noemt beide tabellen', () => {
  const api = readFileSync(fileURLToPath(new URL('../../src/modules/todos/api.ts', import.meta.url)), 'utf8');
  expect(TAAKSELECT).toContain('todo_details(afhandeldatum, foto_id)');
  expect(TAAKSELECT).toContain('todo_omschrijvingen(tekst, gedeeld_met)');
  expect(api, 'fetchTaken() gaat niet meer langs leesTaken()').toMatch(/await leesTaken\(/);
});
