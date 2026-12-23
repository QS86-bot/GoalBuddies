import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { nl } from '../../src/shared/i18n/nl';

import { createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, psqlMetInvoer } from './psql-stack';

/**
 * De naam van een automatisch gevormde groep, en een doel zonder streefdatum — QS8-1029, migratie 0419.
 *
 * ⚠️⚠️ **De beloftes (besluit Quinten 23-12-2026):**
 *    F1. Een automatisch gevormde groep heet "Buddygroep <categorie>" met de Nederlandse categorienaam uit `nl.ts`,
 *        dus "Buddygroep Sport" en niet "Buddygroep Fitness". Bestaande automatische groepen krijgen die naam ook.
 *    F2. `zoek_buddies_aan()` geeft bij een doel zonder streefdatum `no_target_date`, en `expired` alleen bij een
 *        datum die er is en verstreken is.
 *
 * ⚠️ **Drie naden, elk apart:**
 *    1. de catalogus in SQL (`buddygroepnaam()`) tegen de catalogus in `nl.ts`, voor élke categorie die
 *       `goals_category_valid` kent. Een categorie erbij of een label dat verandert, is hier rood;
 *    2. de matcher tegen de catalogus: wat `vorm_een_buddygroep()` echt in `groups` zet;
 *    3. de hernoeming in 0419 tegen dezelfde lijst categorieën: per categorie een groep met de oude naam, en de
 *       migratie twee keer afgespeeld (idempotent), met twee groepen die hij met rust moet laten.
 *
 * IJKING (23-12-2026), mutatie per grendel, tegen de lokale stack met 0419:
 *   - in `buddygroepnaam()` `'Sport'` → `'Fitness'`: "elke categorie heet zoals in nl.ts", "de matcher zet de
 *     Nederlandse naam" en "elke oude naam wordt omgezet" vallen om; de twee over de streefdatum blijven groen.
 *   - in de hernoeming `self_care` uit de array gehaald: precies "elke oude naam wordt omgezet" valt om.
 *   - in de hernoeming `where g.automatisch` weggehaald: precies "een gewone groep met die naam blijft staan" valt om.
 *   - in `zoek_buddies_aan()` de tak `no_target_date` weggehaald (terug naar 0368): precies "zonder streefdatum" valt
 *     om; "verstreken" blijft groen.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 240_000;

const MIGRATIE = join(
  __dirname,
  '../../supabase/migrations/0419_een_automatische_groep_heet_naar_haar_nederlandse_categorie.sql',
);

const gebruikers: TestUser[] = [];
const groepen: string[] = [];

function lijst(wie: readonly TestUser[]): string {
  return wie.map((u) => `'${u.id}'::uuid`).join(',');
}

/** Elke categorie die de database toelaat, gelezen uit de CHECK en niet overgetypt. */
function categorieen(): string[] {
  const def = psql(
    `select pg_get_constraintdef(oid) from pg_constraint
      where conrelid = 'public.goals'::regclass and conname = 'goals_category_valid'`,
  );
  return [...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1] as string);
}

function nederlands(categorie: string): string {
  const sleutel = `categorie.${categorie}` as keyof typeof nl;
  const label = nl[sleutel];
  if (typeof label !== 'string') throw new Error(`geen label voor ${categorie} in nl.ts`);
  return `Buddygroep ${label}`;
}

/** De naam zoals de matcher hem vóór 0419 maakte. */
function oudeNaam(categorie: string): string {
  return psql(`select 'Buddygroep ' || initcap(replace('${categorie}', '_', ' '))`);
}

function maakGroep(naam: string, automatisch: boolean): string {
  const id = psql(
    `insert into groups (name, created_by, invite_code, invite_revoked, huddle_day, tz, zichtbaarheid, ontdekbaar,
                         automatisch)
     values ('${naam.replace(/'/g, "''")}', null, generate_invite_code(), true, 0, 'Europe/Amsterdam', 'beschermd',
             false, ${automatisch})
     returning id`,
  )
    .split('\n')[0]
    ?.trim();
  if (!id) throw new Error(`groep ${naam} niet gemaakt`);
  groepen.push(id);
  registreerGroep(id);
  // ⚠️ Met een lid: `removeTestUsers()` van een bestand dat hiernaast draait, werpt op elke groep zonder leden van na
  //    zijn start, en ziet deze groepen anders vóór ons eigen `afterAll`.
  psql(`insert into group_members (group_id, user_id, role, status) values ('${id}', '${lid()}', 'member', 'active')`);
  return id;
}

function lid(): string {
  const eerste = gebruikers[0];
  if (!eerste) throw new Error('geen testgebruiker');
  return eerste.id;
}

function naamVan(groupId: string): string {
  return psql(`select name from groups where id = '${groupId}'`);
}

/**
 * `zoek_buddies_aan()` als `wie`, op een doel met deze streefdatum, in een transactie die terugrolt.
 *
 * ⚠️⚠️ **`goals.target_date` is NOT NULL, sinds 0001.** 📏 Een doel zonder streefdatum bestaat dus vandaag niet, en
 *    de tak `no_target_date` is niet te bereiken langs een client. Hij is gebouwd omdat Quinten F2 = A koos; deze
 *    toets haalt de NOT NULL weg binnen de transactie, zodat de tak gemeten wordt in plaats van aangenomen. Wordt
 *    de streefdatum ooit optioneel, dan is dit de tak die dan afgaat.
 */
