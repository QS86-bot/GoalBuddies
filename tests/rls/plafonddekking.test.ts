import { describe, expect, it } from 'vitest';

import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De andere kant op: elke tabel die een client kan laten groeien, heeft een
 * dagplafond — of staat met een reden in het register hieronder. QS8-369.
 *
 * ⚠️ **`remdekking.test.ts` bewaakt de ene richting en die is de makkelijke.**
 *    Daar is de vraag: heeft elke teller een rem? Dat is te beantwoorden met wat
 *    er ís. De vraag hier is: mist er een teller? Dat is te beantwoorden met wat
 *    er níet is, en dat is precies de vorm die geen enkele test vanzelf raakt.
 *
 *    📏 En het is niet theoretisch. `push_tokens` had veertien buren met een
 *    `*_dagplafond` en zelf géén enkele niet-interne trigger; de suite was groen
 *    en niemand kon het zien, want er was geen test die naar de leegte kón
 *    kijken. QS8-369 vond dat met de hand. Dit bestand is wat dat had moeten
 *    zijn.
 *
 * ## Wat "een client kan hem laten groeien" betekent
 *
 * Twee routes, en allebei gemeten in de database in plaats van geredeneerd uit
 * de migratiebestanden:
 *
 *   1. **Rechtstreeks.** `authenticated` heeft INSERT op de tabel of op een
 *      kolom ervan.
 *
 *      ⚠️⚠️ **`has_any_column_privilege()` en niet `has_table_privilege()`, en
 *      dat verschil is de helft van dit bestand.** Dit project trekt het
 *      INSERT-recht op tabelniveau in en geeft het per kolom terug — 0046 doet
 *      dat op `goals`, en er zijn er meer. 📏 Met `has_table_privilege` meldde
 *      deze meting **nul** tabellen met een rechtstreekse route, terwijl het er
 *      **twintig** zijn — en twaalf daarvan hebben geen andere route. Een
 *      register dat op die meting gebouwd was, had er twaalf te weinig in gehad
 *      en had groen gestaan, en dat is precies de fout die dit bestand zoekt.
 *   2. **Via een RPC.** Een `security definer`-functie die `authenticated` mag
 *      uitvoeren en die in de tabel schrijft.
 *
 * ⚠️ **De tweede route leest `prosrc` met een reguliere expressie, en dat is een
 *    grovere meting dan de eerste.** Een functie die via dynamische SQL schrijft,
 *    of via een view met een `instead of`-trigger, ziet hij niet. Dat maakt deze
 *    test een ondergrens: wat hij vindt, is echt te laten groeien; wat hij niet
 *    vindt, is daarmee niet veilig. Beter dan dit kan zonder de tabel te vullen,
 *    en het is de vorm die `remdekking.test.ts` er al naast heeft.
 *
 * ## Het register is geen ontsnapping
 *
 * Een tabel mag zonder plafond staan als er een **gemeten** reden is dat een
 * client hem niet kan laten groeien: een sleutel die het aantal rijen bindt, of
 * een grens in de RPC zelf. De reden staat erbij, met het getal of de constraint
 * die hem draagt.
 *
 * ⚠️ **Een regel draagt `QS8-` en dat is met opzet.** Waar geen gemeten grens
 *    is, staat er geen mooie reden maar een issuenummer. Zo is het verschil
 *    tussen "dit kan niet groeien" en "dit is nog niet af" leesbaar in het
 *    register zelf, in plaats van weggeschreven in een zin die als beide leest.
 *
 *    📏 Dat werkte: het waren er twee, en `group_events` (QS8-374) is er in
 *    0217 uit verdwenen doordat de tabel een echt dagplafond kreeg. De test
 *    'het register bevat geen regel die niets meer bewaakt' was het enige dat
 *    daarover begon — die regel had anders blijven staan als een besluit.
 *
 * ⚠️ En het register wordt ook de ándere kant op getoetst: een regel voor een
 *    tabel die niet meer te laten groeien is, of die inmiddels wél een plafond
 *    heeft, wordt rood. Zonder die helft groeit het register stil dicht en is
 *    het over een jaar een lijst waar alles in staat.
 *
 * IJKING — met de hand gedraaid op 08-09-2026, mutatie per grendel:
 *
 *   A  `drop trigger pushtokens_dagplafond on push_tokens` (en de regel niet in
 *      het register zetten)
 *      → 3 rood: het gat zelf, de zelftoets (15 → 14) en de naamgenoemde test
 *   B  de regel `reports` uit het register halen
 *      → 1 rood, met `reports` in de melding
 *   C  een regel toevoegen voor `goals`, die wél een plafond heeft
 *      → 1 rood: 'het register bevat geen regel die niets meer bewaakt'
 *   D  een regel toevoegen voor `user_streaks`, die geen client kan laten groeien
 *      → 1 rood, dezelfde
 *   E  `has_any_column_privilege` terug naar `has_table_privilege`
 *      → 2 rood: de zelftoets (29 → 17) en de registertest, want de twaalf
 *        tabellen met alléén een kolomgrant vallen dan uit de meting
 *
 * En op 14-09-2026 erbij, voor de twee heldentabellen van 0264 (QS8-471):
 *
 *   F  de regel `hero_profiles` uit het register halen
 *      → 1 rood, met `hero_profiles` in de melding
 *   G  `grant insert (hero_key) on hero_appearances to authenticated` op de
 *      lokale stack — de tabel die hier met opzet buiten valt een clientroute
 *      geven
 *      → 2 rood: het gat zelf mét `hero_appearances` in de melding, en de
 *        zelftoets (32 → 33). Dat is de helft die telt: de append-only-belofte
 *        van 0264 is hier een meting en geen aanname, en zodra iemand er een
 *        schrijfroute bij zet, staat het er.
 *
 * ⚠️ Bij elke mutatie is eerst met een grep in het bestand of in `pg_trigger`
 *    nagekeken dat hij er écht in stond vóór de uitslag geloofd werd. Bij G is
 *    dat `has_any_column_privilege`, vóór én na: `false` → `true` → `false`.
 */

