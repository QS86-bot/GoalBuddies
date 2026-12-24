import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';
import { proefCode, proefId } from './proefid';

/**
 * Een naam komt niet meer uit het mailadres — QS8-1074, migratie 0447.
 *
 * Besluit Quinten (24-12-2026): leeg tot de naamstap; zonder naam niet in een groep en niet in het
 * koppelen, afgedwongen in de database; bestaande namen die precies het adresdeel zijn, worden
 * leeggemaakt.
 *
 * ⚠️⚠️ **Elke opstelling hier zet de naamfixture uit** (`testhulp.geen_naam`, zie
 *    `naam-voor-testgebruikers.ts`). Die fixture geeft testgebruikers in de rest van de suite de
 *    oude naam. Zonder het uitzetten toetst dit bestand die fixture en niet 0447.
 *
 * ⚠️ Ijking (24-12-2026, met de hand, één mutatie per grendel):
 *    - `display_name` weer uit het adres in `handle_new_user()` → "een nieuw account" valt om.
 *    - `lid_heeft_een_naam()` laat alles door → "geen lid zonder naam" valt om.
 *    - `naam_blijft_staan()` laat alles door → "een naam gaat niet terug naar leeg" valt om.
 *    - `wachtende_heeft_een_naam()` laat alles door → "niet in de wachtrij" valt om.
 *    - de twee regels uit `vorm_buddygroepen()` weg → "de matcher slaat hem over" valt om.
 *    - de `where … = schone_naam(split_part(…))` in stap 3 weg → "het leegmaken" valt om.
 *    - `schrijver_bestaat` in `groepsuitdaging()` altijd `false` → "de schrijver bestaat nog" valt om.
 *    - de naamtoets uit `vraag_lidmaatschap_aan()` → "geen aanvraag" valt om.
 *    - de naamtoets uit `beslis_lidmaatschapsverzoek()` → "een nette weigering" valt om.
 *    Elke mutatie liet precies de genoemde toets omvallen (en `handle_new_user()` ook de drie die op een nieuw
 *    account zonder naam leunen); daarna is 0447 opnieuw afgespeeld.
 */

const beschikbaar = stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'lid_heeft_een_naam'", import.meta.url);

const ZONDER = "select set_config('testhulp.geen_naam', 'aan', true);";

const A = proefId(0x1741);
const B = proefId(0x1742);
const C = proefId(0x1743);
const D = proefId(0x1744);
const GROEP = proefId(0x174a);

/** Eén transactie die terugrolt; de laatste regel die met `uit|` begint is de uitkomst. */
function meet(sql: string): string {
  const uit = psqlMetInvoer(`begin;\n${ZONDER}\n${sql}\nrollback;\n`);
  const regel = uit.split('\n').reverse().find((r) => r.startsWith('uit|'));
  return regel === undefined ? '' : regel.slice(4);
}

/** De foutmelding van een statement dat moet weigeren, of `geen fout`. */
function weigering(opstelling: string, statement: string): string {
  return meet(`
    ${opstelling}
    create temp table uitkomst (t text) on commit drop;
    do $$
    begin
      ${statement};
      insert into uitkomst values ('geen fout');
    exception when others then
      insert into uitkomst values (sqlerrm);
    end $$;
    select 'uit|' || t from uitkomst;
  `);
}

function gebruiker(id: string, email: string, naam: string | null): string {
  const zet = naam === null ? '' : `update profiles set display_name = '${naam}' where id = '${id}';`;
  return `insert into auth.users (id, email) values ('${id}', '${email}'); ${zet}`;
}

const GROEP_SQL = `insert into groups (id, name, created_by, status, invite_code, categorie)
  values ('${GROEP}', 'Naam1074', '${A}', 'active', '${proefCode('naam1074', 1)}', 'other');`;

