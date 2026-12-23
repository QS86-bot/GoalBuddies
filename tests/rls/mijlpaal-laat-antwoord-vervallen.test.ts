import { describe, expect, it } from 'vitest';

import { proefCode, proefId } from './proefid';
import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een nieuwe of bewerkte mijlpaal laat "nee" en "liever niet" op de gezondheidsvraag vervallen — QS8-1049, migratie 0433.
 * Besluit van Quinten, 23-12-2026 (reactie e6107a97 op QS8-974): M2 uit de security-review van #1074, optie (b).
 *
 * De belofte staat op de naad: **na een nieuwe of andere mijlpaaltekst staat er geen "nee" meer**, en dan krijgt het doel
 * geen automatische tip (`doelcoach` leest de rij, QS8-974) en komt het nergens nieuw terecht tot er opnieuw geantwoord is.
 * Daarom kijkt de test ook naar wat de server ziet (zonder RLS) en naar de koppeling.
 *
 * Alles draait als `authenticated` met de claims van de gebruiker, in één transactie die terugdraait.
 *
 * IJKING: zie §4 van `docs/decisions/2026-12-23-een-nieuwe-mijlpaal-vraagt-opnieuw.md`.
 */

const STACK = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'laat_antwoord_vervallen_bij_mijlpaal'",
  import.meta.url,
);

const A = proefId(1);
const B = proefId(2);
const GROEP = proefId(3);
const DOEL = proefId(4);
const MIJLPAAL = proefId(5);

const als = (wie: string) =>
  `reset role; select set_config('request.jwt.claims', '{"sub":"${wie}","role":"authenticated"}', true) \\g /dev/null
set local role authenticated;`;

const antwoord = (keuze: string) =>
  `insert into doel_gevoeligheid (goal_id, antwoord) values ('${DOEL}', '${keuze}')
   on conflict (goal_id) do update set antwoord = excluded.antwoord;`;
const nieuweMijlpaal = (titel: string) =>
  `insert into milestones (goal_id, title, order_index) values ('${DOEL}', '${titel}', 2);`;
const zet = (veld: string) => `update milestones set ${veld} where id = '${MIJLPAAL}';`;
const koppel = `insert into goal_group_links (goal_id, group_id) values ('${DOEL}', '${GROEP}');`;
/** Wat `doelcoach` ziet: de service-rol omzeilt RLS, dus dit is de rij zelf. */
const SERVER_ZIET = `reset role; select 'server=' || coalesce((select antwoord from doel_gevoeligheid where goal_id = '${DOEL}'), 'geen');`;

const OPZET = `
    insert into auth.users (id, email) values ('${A}', '${A}@voorbeeld.test'), ('${B}', '${B}@voorbeeld.test');
    insert into profiles (id, display_name, tz) values ('${A}', 'Anna', 'UTC'), ('${B}', 'Bob', 'UTC')
      on conflict (id) do update set display_name = excluded.display_name;
    insert into groups (id, name, invite_code, created_by) values ('${GROEP}', 'Vrienden', '${proefCode('qs1049', 1)}', '${A}');
    insert into group_members (group_id, user_id, status) values ('${GROEP}', '${A}', 'active'), ('${GROEP}', '${B}', 'active')
      on conflict do nothing;
    insert into goals (id, owner_id, title, category, target_date) values ('${DOEL}', '${A}', 'Fitter worden', 'fitness', '2099-01-01');
    insert into milestones (id, goal_id, title, description, order_index) values ('${MIJLPAAL}', '${DOEL}', 'Een maand', 'Drie keer per week', 1);`;

function speel(...stappen: string[]): string[] {
  const uit = psqlMetInvoer(`begin; ${OPZET}\n${stappen.join('\n')}\nrollback;`);
  return uit.split('\n').map((r) => r.trim()).filter((r) => r !== '');
}

/** De fouttekst van een blok dat hoort te weigeren. */
function weigert(...stappen: string[]): string {
  try {
    speel(...stappen);
  } catch (fout) {
    return String((fout as { stderr?: unknown }).stderr ?? fout);
  }
  return 'er werd niets geweigerd';
}