/**
 * Tabellen zonder `*_dagplafond` die een client tóch kan laten groeien, met de
 * gemeten reden dat dat geen gat is.
 *
 * 📏 Alles hieronder is op 08-09-2026 op de lokale stack nagekeken: de
 * constraints met `pg_constraint`, de grenzen in de RPC's met
 * `pg_get_functiondef()`.
 */
const REGISTER: Readonly<Record<string, string>> = {
  groepsuitnodigingen:
    'Geen clientgrant; alleen nodig_uit_voor_groep() (0442, QS8-1065) voegt toe: ten hoogste 5 per uitnodiger per dag via ' +
    'tel_dagteller(), en één rij per groep en ontvanger.',
  dagzet_voorkeur:
    'PRIMARY KEY (user_id): hoogstens één rij per gebruiker. Geen clientgrant om in te voegen; alleen zet_dagzet_voorkeur() ' +
    '(QS8-956, 0372) schrijft, en die werkt de bestaande rij bij.',
  feedback:
    'Geen clientgrant om in te voegen; alleen stuur_feedback() (0440) schrijft, met vijf per dag via tel_dagteller().',
  week_delingen:
    'PRIMARY KEY (completion_id, group_id, soort): hoogstens twee rijen per voltooiing per gekoppelde groep, en allebei die ' +
    'dingen hebben een dagplafond. Geen clientgrant om in te voegen; alleen zet_weekdeling() (0423) schrijft.',
  groep_toestemming:
    'PRIMARY KEY (user_id, group_id) en alleen voor een actief lidmaatschap, waarvan iemand er hoogstens tien heeft. ' +
    'Geen clientgrant om in te voegen; alleen zet_groepstoestemming() (0370) schrijft.',
  groep_toestemming_events:
    'Alleen zet_groepstoestemming() en het vervallen schrijven (0370). `ja` is geremd op 20 per groep per etmaal, ' +
    'een `nee` schrijft alleen als de stand verandert en kan dus niet vaker dan `ja`, en `unchanged` schrijft niets.',
  porren:
    'Alleen por() (0378) voegt toe: ten hoogste 5 per gever per dag en 10 per 24 uur, en de pg_cron-taak ' +
    '`porren-opruimen` wist na zeven dagen. Geen clientgrant op de tabel.',
  por_uit:
    'PRIMARY KEY (user_id): hoogstens één rij per gebruiker. Geen clientgrant; alleen zet_porren_uit() (0378) schrijft.',
  ai_jobs:
    'vraag_ai_job() weigert boven de 3 lopende jobs en houdt daarnaast een ' +
    'dagbudget bij over het laatste etmaal.',
  approval_withdrawals:
    'UNIQUE (approval_id) — hoogstens één intrekking per goedkeuring, en ' +
    'completion_approvals draagt zelf goedkeuringen_dagplafond.',
  breathers:
    'plan_adempauze() eist sinds 0216 dat een pauze begint binnen 52 cycli terug ' +
    'tot 52 cycli vooruit, op de kalender van de eigenaar. Dat zijn hoogstens 105 ' +
    'cyclusstarts, en omdat pauzes elkaar niet mogen overlappen is dat meteen de ' +
    'bovengrens per doel. 📏 Dezelfde 200 aanroepen die er vóór 0216 alle 200 in ' +
    'gingen, leveren er nu 53 op (QS8-373).',
  commitment_events:
    '⚠️ **Nieuw sinds QS8-333/0244, en het is de enige clientroute die er is.** ' +
    '`herstel_stuurloze_straf()` is de eerste `security definer` die naar deze ' +
    'tabel schrijft en die `authenticated` mag uitvoeren; 📏 gemeten met ' +
    '`has_function_privilege`: `meld_commitment()` en `noteer_commitment()` mogen ' +
    'dat geen van beide. ' +
    '📏 **De route is niet in een lus te draaien, en dat is gemeten en niet ' +
    'beredeneerd.** Op een verse stack, met een echt verdwenen getuige (`delete ' +
    'from auth.users`, zoals `verwijder_mijn_account()` doet): de eerste aanroep ' +
    'geeft `{ok: true, actie: nieuwe_getuige}` en schrijft twee auditrijen, de ' +
    'tweede geeft `{ok: false, reason: heeft_nog_een_begunstigde}` en schrijft ' +
    'niets. De tak `afwikkelen` sluit zichzelf op dezelfde manier af: die zet de ' +
    'straf op `resolved`, waarna `niet_verschuldigd` weigert. ' +
    'Hoogstens één geslaagde aanroep per stuurloos commitment dus, en het aantal ' +
    'commitments is zelf begrensd door `commitments_dagplafond` (0203). ' +
    '⚠️ Bewust géén trigger op deze tabel: die zou ook gelden voor ' +
    '`service_role`, en daaronder draaien de rollover en `maak_straffen_' +
    'verschuldigd()`. Dat is precies de reden die 0083 destijds opschreef om ' +
    'géén trigger te kiezen.',
  completion_applause:
    'geef_applaus() weigert vanaf applaus_plafond() = 60 rijen per gever in het laatste ' +
    'etmaal, onder een advisory lock per gever (het patroon van 0090), en UNIQUE ' +
    '(completion_id, giver_id, soort) houdt het per voltooiing op drie. 📏 Getoetst in ' +
    "tests/rls/applaus.test.ts ('begrenst applaus per gever per etmaal'), QS8-932/0382.",
  deadline_requests: 'vraag_deadline_verschuiving() weigert vanaf 5 verzoeken in het laatste etmaal.',
  week_pass_events:
    '⚠️ **Nieuw sinds QS8-861/0353.** `plan_adempauze()` is een definer die `authenticated` mag ' +
    'uitvoeren en die hier een `returned`-rij schrijft. Begrensd door de data en niet door de ' +
    'klok: een `returned` komt er alleen voor een week met een `spent`-rij, en ' +
    '`week_pass_events_uniek` (user, doel, event, week) laat per week één `returned` toe. Een ' +
    '`spent` ligt alleen op een gemiste week (`verbruik_weekpas()`), dus er komen er nooit meer ' +
    'bij dan er weken gemist zijn. 📏 Gemeten in `tests/rls/weekpas-teruggave.test.ts`: een ' +
    'tweede adempauze geeft `overlapt`, annuleren `al_begonnen`, en er blijft één `returned`.',
  group_challenges:
    '⚠️ **Nieuw sinds QS8-935/0397.** `start_groepsuitdaging()` is de enige route, alleen voor een beheerder, en ' +
    'laat er nooit twee tegelijk lopen. Een nieuwe vraagt dus eerst een stop, en elke start en elke stop schrijft ' +
    'een rij in `group_events`, met het dagplafond van 500 per persoon (0214): hoogstens 250 starts per etmaal.',
  goal_match_queue:
    '⚠️ **Geen `_dagplafond`-trigger, en drie grenzen die het werk doen** ' +
    '(QS8-233, 0299 en 0302). `goal_match_queue_insert` staat op `false`, dus ' +
    '`authenticated` schrijft er niet rechtstreeks in; deze tabel komt hier ' +
    'binnen via `zoek_buddies_aan()`, en dat is de énige route. Die weigert ' +
    'boven 5 aanmeldingen per etmaal (`buddyzoekopdrachten_over()`), boven 3 ' +
    'gelijktijdig `wachtend`, en de partiële unieke index ' +
    '`goal_match_queue_een_wachtende_per_doel` laat hoogstens één wachtende rij ' +
    'per doel toe. ' +
    '📏 **En die drie waren te omzeilen tot 0302, dus de reden hier is gemeten ' +
    'en niet afgeleid uit de code.** De tellingen zijn lees-dan-schrijf en ' +
    'PostgREST geeft elk verzoek zijn eigen transactie: twaalf aanroepen op ' +
    'twaalf doelen met een gedeeld startsignaal (werkelijke spreiding 9 ms) ' +
    'gaven **10** rijen `wachtend`. 0302 zet er ' +
    '`pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0))` vóór élke ' +
    'telling; daarmee geeft dezelfde burst 3 rijen en negen keer ' +
    '`too_many_queued`. ' +
    '⚠️ Een eerdere burst gaf 3 in **beide** gevallen — daar startten de ' +
    'processen niet samen en trad de race niet op. Een uitslag die zonder de ' +
    'reparatie hetzelfde is, meet de reparatie niet.',
  group_join_requests: 'vraag_lidmaatschap_aan() weigert zodra lidmaatschapsverzoeken_over() op nul staat.',
  group_members:
    'PRIMARY KEY (group_id, user_id) — één rij per groep per lid; en de twee ' +
    'routes ernaartoe hebben zelf een grens: create_group() 10 per etmaal, ' +
    'join_group_with_code() 20 pogingen per etmaal en 12 leden per groep.',
  groups: 'create_group() weigert vanaf 10 groepen in het laatste etmaal, en vanaf 10 lidmaatschappen.',
  hero_profiles:
    'PRIMARY KEY (user_id) én een insert-policy die `user_id` aan `auth.uid()` ' +
    'vastzet — samen hoogstens één rij per gebruiker. 📏 Gemeten op 14-09-2026 ' +
    '(QS8-471, 0264): een tweede insert op eigen naam geeft 23505, en dat staat ' +
    'vast in `tests/rls/helden.test.ts` ("houdt het bij één held per gebruiker"). ' +
    '⚠️ De sleutel alléén is hier niet genoeg als reden: die bindt het aantal ' +
    'rijen per `user_id`, niet het aantal rijen. Het is de policy die de waarde ' +
    'aan de sessie vastzet, en pas die twee samen maken er één van. ' +
    '⚠️ **`hero_appearances` staat hier met opzet níet**, en dat is geen omissie ' +
    'maar de meting: 📏 `has_any_column_privilege(authenticated, ' +
    'hero_appearances, INSERT)` is `false`, dus die tabel valt buiten deze query. ' +
    'Hij groeit wél, maar alleen onder `service_role`. Komt er ooit een ' +
    'clientroute bij, dan meldt de test hierboven hem vanzelf als bevinding — ' +
    'en dan is een dagplafond het antwoord, niet een regel hier.',
  doel_deelbevestiging:
    'Groeit alleen via `bevestig_delen()`. Begrensd door de primaire sleutel (goal_id, group_id) en de foreign key naar ' +
    '`goal_group_links`: hoogstens één rij per koppeling, en koppelingen hebben een dagplafond. 📏 Gemeten op 22-12-2026 ' +
    '(QS8-977, 0368, lokale stack): twee keer bevestigen op dezelfde groep geeft één rij, een rij zonder koppeling ' +
    'weigert met 23503.',
  doel_gevoeligheid:
    'Begrensd door de primaire sleutel op `goal_id`: hoogstens één antwoord per doel, en de insert-policy eist een eigen ' +
    'doel. De doelen zelf hebben een dagplafond. 📏 Gemeten op 22-12-2026 (QS8-955, 0367, lokale stack): een tweede ' +
    'insert op hetzelfde doel weigert met 23505, een insert op andermans doel met 42501. ⚠️ Verdwijnt de sleutel, dan ' +
    'heeft deze tabel een rem nodig.',
  todo_details:
    'PRIMARY KEY (todo_id, user_id), en de insert-policy zoekt de taak op eigen naam: hoogstens één rij per eigen ' +
    'taak, en taken hebben een dagplafond. 📏 Gemeten 23-12-2026 (QS8-906, 0383): een verzonnen taak-id geeft 42501, ' +
    'een tweede rij bij dezelfde taak 23505.',
  todo_fotos:
    'begrens_todo_fotos() telt per gebruiker en weigert boven de tien; een rij kan alleen bij een bestand in de eigen ' +
    'map, en dat staat onder een dagrem. 📏 Gemeten 23-12-2026 (QS8-901, 0386): met het plafond op elf werd ' +
    '`tests/rls/todofoto.test.ts` rood.',
  todo_omschrijvingen:
    'Dezelfde sleutel en policy als `todo_details`, plus een rem van twintig rijen per verzoek (`omschrijvingen_rem`). ' +
    '📏 Gemeten 23-12-2026 (QS8-906, 0383), zie `tests/rls/taakdetails.test.ts`.',
  groep_demping:
    'PRIMARY KEY (user_id, group_id) en een composite FK naar `group_members` — ' +
    'hoogstens één rij per lidmaatschap, en een niet-lid krijgt 42501 van de policy (de FK is de tweede grendel). 📏 Gemeten op ' +
    '19-11-2026 (QS8-752, 0305): een tweede insert van hetzelfde paar weigerde met 23505, ' +
    'een insert namens een ander met de policy, een niet-lid met 42501. ⚠️ Verdwijnt de FK ' +
    'of de PK, dan heeft deze tabel een dagplafond nodig.',
  klassement_uitnodiging_weg:
    'PRIMARY KEY (user_id, group_id) en een composite FK naar `group_members`: hoogstens één rij per ' +
    'lidmaatschap; alleen een actieve beheerder schrijft, voor zichzelf, bij een klassement dat uit staat (42501 vóór de FK). ' +
    '📏 Gemeten op 22-11-2026 (QS8-784): een tweede insert van hetzelfde paar weigerde met 23505, een gewoon lid, ' +
    'een vreemde en een insert namens een ander met 42501. ⚠️ Verdwijnt de FK of de PK, dan heeft deze tabel een dagplafond nodig.',
  gebruikersvoorkeuren:
    'PRIMARY KEY (user_id) én een insert-policy die `user_id` aan `auth.uid()` ' +
    'vastzet — samen hoogstens één rij per gebruiker. 📏 Gemeten op 19-11-2026 ' +
    '(QS8-729, 0303): 5000 rijen op eigen naam weigerden op de tweede met 23505, ' +
    '5000 rijen op andermans naam op de eerste met de policy, en de tabel bleef op ' +
    '32 kB met nul rijen. ⚠️ Zelfde vorm als `hero_profiles`: de sleutel alléén ' +
    'is niet genoeg, het zijn de twee samen.',
  invite_events: 'join_group_with_code() weigert vanaf 20 pogingen in het laatste etmaal.',
  invite_preview_limits:
    'PRIMARY KEY (group_id) — één rij per groep, en invite_preview() werkt hem ' +
    'bij in plaats van er een tweede naast te zetten.',
  // ⚠️ De twee organisatietabellen (QS8-652, 0316) hebben geen `*_dagplafond`:
  //    hun grens zit in de RPC, in `dagtellers`, en die telt de hándeling en
  //    overleeft een `delete` (0234). 📏 Gemeten in `tests/rls/organisaties.test.ts`.
  organization_members:
    'word_organisatielid() telt elke poging, ook een foute, en weigert vanaf 20 in het ' +
    'laatste etmaal; PRIMARY KEY (organization_id, user_id) en hoogstens 10 actieve ' +
    'lidmaatschappen per persoon.',
  // ⚠️ Het spoor van rolwijzigingen (QS8-695, 0318): alleen te laten groeien via
  //    de twee rol-RPC's, en die delen één dagteller per organisatie.
  organization_role_events:
    'benoem_organisatiebeheerder() en treed_terug_als_organisatiebeheerder() weigeren vanaf ' +
    '20 rolwijzigingen per organisatie in het laatste etmaal (dagteller organisatierollen).',
  organizations:
    'maak_organisatie() weigert vanaf 3 nieuwe organisaties per persoon in het laatste ' +
    'etmaal (dagteller organisaties) en vanaf 10 actieve lidmaatschappen.',
  points_ledger:
    'Geen eigen clientroute: elke rij hangt aan een handeling die zelf begrensd ' +
    'is. trek_goedkeuring_in() loopt langs UNIQUE (approval_id) op ' +
    'approval_withdrawals; plan_adempauze() boekt alleen bij een herstel van een ' +
    'al afgeboekt punt, en dan hoogstens 1 rij per doel per cyclus.',
  reports: 'meld() weigert zodra meldingen_over() op nul staat.',
  // ⚠️ De twee teamtabellen (QS8-654, 0319) groeien alleen via een RPC.
  team_goal_shares:
    'neem_aandeel() is de enige clientroute; UNIQUE (team_goal_id, user_id) geeft hoogstens één ' +
    'aandeel per persoon per teamdoel, dus het aantal volgt team_goals. Elk aandeel maakt ' +
    'bovendien een rij in goals, en die draagt doelen_dagplafond.',
  team_goals:
    'maak_teamdoel() weigert vanaf 10 teamdoelen per aanmaker in het laatste etmaal. ' +
    '⚠️ Tellen-dan-invoegen: gelijktijdige aanroepen komen erboven (securityreview QS8-654, L5). ' +
    'Een rem tegen een lus, geen beleid.',
  week_reviews: 'UNIQUE (group_id, user_id, group_period_start) — één weekafsluiting per periode.',
};

