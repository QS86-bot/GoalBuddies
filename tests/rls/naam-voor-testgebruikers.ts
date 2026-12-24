import { execFileSync } from 'node:child_process';

import { PSQL_DB, PSQL_OMGEVING, psqlBasisArgumenten } from './psql-stack';

/**
 * Een testfixture die een testgebruiker de naam geeft die `handle_new_user()` hem vóór 0447 gaf —
 * QS8-1074.
 *
 * ⚠️⚠️ **Waarom dit bestaat.** Sinds 0447 krijgt een nieuw account geen naam meer (die kwam uit
 *    het mailadres), en weigert de database een lid zonder naam (`lid_heeft_een_naam()`). Honderden
 *    fixtures in deze map maken een gebruiker met `insert into auth.users (id, email)` en hangen
 *    hem daarna aan een groep. 📏 Gemeten op 24-12-2026: zonder deze fixture vielen 181 van de
 *    testbestanden om, allemaal op `naam_ontbreekt` of op een profiel zonder naam. Die tests gaan
 *    over iets anders dan de naam. Ze herschrijven verplaatst het risico naar honderden plekken.
 *
 * ⚠️⚠️ **Wat dit níet is: de regel zelf.** Productie kent deze trigger niet: hij staat in geen
 *    migratie, alleen in de testdatabase, en in een eigen schema `testhulp`. De tests van QS8-1074
 *    zetten hem per transactie uit met `set local testhulp.geen_naam = 'aan'` en toetsen zo het
 *    echte gedrag: `tests/rls/naam-qs8-1074.test.ts` en `tests/rls/aanmelding.test.ts`.
 *    Een test die over namen gaat, hoort dat ook te doen.
 *
 * ⚠️ De naam is precies die van 0291: `full_name`, dan `name`, dan het deel vóór de `@`, dan
 *    `'Naamloos'`. Zo verandert er voor de bestaande tests niets aan wat ze zien.
 * ⚠️ `zz_` vooraan: triggers lopen op naam, dus na `on_auth_user_created`, dat het profiel maakt.
 * ⚠️ De teardown haalt alles weer weg, zodat de controles die ná de suite op dezelfde database
 *    draaien (CI, baan `database`) een schema zien dat alleen uit de migraties komt.
 * ⚠️⚠️ **Draai daarom nooit twee RLS-runs tegelijk op dezelfde database.** De teardown van de run die
 *    het eerst klaar is, haalt de fixture weg onder de andere. 📏 Zo gemeten op 24-12-2026: een losse
 *    run van twee bestanden naast de volle suite liet 170 bestanden van die suite omvallen op
 *    `naam_ontbreekt`; dezelfde bestanden waren los groen. CI draait één run, en de poort raakt dit
 *    niet (zonder `RLS_DOEL=lokaal` doet `globaal.ts` niets).
 */
const INSTALLEER = `
create schema if not exists testhulp;
create or replace function testhulp.naam_zoals_voor_0447()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $f$
begin
  if coalesce(current_setting('testhulp.geen_naam', true), '') = 'aan' then
    return new;
  end if;
  update public.profiles p
     set display_name = coalesce(
           nullif(schone_naam(left(coalesce(
             nullif(schone_naam(left(new.raw_user_meta_data ->> 'full_name', 1000)), ''),
             nullif(schone_naam(left(new.raw_user_meta_data ->> 'name', 1000)), ''),
             nullif(schone_naam(left(split_part(coalesce(new.email, ''), '@', 1), 1000)), ''),
             'Naamloos'), 80)), ''),
           'Naamloos')
   where p.id = new.id and p.display_name is null;
  return new;
end;
$f$;
drop trigger if exists zz_testhulp_naam on auth.users;
create trigger zz_testhulp_naam after insert on auth.users
  for each row execute function testhulp.naam_zoals_voor_0447();
`;

const VERWIJDER = `
drop trigger if exists zz_testhulp_naam on auth.users;
drop schema if exists testhulp cascade;
`;

function draai(sql: string): void {
  execFileSync('psql', [...psqlBasisArgumenten(), '-d', PSQL_DB, '-v', 'ON_ERROR_STOP=1', '-c', sql], {
    env: PSQL_OMGEVING,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * ⚠️ **Zwijgt als psql niet kan, en dat is met opzet** — dezelfde afspraak als `registerVanDatabase()` in
 *    `globaal.ts`. Is de database onbereikbaar of de host geweigerd, dan meldt `stackBeschikbaarOfFaal()` dat
 *    met de juiste oorzaak. Wierp de fixture hier, dan stond zijn melding vóór die van de stack, met de
 *    verkeerde oorzaak erboven (QS8-268). 📏 Zo gemeten: `tests/beloftes/dotenv-opent-het-slot-niet.test.ts`
 *    werd daarop rood in CI. Een geslaagde verbinding met een mislukte installatie blijft luid: dan valt elke
 *    test die een lid maakt om op `naam_ontbreekt`.
 */
function probeer(sql: string): void {
  try {
    draai(sql);
  } catch {
    return;
  }
}

export function installeerNaamfixture(): void {
  probeer(INSTALLEER);
}

export function verwijderNaamfixture(): void {
  probeer(VERWIJDER);
}