describe.skipIf(!STACK)('een nieuwe of bewerkte mijlpaal laat het antwoord vervallen (0433)', () => {
  it.each(['nee', 'liever_niet'])('"%s" vervalt bij een nieuwe mijlpaal, ook voor de server', (keuze) => {
    expect(speel(als(A), antwoord(keuze), SERVER_ZIET)).toEqual([`server=${keuze}`]);
    expect(speel(als(A), antwoord(keuze), nieuweMijlpaal('Afbouwen antidepressiva met huisarts'), SERVER_ZIET)).toEqual([
      'server=geen',
    ]);
  });

  it.each([
    ['een andere titel', "title = 'Afbouwen antidepressiva met huisarts'"],
    ['een andere omschrijving', "description = 'Met de huisarts'"],
    ['een omschrijving waar er geen was', "description = 'Met de huisarts'"],
    ['een omschrijving die weggaat', 'description = null'],
  ])('"nee" vervalt bij %s', (_naam, veld) => {
    expect(speel(als(A), antwoord('nee'), zet(veld), SERVER_ZIET)).toEqual(['server=geen']);
  });

  it('"liever niet" vervalt ook bij een andere titel', () => {
    expect(speel(als(A), antwoord('liever_niet'), zet("title = 'Anders'"), SERVER_ZIET)).toEqual(['server=geen']);
  });

  it('meerdere mijlpalen in één insert, zoals /doel/plan ze schrijft', () => {
    const twee = `insert into milestones (goal_id, title, order_index) values ('${DOEL}', 'Twee', 2), ('${DOEL}', 'Drie', 3);`;
    expect(speel(als(A), antwoord('nee'), twee, SERVER_ZIET)).toEqual(['server=geen']);
  });

  it('daarna kan het doel niet nieuw naar een groep, en zonder de mijlpaal wel', () => {
    expect(speel(als(A), antwoord('nee'), koppel, "select 'gekoppeld';")).toEqual(['gekoppeld']);
    expect(weigert(als(A), antwoord('nee'), nieuweMijlpaal('Iets nieuws'), koppel)).toContain('nog niet beantwoord');
  });

  it('een nieuw antwoord na de mijlpaal geldt weer', () => {
    expect(speel(als(A), antwoord('nee'), nieuweMijlpaal('Iets nieuws'), antwoord('nee'), SERVER_ZIET)).toEqual(['server=nee']);
  });

  it('een "ja" blijft staan: een mijlpaal maakt een doel nooit losser', () => {
    expect(speel(als(A), antwoord('ja'), nieuweMijlpaal('Iets nieuws'), zet("title = 'Anders'"), SERVER_ZIET)).toEqual([
      'server=ja',
    ]);
  });

  it('bij een "ja" blijft ook de bevestiging per groep staan (anders dan 0395)', () => {
    // Eerst de bevestiging, dan de koppeling: de koppeltrigger vraagt haar, en de foreign key ernaar is uitgesteld.
    const bevestig = `reset role; insert into doel_deelbevestiging (goal_id, group_id, user_id, zichtbaarheid) values ('${DOEL}', '${GROEP}', '${A}', 'beschermd');
      insert into goal_group_links (goal_id, group_id) values ('${DOEL}', '${GROEP}');`;
    const telling = `reset role; select 'bevestigd=' || count(*) from doel_deelbevestiging where goal_id = '${DOEL}';`;
    expect(speel(als(A), antwoord('ja'), bevestig, als(A), nieuweMijlpaal('Iets nieuws'), telling)).toEqual(['bevestigd=1']);
  });

  it.each([
    ['afvinken', "status = 'done'"],
    ['een streefdatum', "target_date = '2099-01-01'"],
    ['dezelfde titel met andere hoofdletters en spaties', "title = '  EEN   maand '"],
    ['dezelfde omschrijving met andere witruimte', "description = 'drie keer  per week'"],
  ])('%s laat het "nee" staan', (_naam, veld) => {
    expect(speel(als(A), antwoord('nee'), zet(veld), SERVER_ZIET)).toEqual(['server=nee']);
  });

  it('herordenen laat het "nee" staan', () => {
    const tweede = proefId(6);
    // Als beheerder, vóór het antwoord: anders laat de tweede mijlpaal zelf het "nee" vervallen.
    const extra = `reset role; insert into milestones (id, goal_id, title, order_index) values ('${tweede}', '${DOEL}', 'Twee', 2);`;
    const herorden = `select herorden_mijlpalen('${DOEL}', array['${tweede}', '${MIJLPAAL}']::uuid[]) \\g /dev/null`;
    expect(speel(extra, als(A), antwoord('nee'), herorden, SERVER_ZIET)).toEqual(['server=nee']);
  });

  it('een mijlpaal verwijderen laat het "nee" staan: er gaat geen nieuwe tekst mee', () => {
    expect(speel(als(A), antwoord('nee'), `delete from milestones where id = '${MIJLPAAL}';`, SERVER_ZIET)).toEqual([
      'server=nee',
    ]);
  });

  it('een ander kan het antwoord niet laten vervallen', () => {
    // Zijn insert en update raken nul rijen of worden geweigerd door RLS; daarna staat het "nee" er nog.
    const poging = `do $$ begin ${nieuweMijlpaal('Van Bob')} exception when insufficient_privilege or check_violation then null; end $$;`;
    expect(speel(als(A), antwoord('nee'), als(B), poging, zet("title = 'Van Bob'"), SERVER_ZIET)).toEqual(['server=nee']);
  });
});