const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_class where relname = 'push_tokens' and relkind = 'r' and relnamespace = 'public'::regnamespace",
  import.meta.url,
);

/**
 * Elke tabel in `public` die een client kan laten groeien, met de vraag of er
 * een `*_dagplafond` op staat.
 *
 * ⚠️ De koppeling teller ↔ tabel loopt over `tgrelid` en niet over de naam. De
 *    tellers heten Nederlands (`voltooiingen_dagplafond`) en de tabellen Engels
 *    (`completions`); een vergelijking op naam meldt hier vrolijk dat de helft
 *    geen plafond heeft.
 */
function groeibareTabellen(): { naam: string; plafond: boolean }[] {
  const uit = psql(`
    with tabel as (
      select c.oid as toid, c.relname::text as naam
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'
    ),
    groeibaar as (
      select t.toid, t.naam,
             -- ⚠️ Per kolom. Zie de kop: dit project trekt INSERT op tabelniveau
             --    in en geeft het per kolom terug.
             has_any_column_privilege('authenticated', t.toid, 'INSERT') as direct,
             exists (
               select 1
                 from pg_proc p
                 join pg_namespace pn on pn.oid = p.pronamespace
                where pn.nspname = 'public'
                  and p.prosecdef
                  and has_function_privilege('authenticated', p.oid, 'EXECUTE')
                  and p.prosrc ~* ('insert\\s+into\\s+(public\\.)?' || t.naam || '\\M')
             ) as via_rpc
        from tabel t
    )
    select g.naam || '|' ||
           exists (
             select 1 from pg_trigger tr
              where tr.tgrelid = g.toid
                and not tr.tgisinternal
                and tr.tgname like '%\\_dagplafond'
           )::text
      from groeibaar g
     where g.direct or g.via_rpc
     order by 1
  `);
  return uit
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r !== '')
    .map((r) => {
      const [naam, plafond] = r.split('|');
      // ⚠️ `'true'` en niet `'t'`. De query cast met `::text`, en dan geeft
      //    Postgres de tekstweergave van de boolean — niet de `t`/`f` die psql
      //    voor een kále booleankolom toont. 📏 Met `=== 't'` stond hier voor
      //    élke tabel `false`, en dat is precies het geval dat de zelftoets
      //    hieronder ving: 0 in plaats van 15.
      return { naam: naam ?? '', plafond: plafond === 'true' };
    });
}

