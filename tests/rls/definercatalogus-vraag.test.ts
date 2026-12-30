import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als de scripttoetsen.
import { ontleed, tekstbeeld, vergelijk, VRAAG } from '../../scripts/definercatalogus-controle.mjs';
import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De naad tussen `VRAAG` en `ontleed()` van `definercatalogus:controle` (QS8-1096).
 *
 * ⚠️⚠️ **Waarom deze toets bestaat (security-review, M3).** De scripttoets voedt
 *    `vergelijk()` met lijsten die met de hand gemaakt zijn. Dat toetst het oordeel,
 *    niet de vraag: twee van de vier wegen die de review vond (een tab in een naam,
 *    een type `public.uuid`) zaten precies tussen wat de catalogus teruggeeft en wat
 *    de lezer ervan maakt. Hier gaat elke route als echt object de database in, in
 *    een transactie die teruggedraaid wordt, en gaat de echte uitvoer van `VRAAG`
 *    door `ontleed()` en `vergelijk()`.
 *
 * ⚠️⚠️ **Gemeten tegen een nulmeting, niet tegen leeg.** De stack is opgebouwd uit
 *    dezelfde migraties en steiger, maar andere RLS-toetsen laten hun eigen hulpen
 *    achter in het schema `testhulp` (📏 30-12-2026: `testhulp.naam_zoals_voor_0447()`,
 *    een definer). De controle zelf bouwt een eigen database en ziet die nooit. Hier
 *    telt dus alleen wat een route tóévoegt aan de meldingen van vóór de route, en de
 *    nulmeting mag niets anders noemen dan `testhulp`.
 */

const TEST_TIMEOUT = 60_000;

const beschikbaar = stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'is_group_member'", import.meta.url);

/** Alle meldingen van de controle met `opzet` in een teruggedraaide transactie. */
function alleMeldingen(opzet: string): string[] {
  const uitvoer = psqlMetInvoer(`begin;\n${opzet}\nset local search_path = pg_catalog;\n${VRAAG};\nrollback;\n`);
  const regel = uitvoer.split('\n').find((r) => r.startsWith('['));
  return vergelijk(ontleed(regel ?? ''), tekstbeeld());
}

/** Wat `opzet` toevoegt aan de nulmeting. */
function meldingenNa(opzet: string): string[] {
  const ervoor = new Set(alleMeldingen(''));
  return alleMeldingen(opzet).filter((m) => !ervoor.has(m));
}

const DEFINER = (naam: string, args = '') =>
  `do $$ begin execute 'create function public.${naam}(${args}) returns setof public.points_ledger language sql secur' || 'ity de' || 'finer set search_path = '''' as ''select * from public.points_ledger'''; end $$;`;