function zoekMetDatum(wie: TestUser, datum: string | null): string {
  const uit = psqlMetInvoer(`
    begin;
    alter table goals alter column target_date drop not null;
    with doel as (
      insert into goals (owner_id, title, category, target_date)
      values ('${wie.id}', 'buddygroepnaam-datum', 'fitness', ${datum === null ? 'null' : `'${datum}'::date`})
      returning id, owner_id
    ), antwoord as (
      insert into doel_gevoeligheid (goal_id, user_id, antwoord) select id, owner_id, 'nee' from doel
    )
    select set_config('test.doel', (select id::text from doel), true);
    select set_config('request.jwt.claims', '{"sub":"${wie.id}","role":"authenticated"}', true);
    set local role authenticated;
    select 'reden=' || (public.zoek_buddies_aan(current_setting('test.doel')::uuid, true) ->> 'reason');
    rollback;`);
  const regel = uit.split('\n').find((r) => r.startsWith('reden='));
  if (!regel) throw new Error(`geen reden in: ${uit}`);
  return regel.slice('reden='.length);
}

describe.skipIf(!rlsTestsConfigured)('de naam van een automatische groep en een doel zonder datum — QS8-1029', () => {
  beforeAll(async () => {
    for (let i = 0; i < 4; i++) gebruikers.push(await createTestUser(`buddygroepnaam-${i}`));
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    const iedereen = lijst(gebruikers);
    psql(`delete from groups g where g.automatisch and exists (
            select 1 from group_members m where m.group_id = g.id and m.user_id = any(array[${iedereen}]))`);
    if (groepen.length > 0) psql(`delete from groups where id = any(array[${groepen.map((g) => `'${g}'::uuid`).join(',')}])`);
    psql(`delete from goal_match_queue where user_id = any(array[${iedereen}])`);
    psql(`delete from goals where owner_id = any(array[${iedereen}])`);
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('elke categorie heet zoals in nl.ts', () => {
    const alle = categorieen();
    expect(alle.length).toBeGreaterThanOrEqual(12);
    for (const categorie of alle) {
      expect(psql(`select public.buddygroepnaam('${categorie}')`), categorie).toBe(nederlands(categorie));
    }
  });

  it(
    'de matcher zet de Nederlandse naam in groups',
    () => {
      const drie = gebruikers.slice(0, 3);
      const rijen = psql(`
        with gebruiker as (
          select u, ord from unnest(array[${lijst(drie)}]) with ordinality as t(u, ord)
        ), nieuw as (
          insert into goals (owner_id, title, category, target_date)
          select g.u, 'buddygroepnaam-' || g.ord, 'fitness', current_date + 40 from gebruiker g
          returning id, owner_id
        ), antwoord as (
          insert into doel_gevoeligheid (goal_id, user_id, antwoord) select id, owner_id, 'nee' from nieuw
        ), rij as (
          insert into goal_match_queue (goal_id, user_id, status, created_at, expires_at)
          select n.id, n.owner_id, 'wachtend', now() - interval '1 hour' + make_interval(secs => g.ord),
                 now() + interval '13 days'
          from nieuw n join gebruiker g on g.u = n.owner_id
          returning id
        )
        select string_agg(id::text, ',') from rij`)
        .split(',')
        .map((r) => `'${r.trim()}'::uuid`);

      const groep = psql(`select coalesce(public.vorm_een_buddygroep(array[${rijen.join(',')}])::text, '')`);
      expect(groep).not.toBe('');
      expect(naamVan(groep)).toBe('Buddygroep Sport');
    },
    TEST_TIMEOUT,
  );

  it(
    'elke oude naam wordt omgezet, ook bij een tweede run, en een andere naam blijft staan',
    () => {
      const alle = categorieen();
      const perCategorie = alle.map((c) => ({ categorie: c, id: maakGroep(oudeNaam(c), true) }));
      const gewoon = maakGroep('Buddygroep Fitness', false);
      const hernoemd = maakGroep('Onze sportclub', true);

      psqlMetInvoer(readFileSync(MIGRATIE, 'utf8'));
      psqlMetInvoer(readFileSync(MIGRATIE, 'utf8'));

      for (const { categorie, id } of perCategorie) {
        expect(naamVan(id), categorie).toBe(nederlands(categorie));
      }
      expect(naamVan(gewoon), 'een gewone groep met die naam blijft staan').toBe('Buddygroep Fitness');
      expect(naamVan(hernoemd)).toBe('Onze sportclub');
    },
    TEST_TIMEOUT,
  );

  it('zonder streefdatum: no_target_date; met een verstreken datum: expired', () => {
    const wie = gebruikers[3] as TestUser;
    expect(zoekMetDatum(wie, null)).toBe('no_target_date');

    const verstreken = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    expect(zoekMetDatum(wie, verstreken)).toBe('expired');
  });

  it('de NOT NULL op goals.target_date staat er nog, en dat is waarom de tak hierboven vandaag stil is', () => {
    expect(
      psql(`select attnotnull from pg_attribute where attrelid = 'public.goals'::regclass and attname = 'target_date'`),
    ).toBe('t');
  });
});