describe.skipIf(!beschikbaar)('elke groeibare tabel heeft een plafond of een reden', () => {
  it('geen enkele groeibare tabel staat buiten het register zonder plafond', () => {
    const onbewaakt = groeibareTabellen()
      .filter((t) => !t.plafond)
      .map((t) => t.naam)
      .filter((naam) => !(naam in REGISTER));

    expect(
      onbewaakt,
      `deze tabellen kan een ingelogde gebruiker laten groeien en er staat geen ` +
        `dagplafond op: ${onbewaakt.join(', ')}. Zet er een plafond op (zie ` +
        `migratie 0214 voor de vorm), of zet ze met een gemeten reden in ` +
        `REGISTER bovenaan dit bestand.`,
    ).toEqual([]);
  }, 60_000);

  it('en de meting vindt werkelijk iets — anders bewijst de regel hierboven niets', () => {
    // ⚠️ **Zonder deze helft is de test hierboven gratis groen.** Vindt de query
    //    door een typefout nul tabellen, dan is de lijst leeg en klopt de
    //    assertie — terwijl er niets gemeten is. Regel 18, vraag 3.
    //
    // ⚠️ En het is geen ondergrens maar een exact getal, om dezelfde reden als
    //    de zelftoets in `remdekking.test.ts`: bij `> 10` hadden er negentien
    //    kunnen wegvallen zonder dat hier iets aansloeg.
    //
    // ⚠️ Negenentwintig werd dertig met `todo_items` (0246, QS8-379). Die tabel
    //    draagt zijn eigen plafond — `taken_dagplafond` met `taken_rem`
    //    ernaast — dus hij komt hier binnen als bewaakt en niet als bevinding.
    const gevonden = groeibareTabellen();

    // ⚠️ En dertig werd eenendertig met `commitment_events` (QS8-333, 0244):
    //    `herstel_stuurloze_straf()` is de eerste definer naar die tabel die
    //    `authenticated` mag uitvoeren. De reden staat in REGISTER hierboven.
    //
    // ⚠️⚠️ **Twee branches telden hier allebei naar dertig, en samen zijn het er
    //    eenendertig.** Beide kanten voegden één tabel toe en beide schreven het
    //    nieuwe totaal op; git merget dat schoon en houdt er één over. Dat het
    //    hier een exact getal is en geen ondergrens, is precies wat dat vangt —
    //    bij `> 29` was deze merge stil goed gegaan met een tabel te weinig.
    //
    // ⚠️ En eenendertig werd tweeëndertig met `hero_profiles` (QS8-471, 0264).
    //    📏 De tweede heldentabel van diezelfde migratie, `hero_appearances`,
    //    komt hier níet binnen: `authenticated` heeft er geen enkele
    //    INSERT-kolomgrant op. Dat verschil is de hele opzet van die migratie —
    //    de ene tabel schrijf je zelf, de andere schrijft de server — en dat het
    //    hier als één in plaats van twee telt, is de meting die dat bevestigt.
    // ⚠️ En drieënveertig werd vierenveertig met `doel_deelbevestiging` (QS8-977, 0368): één rij per koppeling, via RPC.
    // ⚠️ En tweeënveertig werd drieënveertig met `doel_gevoeligheid` (QS8-955, 0367): de sleutel is het doel.
    // ⚠️ En veertig werd eenenveertig met `klassement_uitnodiging_weg` (QS8-784): primaire sleutel plus composite FK
    //    op het lidmaatschap, de vorm van `groep_demping`. Botst dit getal bij een merge, tel dan beide tabellen mee.
    // ⚠️ En vierendertig werd vijfendertig met `groep_demping` (QS8-752, 0305): primaire
    //    sleutel plus composite FK op het lidmaatschap, de vorm van `gebruikersvoorkeuren`.
    // ⚠️ En drieëndertig werd vierendertig met `gebruikersvoorkeuren` (QS8-729,
    //    0303): primaire sleutel plus een insert-policy op `auth.uid()`, de vorm
    //    van `hero_profiles`.
    // ⚠️ En tweeëndertig werd drieëndertig met `goal_match_queue` (QS8-233,
    //    0299). 📏 Hij komt hier binnen op `via_rpc` en niet op `direct`: de
    //    INSERT-policy staat op `false` en `authenticated` heeft geen enkele
    //    INSERT-kolomgrant, maar `zoek_buddies_aan()` is een definer die hij
    //    mág uitvoeren en die erin schrijft. Dat is precies het geval waarvoor
    //    de `via_rpc`-tak bestaat — een tabel die niemand kan schrijven en toch
    //    groeit — en dat hij hier binnenkomt is de meting die die tak bewijst.
    // ⚠️ En vijfendertig werd zevenendertig met `organizations` en
    //    `organization_members` (QS8-652, 0316): allebei alleen via een RPC te
    //    laten groeien, en allebei met de grens in die RPC.
    // ⚠️ En zevenendertig werd achtendertig met `organization_role_events`
    //    (QS8-695, 0318): het spoor van rolwijzigingen, met de grens in de RPC.
    // ⚠️ En achtendertig werd veertig met `team_goals` en `team_goal_shares`
    //    (QS8-654, 0319), om dezelfde reden.
    // ⚠️ En eenenveertig werd tweeënveertig met `week_pass_events` (QS8-861, 0353), die via
    //    `plan_adempauze()` een `returned`-rij krijgt. De grens is de data, zie REGISTER.
    // ⚠️ En daarna twee erbij, samen zesenveertig, met `groep_toestemming` en `groep_toestemming_events` (QS8-925, 0370):
    //    alleen via `zet_groepstoestemming()` te laten groeien, zie REGISTER.
    // ⚠️ En zevenenveertig met `dagzet_voorkeur` (QS8-956, 0372): één rij per gebruiker via `zet_dagzet_voorkeur()`.
    // ⚠️ En negenenveertig met `porren` en `por_uit` (QS8-928, 0378): alleen via definer-functies te laten groeien,
    //    zie REGISTER.
    // ⚠️ En vijftig met `completion_applause` (QS8-932, 0382): alleen via `geef_applaus()`, met de grens in die RPC.
    // ⚠️ En tweeënvijftig met `todo_details` en `todo_omschrijvingen` (QS8-906, 0383): hoogstens één rij per eigen taak.
    // ⚠️ En drieënvijftig met `todo_fotos` (QS8-901, 0386): een trigger telt per gebruiker.
    // ⚠️ En vierenvijftig met `group_challenges` (QS8-935, 0397).
    // ⚠️ En vijfenvijftig met `week_delingen` (QS8-962, 0423): alleen via `zet_weekdeling()`.
    // ⚠️ En zesenvijftig met `feedback` (QS8-1065, 0440): alleen via `stuur_feedback()`, zie REGISTER.
    // ⚠️ En zevenenvijftig met `groepsuitnodigingen` (QS8-1065, 0442): de grens staat in de RPC, zie REGISTER.
    expect(gevonden.length, 'het aantal groeibare tabellen is veranderd').toBe(57);
    // ⚠️ En zeventien werd achttien met `user_blocks` (QS8-496, 0276). Die tabel
    //    stond hierboven in REGISTER met de reden *"begrensd door het aantal
    //    mensen dat je kunt noemen"* — en die reden verviel toen `zoek_mensen()`
    //    (QS8-476, 0272) er tot vijftig id's per aanroep uit begon te geven. De
    //    regel is daarom weggehaald en niet herschreven: hij bewaakte niets meer.
    expect(
      gevonden.filter((t) => t.plafond).length,
      'het aantal groeibare tabellen mét plafond is veranderd',
    ).toBe(18);
  }, 60_000);

  it('en push_tokens zit er met een plafond bij — de aanleiding van dit bestand', () => {
    // ⚠️ **Deze regel is de ijking van de vorige twee, vastgelegd.** QS8-369
    //    bestond omdat `push_tokens` precies hier doorheen viel: groeibaar via
    //    `registreer_push_token()`, geen plafond, en niets dat erover begon.
    //    Verdwijnt het plafond, dan hoort deze test te zeggen wélke tabel het
    //    was en niet alleen dat het getal niet meer klopt.
    const push = groeibareTabellen().find((t) => t.naam === 'push_tokens');

    expect(push, 'push_tokens hoort groeibaar te zijn via registreer_push_token()').toBeDefined();
    expect(push?.plafond, 'pushtokens_dagplafond hoort er te staan — zie 0214').toBe(true);
  }, 60_000);

  it('het register bevat geen regel die niets meer bewaakt', () => {
    // ⚠️ **De andere kant op.** Zonder deze test groeit het register stil dicht:
    //    een tabel die een plafond krijgt, of die niet meer te laten groeien is,
    //    laat zijn regel achter en die leest volgend jaar als een besluit.
    const groeibaarZonderPlafond = new Set(
      groeibareTabellen()
        .filter((t) => !t.plafond)
        .map((t) => t.naam),
    );

    const overbodig = Object.keys(REGISTER).filter((naam) => !groeibaarZonderPlafond.has(naam));

    expect(
      overbodig,
      `deze regels in REGISTER bewaken niets meer — de tabel heeft inmiddels een ` +
        `dagplafond, of een client kan hem niet meer laten groeien: ` +
        `${overbodig.join(', ')}. Haal ze weg.`,
    ).toEqual([]);
  }, 60_000);

  it('elke reden in het register noemt een grens of een issue', () => {
    // ⚠️ **Een register met "n.v.t." erin is geen register.** Dezelfde eis als
    //    `npm run review:controle` aan een Laag-rij stelt: de reden draagt de
    //    aanname die de regel overeind houdt, en is die er niet, dan is het een
    //    uitstel en hoort er een issuenummer te staan.
    const zwak = Object.entries(REGISTER)
      .filter(([, reden]) => {
        const noemtGrens = /\d/.test(reden) || /UNIQUE|PRIMARY KEY|_over\(\)/.test(reden);
        return reden.length < 40 || !noemtGrens;
      })
      .map(([naam]) => naam);

    expect(
      zwak,
      `deze regels noemen geen grens en geen issue: ${zwak.join(', ')}. Een reden ` +
        `die geen getal, sleutel of QS8-nummer bevat, is een aanname.`,
    ).toEqual([]);
  }, 60_000);
});