describe.skipIf(!beschikbaar)('de vraag van definercatalogus:controle op de echte catalogus', () => {
  it(
    'is groen op het schema zoals de migraties het opbouwen',
    () => {
      // ⚠️ Zonder deze toets is een nulmeting vol ruis een groene basis voor alles erna.
      expect(alleMeldingen('').filter((m) => !m.startsWith('`testhulp.'))).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'ziet een definer uit dynamische SQL',
    () => {
      expect(meldingenNa(DEFINER('ijk_dynamisch'))).toEqual([expect.stringContaining('`ijk_dynamisch()` is SECURITY DEFINER')]);
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een tab in de naam niet samenvallen met een bestaande sleutel (K1)',
    () => {
      const uit = meldingenNa(DEFINER(`"shares_group_with_user' || chr(9) || 'uuid"`));
      expect(uit).toEqual([expect.stringContaining('is SECURITY DEFINER in de database')]);
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een type public.uuid niet samenvallen met uuid (K2)',
    () => {
      const uit = meldingenNa(`create domain public.uuid as text;\n${DEFINER('is_group_member', 'p public.uuid')}`);
      expect(uit).toEqual(
        expect.arrayContaining([
          expect.stringContaining('`is_group_member(uuid)` staat meer dan eens'),
          expect.stringContaining('type public.uuid heeft de naam van een ingebouwd type'),
        ]),
      );
    },
    TEST_TIMEOUT,
  );

  it(
    'ziet een view in information_schema en een view die aan een extensie hangt (K3)',
    () => {
      const uit = meldingenNa(
        'create view information_schema.ijk_lek as select * from public.points_ledger;\n' +
          'create schema ijk_verstopt;\ncreate view ijk_verstopt.v as select 1 as x;\n' +
          'alter extension pgcrypto add view ijk_verstopt.v;',
      );
      expect(uit).toHaveLength(2);
      expect(uit).toEqual(
        expect.arrayContaining([
          expect.stringContaining('view `information_schema.ijk_lek` leest als zijn eigenaar'),
          expect.stringContaining('view `ijk_verstopt.v` leest als zijn eigenaar'),
        ]),
      );
    },
    TEST_TIMEOUT,
  );

  it(
    'ziet een rule op een tabel (K4)',
    () => {
      const uit = meldingenNa(
        'create table public.ijk_lokaas (x text);\n' +
          'create rule ijk_lees as on insert to public.ijk_lokaas do instead select id::text from public.points_ledger;',
      );
      expect(uit).toEqual([expect.stringMatching(/^rule ijk_lees op public\.ijk_lokaas/)]);
    },
    TEST_TIMEOUT,
  );

  it(
    'ziet een rule die tot _RETURN hernoemd is, een rule op een tabel uit initdb, overerving en een geschaduwde typenaam (ronde 2)',
    () => {
      const uit = meldingenNa(
        'create table public.ijk_lokaas2 (x text);\n' +
          'create rule ijk_r as on insert to public.ijk_lokaas2 do instead select id::text from public.points_ledger;\n' +
          "update pg_catalog.pg_rewrite set rulename = '_RETURN' where rulename = 'ijk_r';\n" +
          'create rule ijk_r2 as on insert to information_schema.sql_features do instead select id::text from public.points_ledger;\n' +
          'create table public.ijk_ouder (like public.points_ledger);\nalter table public.points_ledger inherit public.ijk_ouder;\n' +
          'create domain public."integer" as text;',
      );
      expect(uit).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^rule _RETURN op public\.ijk_lokaas2/),
          expect.stringMatching(/^rule ijk_r2 op information_schema\.sql_features/),
          expect.stringMatching(/^overerving public\.points_ledger erft van public\.ijk_ouder/),
          expect.stringMatching(/^type public\."integer" heeft de naam/),
        ]),
      );
    },
    TEST_TIMEOUT,
  );

  it(
    'ziet een tabel, view of functie die aan een clientrol gegeven is (F3)',
    () => {
      const uit = meldingenNa(
        'create table public.ijk_geheim (x text);\nalter table public.ijk_geheim owner to authenticated;\n' +
          "create function public.ijk_f() returns int language sql as 'select 1';\nalter function public.ijk_f() owner to anon;",
      );
      expect(uit).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^eigenaar: relatie public\.ijk_geheim is van authenticated/),
          expect.stringMatching(/^eigenaar: routine public\.ijk_f\(\) is van anon/),
        ]),
      );
    },
    TEST_TIMEOUT,
  );

  it(
    'ziet een aggregaat op een definer, een extensie in public en een veranderde registerview',
    () => {
      const uit = meldingenNa(
        "create function public.ijk_s(integer, integer) returns integer language sql security definer set search_path = '' as 'select $1 + $2';\n" +
          'create aggregate public.ijk_agg(integer) (sfunc = public.ijk_s, stype = integer);\n' +
          'create extension citext schema public;\n' +
          'create or replace view public.mijn_profiel with (security_invoker = false, security_barrier = true) as ' +
          'select p.* from public.profiles p where p.id = auth.uid() or true;',
      );
      expect(uit).toEqual(
        expect.arrayContaining([
          expect.stringContaining('`ijk_s(integer, integer)` is SECURITY DEFINER'),
          expect.stringMatching(/^aggregaat public\.ijk_agg\(integer\)/),
          'extensie in public — citext staat zelf in public',
          expect.stringContaining('view `public.mijn_profiel` leest als eigenaar en zijn definitie is veranderd'),
        ]),
      );
    },
    TEST_TIMEOUT,
  );
});