describe.skipIf(!beschikbaar)('een naam komt niet meer uit het mailadres (QS8-1074)', () => {
  it('een nieuw account heeft geen naam, ook niet met een plus-adres of een naam van een provider', () => {
    expect(meet(`${gebruiker(A, 'piet.jansen+test@example.test', null)}
      select 'uit|' || coalesce(display_name, '∅') from profiles where id = '${A}';`)).toBe('∅');
    expect(meet(`insert into auth.users (id, email, raw_user_meta_data)
        values ('${A}', 'x@example.test', '{"full_name": "Piet Google", "name": "Piet"}');
      select 'uit|' || coalesce(display_name, '∅') from profiles where id = '${A}';`)).toBe('∅');
  });

  it('geen lid van een groep zonder naam, en met een naam wel', () => {
    const opstelling = `${gebruiker(A, 'a1074@example.test', 'Anna')} ${gebruiker(B, 'b1074@example.test', null)} ${GROEP_SQL}`;
    expect(weigering(opstelling, `insert into group_members (group_id, user_id, role, status) values ('${GROEP}', '${B}', 'member', 'active')`)).toBe('naam_ontbreekt');
    expect(weigering(opstelling, `insert into group_members (group_id, user_id, role, status) values ('${GROEP}', '${A}', 'admin', 'active')`)).toBe('geen fout');
  });

  it('wie al lid was en zijn naam kwijtraakte, blijft lid en kan vertrekken, maar komt niet terug', () => {
    const opstelling = `${gebruiker(A, 'a1074@example.test', 'Anna')} ${gebruiker(B, 'b1074@example.test', 'Bert')} ${GROEP_SQL}
      insert into group_members (group_id, user_id, role, status) values ('${GROEP}', '${A}', 'admin', 'active'), ('${GROEP}', '${B}', 'member', 'active');
      alter table profiles disable trigger profiles_naam_blijft;
      update profiles set display_name = null where id = '${B}';
      alter table profiles enable trigger profiles_naam_blijft;`;
    expect(weigering(opstelling, `update group_members set role = 'member' where user_id = '${B}' and group_id = '${GROEP}'`)).toBe('geen fout');
    expect(weigering(opstelling, `update group_members set status = 'inactive' where user_id = '${B}' and group_id = '${GROEP}'`)).toBe('geen fout');
    expect(weigering(`${opstelling} update group_members set status = 'inactive' where user_id = '${B}' and group_id = '${GROEP}';`,
      `update group_members set status = 'active' where user_id = '${B}' and group_id = '${GROEP}'`)).toBe('naam_ontbreekt');
  });

  it('een naam die er is, gaat niet terug naar leeg — ook niet voor de eigenaar via PostgREST-rechten', () => {
    const opstelling = gebruiker(A, 'a1074@example.test', 'Anna');
    expect(weigering(opstelling, `update profiles set display_name = null where id = '${A}'`)).toBe('naam_kan_niet_leeg');
    const claims = JSON.stringify({ sub: A, role: 'authenticated' }).replace(/'/g, "''");
    expect(weigering(`${opstelling} select set_config('request.jwt.claims', '${claims}', true); set local role authenticated;`,
      `update profiles set display_name = null where id = '${A}'`)).toBe('naam_kan_niet_leeg');
  });

  it('zonder naam niet in de wachtrij van het koppelen', () => {
    const opstelling = `${gebruiker(B, 'b1074@example.test', null)}
      insert into goals (id, owner_id, title, category, target_date) values ('${D}', '${B}', 'koppel1074', 'creativity', current_date + 40);`;
    expect(weigering(opstelling, `insert into goal_match_queue (goal_id, user_id, status, expires_at) values ('${D}', '${B}', 'wachtend', now() + interval '13 days')`)).toBe('naam_ontbreekt');
  });

  it('de matcher slaat een wachtende zonder naam over, en vormt de groep van de anderen', () => {
    const ids = [A, B, C, D];
    const opstelling = `
      ${gebruiker(A, 'a1074@example.test', 'Anna')} ${gebruiker(B, 'b1074@example.test', 'Bert')}
      ${gebruiker(C, 'c1074@example.test', 'Cor')} ${gebruiker(D, 'd1074@example.test', 'Dirk')}
      update profiles set week_start_day = 4 where id in (${ids.map((i) => `'${i}'`).join(',')});
      with nieuw as (
        insert into goals (owner_id, title, category, target_date)
        select u, 'matcher1074', 'creativity', current_date + 40 from unnest(array[${ids.map((i) => `'${i}'::uuid`).join(',')}]) u
        returning id, owner_id
      ), antwoord as (
        insert into doel_gevoeligheid (goal_id, user_id, antwoord) select id, owner_id, 'nee' from nieuw
      )
      insert into goal_match_queue (goal_id, user_id, status, created_at, expires_at)
      select id, owner_id, 'wachtend', now() - interval '1 hour', now() + interval '13 days' from nieuw;
      -- A was het eerst en raakt daarna zijn naam kwijt, zoals in stap 3 van 0447.
      update goal_match_queue set created_at = now() - interval '2 hours' where user_id = '${A}';
      alter table profiles disable trigger profiles_naam_blijft;
      update profiles set display_name = null where id = '${A}';
      alter table profiles enable trigger profiles_naam_blijft;`;
    const uit = meet(`${opstelling}
      -- ⚠️ Twee statements: binnen één select ziet een subquery de schrijfacties van de functie
      --    niet (de snapshot is van het begin van het statement).
      create temp table gevormd on commit drop as select public.vorm_buddygroepen(current_date, 20) ->> 'gevormd' as n;
      select 'uit|' || (select n from gevormd) || '|'
        || (select coalesce(string_agg(q.status, ','), '') from goal_match_queue q where q.user_id = '${A}') || '|'
        || (select count(*) from group_members m where m.user_id = any(array['${B}'::uuid, '${C}', '${D}']));`);
    expect(uit).toBe('1|wachtend|3');
  });

  it('het leegmaken van 0447 raakt precies de namen die het adresdeel zijn', () => {
    const migratie = resolve(__dirname, '../../supabase/migrations/0447_een_naam_komt_niet_meer_uit_het_mailadres.sql');
    const uit = meet(`
      ${gebruiker(A, 'piet@example.test', 'piet')}
      ${gebruiker(B, 'jan+gb@example.test', 'jan+gb')}
      ${gebruiker(C, 'kees@example.test', 'Kees')}
      ${gebruiker(D, 'anna@example.test', 'anna-maria')}
      \\i ${migratie}
      select 'uit|' || string_agg(coalesce(display_name, '∅'), ',' order by id) from profiles
       where id in ('${A}', '${B}', '${C}', '${D}');`);
    const verwacht = new Map([[A, '∅'], [B, '∅'], [C, 'Kees'], [D, 'anna-maria']]);
    expect(uit).toBe([...verwacht.keys()].sort().map((k) => verwacht.get(k)).join(','));
  });

  /** Als `wie` ingelogd, maar als superuser: de definer-functies lezen alleen `auth.uid()`. */
  const als = (wie: string): string =>
    `select set_config('request.jwt.claims', '${JSON.stringify({ sub: 'X', role: 'authenticated' })}'::text, true);`.replace('X', wie);

  it('de schrijver van een afspraak zonder naam bestaat nog, dus de groep kan hem melden (review M2)', () => {
    const opstelling = `${gebruiker(A, 'a1074@example.test', 'Anna')} ${gebruiker(B, 'b1074@example.test', 'Bert')} ${GROEP_SQL}
      insert into group_members (group_id, user_id, role, status) values ('${GROEP}', '${A}', 'admin', 'active'), ('${GROEP}', '${B}', 'member', 'active');
      insert into group_challenges (group_id, starts_on, ends_on, regels, started_by)
        values ('${GROEP}', current_date - 1, current_date + 26, 'Elke dag lopen', '${B}');
      alter table profiles disable trigger profiles_naam_blijft;
      update profiles set display_name = null where id = '${B}';
      alter table profiles enable trigger profiles_naam_blijft;
      ${als(A)}`;
    expect(meet(`${opstelling}
      select 'uit|' || coalesce(u -> 'actief' ->> 'schrijver', '∅') || '|' || (u -> 'actief' ->> 'schrijver_bestaat')
        from (select public.groepsuitdaging('${GROEP}') as u) x;`)).toBe('∅|true');
  });

  it('zonder naam geen aanvraag bij een vindbare groep (review M3)', () => {
    const opstelling = `${gebruiker(A, 'a1074@example.test', 'Anna')} ${gebruiker(B, 'b1074@example.test', null)} ${als(B)}`;
    expect(meet(`${opstelling}
      select 'uit|' || (public.vraag_lidmaatschap_aan('${GROEP}') ->> 'reason');`)).toBe('naam_ontbreekt');
  });

  it('een aanvrager die zijn naam kwijt is, krijgt een nette weigering en geen exception (review M3)', () => {
    const opstelling = `${gebruiker(A, 'a1074@example.test', 'Anna')} ${gebruiker(B, 'b1074@example.test', 'Bert')} ${GROEP_SQL}
      insert into group_members (group_id, user_id, role, status) values ('${GROEP}', '${A}', 'admin', 'active');
      insert into group_join_requests (id, group_id, user_id) values ('${D}', '${GROEP}', '${B}');
      alter table profiles disable trigger profiles_naam_blijft;
      update profiles set display_name = null where id = '${B}';
      alter table profiles enable trigger profiles_naam_blijft;
      ${als(A)}`;
    expect(meet(`${opstelling}
      select 'uit|' || (public.beslis_lidmaatschapsverzoek('${D}', 'accepted') ->> 'reason')
        || '|' || (select status from group_join_requests where id = '${D}');`)).toBe('aanvrager_zonder_naam|pending');
  });

  // Besluit Quinten 24-12-2026 (L6): ook een organisatie vraagt een naam. Met naam lukt het wel, zodat de
  // toets weigert op de naam en niet op de code of de toelating.
  it('zonder naam geen organisatie oprichten en er geen lid van worden (L6)', () => {
    const opstelling = `${gebruiker(A, 'a1074@example.test', 'Anna')} ${gebruiker(B, 'b1074@example.test', null)}
      insert into organisatie_aanmakers (user_id, reden) values ('${A}', 'test'), ('${B}', 'test');
      ${als(A)}
      create temp table org on commit drop as select (public.maak_organisatie('Werk') ->> 'organization_id')::uuid as id;
      ${als(B)}`;
    expect(meet(`${opstelling}
      select 'uit|' || (public.maak_organisatie('Ander werk') ->> 'reason')
        || '|' || (public.word_organisatielid((select invite_code from organizations where id = (select id from org))) ->> 'reason')
        || '|' || (select count(*) from organization_members where user_id = '${B}');`)).toBe('naam_ontbreekt|naam_ontbreekt|0');
  });

  it('met een naam lukken oprichten en lid worden wel (L6, de spiegelzijde)', () => {
    const opstelling = `${gebruiker(A, 'a1074@example.test', 'Anna')} ${gebruiker(B, 'b1074@example.test', 'Bert')}
      insert into organisatie_aanmakers (user_id, reden) values ('${A}', 'test');
      ${als(A)}
      create temp table org on commit drop as select (public.maak_organisatie('Werk') ->> 'organization_id')::uuid as id;
      ${als(B)}`;
    expect(meet(`${opstelling}
      select 'uit|' || (select count(*) from org where id is not null)
        || '|' || (public.word_organisatielid((select invite_code from organizations where id = (select id from org))) ->> 'ok');`)).toBe('1|true');
  });
});

