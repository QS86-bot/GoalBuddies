#!/usr/bin/env node
/**
 * dode-keten-controle — de variant van regel 18 die geen kapot onderdeel heeft.
 *
 * `docs/ENGINEER-REVIEW.md` heeft sinds 21-08-2026 een rij met de titel "Drie
 * backend-issues op rij bleken geen enkele aanroeper te hebben". Die rij is
 * sindsdien twee keer bijgewerkt en staat inmiddels op vijf gevallen: QS8-47,
 * QS8-112, EPIC 9, `goals.status = 'missed'` (0082) en `scope_reduced` /
 * `milestone_dropped` in `goal_events` (0087). De rij eindigt met een suggestie
 * voor de review — "dat is statisch af te leiden" — en dit is dat.
 *
 * ⚠️ **Twee controles, want de vijf gevallen zijn twee soorten.**
 *
 *   1. **Een functie of trigger die niemand aanroept.** Dat is de vorm van
 *      QS8-47 en QS8-112: een stuk backend dat af is, getest, en waar geen
 *      enkele knop naartoe loopt.
 *   2. **Een CHECK-waarde die niemand schrijft.** Dat is de vorm van 0082 en
 *      0087: de kolom mág de waarde aannemen, er is code die erop rekent, en
 *      er is geen pad dat hem ooit zet. Allebei die gevallen waren
 *      groepszichtbaar — een status die niemand kan bereiken, in een lijst waar
 *      de UI en de policies wél op vertrouwen.
 *
 * ⚠️ **Wat deze controle níét vindt, en dat hoort er expliciet bij te staan.**
 *    EPIC 9 was een trigger die netjes aan een tabel hing en dus een aanroeper
 *    hád; hij wachtte op een status die niets ooit zette. Dat is een dode keten
 *    op wáárde-niveau binnen een functie, en die is hier niet uit af te leiden.
 *    Controle 2 dekt de helft daarvan (de waarde in een CHECK), niet het geval
 *    waarin de waarde alleen in een `if` staat. De vraag uit onwrikbare regel 18
 *    blijft het gereedschap: *kan een gebruiker hier daadwerkelijk bij, en langs
 *    welke knop?*
 *
 * ⚠️ **Tests en scripts tellen niet als aanroeper, en dat is de kern.** Bij
 *    EPIC 9 stonden er tests omheen die het losse gedrag bewezen. Zou een test
 *    als bereikbaarheid tellen, dan was juist dát geval groen geweest. Wat telt
 *    is `src/`, `app/` en `supabase/functions/` — en binnen de database een
 *    trigger, een policy, een view, een default of een andere functie.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Waarden waarvan de tekstzoektocht een treffer geeft die bij een ándere tabel
 * hoort.
 *
 * ⚠️ **De schrijverstoets hieronder is tabelblind, en dat is op 27-08-2026 een
 *    gemeten valse negatief geworden.** Hij zoekt `'waarde'` in álle
 *    bronbestanden en weet niet bij welke tabel die treffer hoort. Voor
 *    `points_ledger.reason = 'milestone_done'` betekende dat: nergens geboekt,
 *    maar `chat_messages.system_event` kent dezelfde naam en die staat wél in
 *    `src/modules/buddies/chat-schemas.ts` — dus de controle zweeg.
 *
 * ⚠️ **En het is geen eenmalig geval.** Veertien CHECK-waarden komen in meer dan
 *    één tabel voor (`active`, `approved`, `archived`, `done`, `todo`, …), dus
 *    voor elk daarvan is het antwoord "er is een schrijver" onbetrouwbaar. Een
 *    algemene oplossing vraagt dat de bron zegt bij welke tabel een string hoort,
 *    en dat zegt hij niet. Zie de rij van 27-08 in `docs/ENGINEER-REVIEW.md`.
 *
 *    Wat hier staat is de gerichte versie: een waarde in deze lijst slaat de
 *    tekstzoektocht over en telt als dood, waarna `BEWUST_ONGESCHREVEN` beslist
 *    of dat erg is. Zo blijft de treffer van een ándere tabel geen alibi.
 *
 * @type {Record<string, string>}
 */
export const TREFFER_HOORT_ELDERS = {
  'points_ledger.reason=milestone_done':
    'De treffer komt uit `chat_messages.system_event`, waar `milestone_done` een ' +
    'systeembericht is dat `meld_mijlpaal()` schrijft. Als puntenreden boekt ' +
    'niemand hem: de vijf schrijvers van `points_ledger` zijn ' +
    '`award_points_on_approval` (floor, ceiling, review_given), de rollover-job ' +
    '(cycle_missed) en `trek_goedkeuring_in` (correction).',
};

/**
 * Waarden die bewust nog niet geschreven worden, met de reden en de voorwaarde
 * die ze weer interessant maakt.
 *
 * ⚠️ **Dit is een lijst met redenen en geen lijst met namen.** Wie hier iets aan
 *    toevoegt zonder de tweede helft in te vullen, heeft de controle uitgezet in
 *    plaats van beantwoord. Dezelfde vorm als `Wordt zwaarder als:` in
 *    `docs/ENGINEER-REVIEW.md`, en om dezelfde reden: een uitzondering die zijn
 *    houdbaarheidsdatum niet noemt, verloopt zonder dat iemand het merkt.
 *
 * @type {Record<string, string>}
 */
export const BEWUST_ONGESCHREVEN = {
  // ⚠️ `reports.status=reviewed` en `=dismissed` stonden hier tot 22-09-2026, met
  //    als voorwaarde: **"wordt interessant zodra er iemand of iets is dat
  //    meldingen beoordeelt."** Die voorwaarde is ingetreden — `handel_melding_af()`
  //    (0296, QS8-586) schrijft beide waarden, en `openstaande_meldingen()` is de
  //    lezer die er niet was. Ze zijn er daarom uit gehaald en niet herschreven.
  //
  //    📏 Dat is het patroon van QS8-123 dat hier werkte: de rij droeg zijn eigen
  //    vervaldatum, en deze controle werd er rood van op de dag dat hij verliep.
  //    Zonder die voorwaarde was dit een register dat zegt dat de feature niet
  //    gebouwd is, náást een feature die gebouwd is.
  'points_ledger.reason=milestone_done':
    // ⚠️ `goal_done` stond hier tot 31-08 naast, met dezelfde reden. Hij is in
    //    migratie 0132 geschrapt na een besluit van Quinten; deze bleef staan
    //    omdat het een tweede besluit is (telt een mijlpaal apart mee?) en dit
    //    project één besluit per keer neemt. Zie QS8-215.
    'Zelfde geval als het geschrapte `goal_done` en waarschijnlijk hetzelfde ' +
    'besluit, maar nog niet genomen: mijlpalen voeden de ' +
    'vóórtgang en niet de score, en domeinregel 10 zegt dat dat twee dingen ' +
    'zijn. Kwam pas op 27-08 bovendrijven omdat de tekstzoektocht een treffer ' +
    'uit `chat_messages` als schrijver las — zie `TREFFER_HOORT_ELDERS`.',
};

/**
 * Functies die per ontwerp geen pad door de app hebben — bewakingen en ops.
 *
 * ⚠️ **Dit is de enige categorie waar de EPIC 9-regel niet geldt, en er is een
 *    scherpe reden voor.** Die regel — tests en scripts tellen niet als
 *    aanroeper — bestaat omdat een feature met alleen tests eromheen een feature
 *    is waar geen knop heen loopt. Een bewaking ís geen feature: hij bestaat om
 *    in `/audit` en in de RLS-suite nul rijen terug te geven. Er hóórt geen knop
 *    naartoe, en er komt er ook nooit een.
 *
 * ⚠️ **Maar een naam op deze lijst zet de controle níét uit.** Het script
 *    verifieert dat er in `tests/` of `scripts/` daadwerkelijk een aanroep staat.
 *    Staat die er niet, dan wordt de functie alsnog gemeld — met een andere
 *    reden. Anders is dit een lijst waarop je een dode functie kunt parkeren, en
 *    dat is precies wat deze controle moet vinden.
 *
 *    Dat is meteen gebleken: `functie_vingerafdrukken()` stond er met de reden
 *    "de test is de aanroeper", en er was geen test — zijn aanroeper is
 *    `scripts/functies-controle.mjs`. De lijst corrigeerde zijn eigen reden.
 *
 * ⚠️ Ook hier: een lijst met redenen en geen lijst met namen. Zelfde vorm als
 *    `BEWUST_ONGESCHREVEN`.
 *
 * @type {Record<string, string>}
 */
export const BEWAAKT_BUITEN_DE_APP = {
  uurjob_hartslag:
    'De hartslag van de uurjobs op `pg_cron` (QS8-835, 0345): runs per job per ' +
    'venster, alleen voor `service_role`. Aanroeper is `scripts/uurjobs-controle.mjs`, ' +
    'via de curl-stap in `.github/workflows/uurjobs.yml`.',
  ddl_rechten_in_de_api:
    'Bewaking op DDL-rechten via de API. Draait in `/audit` en in de RLS-suite.',
  ddl_rechten_van_service_role:
    'Idem, voor `service_role`.',
  functie_vingerafdrukken:
    'Vergelijkt de gedeployde functies met de migraties. Aanroeper is ' +
    '`scripts/functies-controle.mjs`, die in `/audit` draait.',
  functies_met_uitvoerrecht:
    'De grendel onder 0115 en 0253: welke functies `anon` of `authenticated` mag ' +
    'uitvoeren, mét handtekening. Zonder test is die grant een aanname.',
  kanonieke_handtekeningen:
    'Zet de handtekeningen uit de grant-regels om naar de vorm die Postgres zelf ' +
    'rendert. Hoort bij `functies_met_uitvoerrecht` — QS8-428.',
  indexdekking_bewaking:
    'Onwrikbare regel 11 — index op elke FK en elke WHERE/ORDER BY-kolom.',
  initplan_bewaking:
    'De grendel onder 0119: geen enkele policy met een kale `auth.uid()`.',
  intrekvenster_bewaking:
    'Het intrekvenster staat op één plek; deze bewaking maakt dat leesbaar.',
  onveranderlijkheid_bewaking:
    'Domeinregel 6 — voltooiingen en reeksen zijn append-only.',
  tekstgrenzen_bewaking:
    'De grendel onder 0120: elke schrijfbare tekstkolom heeft een lengtegrens.',
  ai_kosten_per_week:
    'Wat de Doelcoach kost, over álle gebruikers samen — één rekening bij ' +
    'Anthropic. Bewust niet voor `authenticated`: het totaal verraadt hoeveel ' +
    'anderen de coach gebruiken.',
  ai_verbruik:
    'Het dagverbruik van één gebruiker, voor de meldingen en de tests.',
  check_waarden:
    'Leest de CHECK-waarden uit het schema, zodat de app-lijsten ernaast gelegd ' +
    'kunnen worden (0082). Zonder deze functie vergelijkt zo\'n test zichzelf.',
  definer_bewaking:
    'SECURITY DEFINER-functies zonder `set search_path`, met `pg_temp` niet ' +
    'achteraan, open voor `anon`, of open voor `authenticated` zonder de ' +
    'aanroeper te toetsen (0106, 0114, 0156, 0167). De vijfde tak meldt een ' +
    'uitzondering in het eigen register die geen bezwaar meer dekt.',
  goal_events_bewaking:
    'De allowlist van `goal_events.event_type` naast de vier die tegen ' +
    'domeinregel 7 gewogen zijn — oppervlak 24 volgt het doel en niet de groep, ' +
    'dus een vijfde type verbreedt wat elke gekoppelde groep leest (0181). ' +
    'Meldt ook als de CHECK niet meer de verwachte vorm heeft: onherkenbaar ' +
    'moet een alarm zijn en geen stilte.',
  tijdstempel_bewaking:
    'Kolommen van type timestamptz die de server bij het invoegen zet en die ' +
    'anon of authenticated mag schrijven (0173, sinds 0292 gemeten aan de ' +
    'parseboom in plaats van aan het woord `now()`). Elke teller en elk venster ' +
    'dat op zo\'n kolom rekent is dan te omzeilen. Aanroeper is ' +
    '`tests/rls/tijdstempels.test.ts`. Bewust niet voor `authenticated`: de ' +
    'uitkomst is een kaart van het schema.',
  dagplafondvenster_bewaking:
    'Zoekt per *_dagplafond-trigger de kolom op waar zijn etmaalvenster op rust ' +
    'en meldt het zodra anon of authenticated die kan schrijven (0292). De ' +
    'belofte van rij 603 van docs/ENGINEER-REVIEW.md, die daarvóór met de hand ' +
    'nagekeken werd — en dan op het woord `created_at`, terwijl twee van de ' +
    'achttien vensters op `submitted_at` en `linked_at` rusten. Aanroeper is ' +
    '`tests/rls/dagplafondvenster.test.ts`. Bewust niet voor `authenticated`: ' +
    'de uitkomst wijst aan waar een plafond het dunst is.',
  volgorde_bewaking:
    'De volgordesleutel van een auditspoor: bestaat de kolom, is hij ' +
    '`generated always as identity`, staat de unieke sorteerindex er nog, en ' +
    'heeft geen client er schrijfrecht op (0176). Zonder die sleutel knoopt ' +
    '`created_at` — `now()` is binnen een transactie constant — en ligt de ' +
    'volgorde van het spoor niet vast. Aanroeper is ' +
    '`tests/rls/auditspoor-volgorde.test.ts`.',
  schrijfrechten_bewaking:
    'Schrijfrechten voor `anon` of `authenticated` waar geen policy bij hoort ' +
    '(0101, generiek sinds 0118).',
  standaardrechten_bewaking:
    'Wat de vólgende tabel in `public` aan een niet-ingelogde bezoeker zou geven ' +
    '(0263). De tweede helft van 0261, dat alleen de tabellen opruimde die er ' +
    'stónden. Ziet zowel een grant aan `anon` als een aan `PUBLIC` (0191), en ' +
    'zowel een standaardregel voor `public` als een globale zonder `in schema`. ' +
    'Aanroepers zijn `tests/rls/anonleesrecht.test.ts` en ' +
    '`tests/rls/publieke-grant.test.ts`.',
  domeinregel3_bewaking:
    'De zes sloten op peer-goedkeuring (0093, uitgebreid in 0262). Clausule 1 ' +
    '"nooit jezelf": de RLS-clausule, de CHECK not_self, de trigger die ' +
    '`subject_id` vult, en de foreign key van 0252. Clausule 2 "alleen een ' +
    'groepsgenoot": het lidmaatschap en de koppeling doel-groep, allebei in het ' +
    'lichaam van `fill_approval_subject()`. Aanroeper is ' +
    '`tests/rls/domeinregel3.test.ts`.',
  // ⚠️ Deze twee zijn op 06-09-2026 boven water gekomen doordat
  //    `zonderDefinities()` een puntkomma binnen een `comment on`-tekst als einde
  //    van het statement las (QS8-296). De rest van die zin bleef in de romp
  //    staan, en dáár werden ze allebei genoemd. Ze stonden dus niet op deze
  //    lijst omdat niemand ze miste, maar omdat de controle ze levend noemde.
  realtime_bewaking:
    'Welke tabellen in de realtime-publicatie staan en welke `replica identity` ' +
    'ze dragen (0027). De grendel onder het `REPLICA IDENTITY FULL`-verbod uit ' +
    'CLAUDE.md: met `full` gaat bij een DELETE de volledige oude rij over de lijn, ' +
    'en Supabase past daar geen RLS op toe. Aanroepers zijn ' +
    '`tests/rls/epic7.test.ts` en `tests/rls/epic13.test.ts`.',
  systeembericht_allowlist:
    'De waarden uit de CHECK `chat_messages_system_event_bekend` (0026). Zelfde ' +
    'vorm en dezelfde reden als `bewijseis_allowlist`: zonder zo\'n functie legt ' +
    'de test zijn eigen lijst naast zichzelf. Aanroepers zijn ' +
    '`tests/rls/epic7.test.ts` en `tests/rls/definer-aanroepertoets.test.ts`.',
  bewijseis_allowlist:
    'De waarden uit de CHECK `groups_evidence_policy_valid` (0150). Aanroeper is ' +
    '`tests/rls/bewijseis.test.ts`, dat `BEWIJSEISEN` ernaast legt — een ' +
    'gelijkheidstoets, dus rood ongeacht welke kant het eerst verandert. Zonder ' +
    'zo\'n functie vergelijkt zo\'n test zichzelf, en dat is precies wat er bij ' +
    '0032 misging (QS8-261).',
  sleutelzetters:
    'Functies die de ontgrendelsleutel van het archief noemen (0153). Hoort leeg ' +
    'te zijn — alleen `heropen_groep()` zet hem en alleen ' +
    '`archief_blijft_archief()` leest hem. Aanroeper is ' +
    '`tests/rls/archief-leesbaar.test.ts`.',
  archiefleesgat:
    'Policies die aan de verkeerde kant van de lees/schrijf-splitsing van 0153 ' +
    'staan. Hoort leeg te zijn. Aanroeper is ' +
    '`tests/rls/archief-leesbaar.test.ts`. ⚠️ Tweezijdig, en de tweede richting ' +
    'is de gevaarlijke: een SELECT-policy die een archief nog uitsluit is een ' +
    'gemis, een schrijfpolicy die er een doorlaat is een lek.',
  barrierelezers:
    'Welke functies `group_visible_streaks` lezen (0151). Hoort leeg te zijn. ' +
    'Aanroeper is `tests/rls/reeksen-van-een-groep.test.ts`. ⚠️ Dit is de énige ' +
    'grendel op de réden van 0151: alle andere tests daar toetsen dat de twee ' +
    'paden hetzelfde géven, en dat blijft waar als iemand de dure join naar de ' +
    'barrière-view terugzet. Gemeten: die terugzetting maakt nul van de elf ' +
    'andere tests rood.',
  leesroute_bewaking:
    'Leespolicies die de lidmaatschapstoets zelf uitschrijven of via een te ' +
    'zwakke route ontsluiten (0259). Hoort leeg te zijn. Aanroeper is ' +
    '`tests/rls/hulpfunctiemodel.test.ts`. ⚠️ 📏 De aanleiding: de gedeelde ' +
    'toets vervangen door een eigen join zonder eigenaar- en archieftoets liet ' +
    'de hele RLS-suite groen (1796 passed, 0 failed) terwijl een uitgetreden ' +
    'lid en een gearchiveerde groep er weer bij konden.',
  alleenlezen_bewaking:
    'Welke policyhelften letterlijk `false` zijn terwijl `authenticated` het ' +
    'recht wél heeft (0148). Aanroeper is `tests/rls/alleenlezen.test.ts`, dat ' +
    'zijn fixtures ernaast legt en rood wordt zodra de twee uiteenlopen — in ' +
    'béide richtingen.',
  migratieregister:
    'Het register van het échte project, voor `register:controle`.',
  triggerfuncties_in_de_api:
    'Triggerfuncties die per ongeluk via PostgREST aanroepbaar zijn (0052a).',
  viewrechten_bewaking:
    'Kolomrechten op de views, want RLS kan geen kolommen beperken.',
  herstel_weekdoelstatus:
    '⚠️ Geen bewaking maar de herstelweg ernaast: `weekdoelstatus_afwijkingen()` ' +
    'meldt drift in de statuscache en deze zet hem terug (0096). Met de hand ' +
    'aan te roepen wanneer die eerste iets meldt; `tests/rls/statuscache.test.ts` ' +
    'is de aanroeper die bewijst dat hij werkt.',
  uitnodigingscode_bewaking:
    'De sterkte van `generate_invite_code()` — alfabet, lengte en de drempel ' +
    'tegen modulo-bias — uitleesbaar, zodat `policies.test.ts` hem kan bewaken.',
  lijn_migratieregister_uit:
    'Lijnt het migratieregister uit na een MCP-apply (DEPLOY.md §2.2). ' +
    'Aanroeper is `scripts/migratieregister-uitlijnen.mjs`; een knop hiervoor ' +
    'in de app zou een ontwikkelhandeling in productie zetten.',
};

/**
 * Functies zonder aanroeper waarvan het verdict een productvraag is.
 *
 * ⚠️ **Een derde categorie, en er is een scherpe reden dat hij niet bij de vorige
 *    hoort.** `BEWAAKT_BUITEN_DE_APP` zegt *"deze functie hóórt geen pad door de
 *    app te hebben"*, en het script bewijst dat met een aanroeper in `tests/` of
 *    `scripts/`. Wat hier staat is het tegenovergestelde: een functie die een pad
 *    zou moeten hébben en er geen heeft, waarbij de vraag *of hij dat pad moet
 *    krijgen of moet verdwijnen* niet aan een opruimronde is.
 *
 * ⚠️ **Dit is dus geen parkeerplaats maar een agenda**, en elke regel draagt de
 *    vráág en niet alleen de constatering — zelfde vorm als
 *    `Wordt zwaarder als:` in `docs/ENGINEER-REVIEW.md`. Wie hier iets neerzet
 *    zonder de vraag op te schrijven, heeft de controle uitgezet.
 *
 * @type {Record<string, string>}
 */
export const WACHT_OP_EEN_BESLUIT = {
  // ⚠️⚠️ **Leeg, en dat is de goede stand.** `groep_helden` stond hier van
  //    14-09 tot 16-09 met de vraag *"krijgt dit oppervlak een plek op het
  //    groepsscherm, of hoort de RPC weg?"*. QS8-493 heeft die beantwoord — een
  //    eigen kaart op `app/groep/[id].tsx`, bewust niet naast het klassement —
  //    en deze controle meldde zelf dat de rij weg mocht zodra de aanroeper er
  //    was. Precies wat de kop hierboven belooft: een agenda, geen parkeerplaats.
  //
  // ⚠️ De zeven organisatie-RPC's van 0316 (gebouwd als 0299) stonden hier van 17-11-2026
  //    (QS8-652) tot 18-11-2026: de migratie landde vóór de schermen, zoals de epic QS8-650
  //    het knipt. QS8-657 heeft de aanroepers gebouwd en de rijen zijn weg.
  // ⚠️ De twee rolwijzigingen van QS8-695 (0318) hebben nog geen aanroeper: QS8-657
  //    is op een tak zonder 695 gebouwd (vastgesteld bij het hernummeren, 20-11-2026).
  benoem_organisatiebeheerder:
    'Schrijfpad van een organisatiebeheerder (0318, QS8-695). Er is nog geen scherm: QS8-657 is gebouwd vóór QS8-695 en roept hem niet aan. ' +
    '**Vraag:** krijgt hij daar een aanroeper? Zo ja, dan gaat deze rij weg zodra die er is; ' +
    'zo nee, dan hoort de RPC weg.',
  treed_terug_als_organisatiebeheerder:
    'Schrijfpad van een organisatiebeheerder (0318, QS8-695). Er is nog geen scherm: QS8-657 is gebouwd vóór QS8-695 en roept hem niet aan. ' +
    '**Vraag:** krijgt hij daar een aanroeper? Zo ja, dan gaat deze rij weg zodra die er is; ' +
    'zo nee, dan hoort de RPC weg.',
  // ⚠️ De drie teamdoel-RPC's van 0319 en 0320 (QS8-654, QS8-655) stonden hier tot
  //    18-11-2026: het scherm is QS8-658 en heeft de aanroepers gebouwd.
  // ⚠️ De twee afrond-RPC's van QS8-662 (0326) hebben nog geen aanroeper: de
  //    afrondknop op het teamdoelscherm is een vervolgissue (afleverregel QS8-658).
  vraag_teamdoel_afronding:
    'Schrijfpad van een teamafronding (0326, QS8-662). Het scherm is het vervolgissue van QS8-658. ' +
    '**Vraag:** krijgt hij daar een aanroeper? Zo ja, dan gaat deze rij weg zodra die er is; ' +
    'zo nee, dan hoort de RPC weg.',
  keur_teamdoel_goed:
    'Schrijfpad van een teamafronding en de teambonus (0326, QS8-662). Het scherm is het vervolgissue van QS8-658. ' +
    '**Vraag:** krijgt hij daar een aanroeper? Zo ja, dan gaat deze rij weg zodra die er is; ' +
    'zo nee, dan hoort de RPC weg.',
  // ⚠️ `mijn_klassementen()` (0338, QS8-666 deel 3c-db) landt vóór zijn scherm, zoals deel 2 van 666 dat deed: het scherm
  //    "Alle klassementen" (3c-ui) volgt pas nadat de migratie op productie staat en `types:db` is gedraaid.
  mijn_klassementen:
    'Leesfunctie voor het scherm "Alle klassementen" (0338, QS8-666 deel 3c-db). Het scherm is 3c-ui en volgt na de uitrol. ' +
    '**Vraag:** krijgt hij daar een aanroeper? Zo ja, dan gaat deze rij weg zodra die er is; ' +
    'zo nee, dan hoort de RPC weg.',
  // ⚠️ `zet_weekpas_achteraf_in()` (0346, QS8-756) landt vóór zijn scherm: Orchestrator B knipte het issue
  //    in een databasedeel en een UI-vervolgissue, QS8-827 (06-12-2026). Het weekpasblok op Vandaag roept hem aan.
  open_weekpasvensters:
    'Leesfunctie voor het aanbod op Vandaag (0346, QS8-756/827). Het scherm is QS8-827. ' +
    '**Vraag:** krijgt hij daar een aanroeper? Zo ja, dan gaat deze rij weg zodra die er is; ' +
    'zo nee, dan hoort de RPC weg.',
  zet_weekpas_achteraf_in:
    'Schrijfpad van de weekpas achteraf (0346, QS8-756). Het scherm is QS8-827 (weekpasblok op Vandaag). ' +
    '**Vraag:** krijgt hij daar een aanroeper? Zo ja, dan gaat deze rij weg zodra die er is; ' +
    'zo nee, dan hoort de RPC weg.',
};

/** Bestanden waarin een aanroep als "productie" telt. Tests en scripts niet. */
const PRODUCTIEMAPPEN = ['src', 'app', 'supabase/functions'];

/**
 * Haalt elke CHECK op (`tabel`, `kolom`) uit het register.
 *
 * ⚠️ Staat los omdat de lus erbinnen anders vier niveaus diep zit (coderegel 15,
 *    QS8-291). Een naam erbij maakt bovendien leesbaar wát die binnenste lus
 *    doet: vergeten, niet verzamelen.
 */
function vergeetConstraintsOpKolom(huidig, tabel, kolom) {
  for (const [cnaam, c] of huidig) {
    if (c.tabel === tabel && c.kolom === kolom) huidig.delete(cnaam);
  }
}

function bronbestanden(dir, uit = [], vorm = /\.(ts|tsx)$/) {
  for (const naam of readdirSync(dir)) {
    if (naam === 'node_modules' || naam === '.git') continue;
    const pad = join(dir, naam);
    if (statSync(pad).isDirectory()) bronbestanden(pad, uit, vorm);
    else if (vorm.test(naam)) uit.push(pad);
  }
  return uit;
}

/**
 * Alle functienamen die een migratie definieert.
 *
 * ⚠️ `drop function ... ; create or replace function ...` is hier de normale
 *    vorm van een idempotente migratie — 71 van de 99 functies staan zo in het
 *    bestand. Een `drop` betekent dus niet dat de functie weg is.
 */
export function functiesIn(sql) {
  // ⚠️ **In volgorde verwerken en `drop function` honoreren.** Zonder dat telt
  //    élke `create ... function` mee, ook van een functie die een latere
  //    migratie heeft weggegooid — en die verschijnt dan als "dood" terwijl hij
  //    niet bestáát. `markeer_doorgeschoven()` is in 0091 verwijderd en werd zo
  //    gemeld. Vals alarm, en precies het soort melding waardoor je een script
  //    uitzet. `checksIn()` deed dit voor constraints al goed; hier stond het
  //    patroon niet.
  //
  // ⚠️ **De regel is "het laatste woord telt", en dat is met opzet grover dan
  //    de handtekening.** `drop function f(a) ; create function f(a, b)` is in
  //    dit project de normale vorm van een migratie die de vorm van een functie
  //    wijzigt — 71 van de 99 functies staan zo in het bestand. Voor de vraag
  //    die hier gesteld wordt (*bestaat deze náám nog en roept iemand hem aan*)
  //    is de naam het juiste niveau: blijft er één overload over, dan is er iets
  //    om aan te roepen. Voor de vraag of een dróp de goede overload raakt, is
  //    de handtekening wél nodig — die staat in `tests/migraties/idempotentie.ts`.
  const namen = new Set();
  const gebeurtenissen = [];

  for (const m of sql.matchAll(
    /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z0-9_]+)\s*\(/gi,
  )) {
    gebeurtenissen.push({ index: m.index ?? 0, naam: m[1].toLowerCase(), maakt: true });
  }
  for (const m of sql.matchAll(
    /drop\s+function\s+(?:if\s+exists\s+)?(?:public\.)?([a-z0-9_]+)\s*\(/gi,
  )) {
    gebeurtenissen.push({ index: m.index ?? 0, naam: m[1].toLowerCase(), maakt: false });
  }

  gebeurtenissen.sort((a, b) => a.index - b.index);
  for (const g of gebeurtenissen) {
    if (g.maakt) namen.add(g.naam);
    else namen.delete(g.naam);
  }

  return namen;
}

/**
 * De SQL zonder alles wat een functie *over* zichzelf zegt, zodat een functie niet
 * zijn eigen aanroeper wordt.
 *
 * ⚠️ `public.` gaat er hier af. De eerste versie van deze controle miste acht
 *    functies omdat de aanroep `execute function public.noteer_commitment()`
 *    luidt en de negatieve lookbehind op `.` die wegfilterde. Alle acht waren
 *    vals alarm, en dat is precies het soort controle dat je leert negeren.
 *
 * ⚠️ **En sinds 28-08 gaan `grant`, `revoke`, `comment on` en `alter function`
 *    er ook af, want dáár zat de blinde vlek.** Bijna élke functie in dit project
 *    draagt twee regels: `revoke all on function public.f(...)` en
 *    `grant execute on function public.f(...) to ...`. Allebei bevatten `f(`, dus
 *    het aanroeppatroon sloeg erop aan en was iedere functie per definitie
 *    "levend". Het script meldde maandenlang nul — niet omdat er niets dood was,
 *    maar omdat hij niets kón vinden. Dat is dezelfde vorm als bij
 *    `tekst:controle` (QS8-115): een controle die nooit rood is geweest, is een
 *    aanname.
 *
 *    Gevonden door de controleronde van 28-08, die drie datalaagfuncties zonder
 *    één aanroeper vond terwijl dit script groen stond.
 */
export function zonderDefinities(sql) {
  let romp = sql
    // ⚠️ **Commentaar eerst, en dat is op 28-08 gemeten.** Een migratiekop legt
    //    uit wát een functie doet en noemt hem daarbij mét haakjes — en dan
    //    telde de uitleg als de aanroeper. Het overkwam deze sessie zelf: een
    //    ⚠️-regel in 0122 noemde `initplan_bewaking()`, waarna de controle die
    //    functie levend noemde. Dezelfde klasse als de grant-regels hieronder:
    //    de tekst óver een functie is geen gebruik ervan.
    //
    //    Met commentaar eruit meldde het script dertien functies in plaats van
    //    nul. Elf daarvan zijn bewakingen en ops-functies en staan nu op
    //    `BEWAAKT_BUITEN_DE_APP`; één was een echte vondst (`weekpas_stand`,
    //    verwijderd in 0124) en één bestond helemaal niet meer — zie
    //    `functiesIn()` hieronder.
    .replace(/--[^\n]*/g, ' ')
    .replace(/\bpublic\./gi, '')
    .replace(/create\s+(?:or\s+replace\s+)?function\s+([a-z0-9_]+)\s*\(/gi, ' ');

  // ⚠️ Alles wat een recht of een toelichting op een functie zet.
  //
  // ⚠️ **Deze vier liepen tot 06-09-2026 op `[^;]*;` en dát was een gat**, met
  //    dezelfde vorm als het commentaargat hierboven: de tekst óver een functie
  //    telde als gebruik ervan. `comment on function f() is '… rijen; …';` heeft
  //    een puntkomma binnen de tekst, `[^;]*;` stopt daar, en de rest van de zin
  //    blijft in de romp staan — inclusief elke andere functienaam mét haakjes
  //    die erin genoemd wordt. Gevolg: die functie heet levend terwijl niemand
  //    hem aanroept. Gevonden doordat een nieuwe comment-regel in 0182 er één
  //    bevatte; `ai_verbruik()` werd daardoor als aangeroepen gelezen.
  //
  //    `zonderStatement()` zoekt de afsluitende puntkomma buiten tekstliteralen,
  //    en dat is het verschil tussen "de eerste puntkomma" en "het einde van het
  //    statement".
  for (const start of [
    /\b(?:grant|revoke)\b[^;']*?\bon\s+function\b/gi,
    // ⚠️ Élk `comment on` en niet alleen die op een functie: een toelichting op
    //    een tabel, kolom, constraint of policy is net zo min een aanroep, en die
    //    vier stonden er niet in.
    /\bcomment\s+on\b/gi,
    /\balter\s+function\b/gi,
    /\bdrop\s+function\s+(?:if\s+exists\s+)?[a-z0-9_]+/gi,
  ]) {
    romp = zonderStatement(romp, start);
  }

  return romp;
}

/**
 * Haalt elk statement weg dat op `start` begint, tot en met de puntkomma die het
 * afsluit.
 *
 * ⚠️ **Een puntkomma binnen een tekstliteraal sluit niets af.** Dat is de hele
 *    reden dat dit geen `[^;]*;` is. `''` binnen een literaal is een ontsnapte
 *    apostrof en geen einde; opeenvolgende literalen aan elkaar geplakt (de vorm
 *    die elke `comment on` in dit project gebruikt) worden zo elk apart gelezen.
 *
 * ⚠️ Loopt het statement zonder puntkomma af — een afgekapt bestand — dan gaat
 *    de rest weg. Dat is de behoedzame kant: liever een naam te veel als dood
 *    gemeld dan een dode functie die levend heet.
 *
 * ⚠️ **Dit is geen SQL-parser, en dat hoort de volgende lezer te weten.** Hij kent
 *    geen dollar-quoting (`$$…$$`), en `zonderDefinities()` haalt bovendien de
 *    `--`-regels weg vóórdat hier naar apostrofs gekeken wordt. Een `--` binnen
 *    een tekstliteraal kan de apostrofs dus onbalanceren en deze scanner de rest
 *    van het bestand laten opeten. De richting daarvan is fail-loud — er worden
 *    dan functies ten onrechte als dood gemeld en de controle wordt rood — dus
 *    het is geen gat. Gemeld door de security-review op QS8-296.
 *
 * @param {string} sql
 * @param {RegExp} start globale regex die het begin van het statement vindt
 * @returns {string}
 */
export function zonderStatement(sql, start) {
  const stukken = [];
  let gelezen = 0;
  start.lastIndex = 0;

  for (let m = start.exec(sql); m !== null; m = start.exec(sql)) {
    stukken.push(sql.slice(gelezen, m.index), ' ');
    gelezen = eindeVanStatement(sql, m.index + m[0].length);
    start.lastIndex = gelezen;
  }

  stukken.push(sql.slice(gelezen));
  return stukken.join('');
}

/**
 * De plek ná de puntkomma die het statement dat op `vanaf` loopt afsluit.
 *
 * ⚠️ Een apostrof zet de tekstmodus aan of uit, en een verdubbelde apostrof gaat
 *    daardoor vanzelf goed: sluiten en meteen weer openen komt op hetzelfde neer.
 *    Ontbreekt de puntkomma — een afgekapt bestand — dan is dat het einde.
 *
 * @param {string} sql
 * @param {number} vanaf
 * @returns {number}
 */
function eindeVanStatement(sql, vanaf) {
  let inTekst = false;

  for (let i = vanaf; i < sql.length; i += 1) {
    if (sql[i] === "'") inTekst = !inTekst;
    else if (sql[i] === ';' && !inTekst) return i + 1;
  }

  return sql.length;
}

/** De namen die `src/`, `app/` en `supabase/functions/` via `.rpc()` aanroepen. */
export function rpcAanroepenIn(bron) {
  const namen = new Set();
  for (const m of bron.matchAll(/\.rpc\(\s*['"`]([a-z0-9_]+)['"`]/gi)) {
    namen.add(m[1].toLowerCase());
  }
  return namen;
}

/**
 * Of `naam` ergens als functieaanroep in `bron` voorkomt.
 *
 * ⚠️ Alleen bedoeld als bewijs bij `BEWAAKT_BUITEN_DE_APP`, nooit als bewijs van
 *    leven — zie de toelichting in `controleer()`.
 */
export function genoemdIn(bron, naam) {
  return new RegExp(`(?<![a-z0-9_])${naam}(\\s*\\(|['"\`])`, 'i').test(bron);
}

/** Functies zonder enige aanroeper — niet in de database, niet in productiecode. */
export function functiesZonderAanroeper({ sql, prodBron }) {
  const gedefinieerd = functiesIn(sql);
  const romp = zonderDefinities(sql);
  const rpc = rpcAanroepenIn(prodBron);

  const dood = [];
  for (const naam of gedefinieerd) {
    if (rpc.has(naam)) continue;
    if (new RegExp(`(?<![a-z0-9_])${naam}\\s*\\(`, 'i').test(romp)) continue;
    dood.push(naam);
  }
  return dood.sort();
}

/**
 * Het CHECK-landschap zoals de migraties het achterlaten.
 *
 * ⚠️ **In volgorde verwerken en `drop constraint` honoreren.** De verkenning
 *    vond `goals_risk_status_valid` als dode constraint, maar die bestaat al
 *    sinds 0050 niet meer — de risicokolommen zijn toen naar `goal_risk`
 *    verhuisd. Een controle die alleen naar het laatste `check (...)` kijkt,
 *    meldt constraints die er niet zijn, en dat is dezelfde valse-alarmklasse
 *    als hierboven.
 */
export function checksIn(bestanden) {
  const huidig = new Map();

  for (const { naam, sql } of bestanden) {
    for (const m of sql.matchAll(/drop\s+constraint\s+(?:if\s+exists\s+)?([a-z0-9_]+)/gi)) {
      huidig.delete(m[1].toLowerCase());
    }

    // ⚠️ Een kolom die weggaat, neemt zijn CHECK mee. 0050 verhuisde de
    //    risicokolommen naar `goal_risk` met `drop column` en liet
    //    `goals_risk_status_valid` daarmee verdwijnen zonder hem ooit bij naam
    //    te noemen. De eerste versie van deze controle meldde die constraint
    //    dus als dood terwijl hij al maanden niet meer bestond.
    for (const m of sql.matchAll(
      /alter\s+table\s+(?:only\s+)?(?:public\.)?([a-z0-9_]+)[\s\S]*?drop\s+column\s+(?:if\s+exists\s+)?([a-z0-9_]+)/gi,
    )) {
      vergeetConstraintsOpKolom(huidig, m[1].toLowerCase(), m[2].toLowerCase());
    }

    for (const m of sql.matchAll(/constraint\s+([a-z0-9_]+)\s+check\s*\(/gi)) {
      const body = haakjesBlok(sql, m.index + m[0].length - 1);
      if (body === null) continue;
      const kolom = /^\s*\(?\s*([a-z0-9_]+)/i.exec(body)?.[1]?.toLowerCase() ?? null;
      const waarden = [...new Set([...body.matchAll(/'([a-z0-9_]+)'/g)].map((x) => x[1]))];
      if (waarden.length < 2) continue;
      huidig.set(m[1].toLowerCase(), {
        bestand: naam,
        tabel: tabelVoor(sql, m.index),
        kolom,
        waarden,
        body,
      });
    }
  }
  return huidig;
}

/**
 * De tabel waar de constraint op `positie` bij hoort: de dichtstbijzijnde
 * `create table` of `alter table` erboven.
 *
 * ⚠️ Niet uit de constraintnaam afleiden. `groups_approval_rule_valid` levert
 *    met elke denkbare afkapregel `groups_approval` op in plaats van `groups`,
 *    en dan zoekt de uitzonderingenlijst naar een sleutel die niemand ooit
 *    intikt.
 */
function tabelVoor(sql, positie) {
  const ervoor = sql.slice(0, positie);
  const treffers = [
    ...ervoor.matchAll(/(?:create|alter)\s+table\s+(?:if\s+not\s+exists\s+|only\s+)?(?:public\.)?([a-z0-9_]+)/gi),
  ];
  return treffers.length ? treffers[treffers.length - 1][1].toLowerCase() : null;
}

/** Het blok vanaf het openingshaakje op `start`, haakjes meetellend. */
function haakjesBlok(tekst, start) {
  let diepte = 0;
  for (let i = start; i < tekst.length; i++) {
    if (tekst[i] === '(') diepte++;
    else if (tekst[i] === ')') {
      diepte--;
      if (diepte === 0) return tekst.slice(start + 1, i);
    }
  }
  return null;
}

/** De SQL met alle CHECK-bodies eruit, zodat een waarde niet zijn eigen schrijver is. */
export function zonderChecks(sql) {
  let uit = '';
  let i = 0;
  const re = /check\s*\(/gi;
  let m;
  while ((m = re.exec(sql)) !== null) {
    const body = haakjesBlok(sql, m.index + m[0].length - 1);
    if (body === null) continue;
    uit += sql.slice(i, m.index);
    i = m.index + m[0].length + body.length + 1;
    re.lastIndex = i;
  }
  return uit + sql.slice(i);
}

/**
 * Elke CHECK-waarde die in méér dan één tabel voorkomt, met de tabellen erbij.
 *
 * ⚠️⚠️ **Dit register bestaat omdat de tekstzoektocht van
 *    `waardenZonderSchrijver()` tabelblind is.** Die beslist of een waarde ooit
 *    geschreven wordt door `'waarde'` in álle bronbestanden te zoeken — zonder
 *    te weten bij wélke tabel de treffer hoort. Komt dezelfde naam in twee
 *    tabellen voor, dan dekt een schrijver van de ene de andere af en zwijgt de
 *    controle over een dode waarde. Dat is één keer echt gebeurd
 *    (`points_ledger.reason = 'milestone_done'`, gedekt door
 *    `chat_messages.system_event`) en het heeft een verkeerd argument in twee
 *    documenten gezet.
 *
 * ⚠️ **De echte reparatie is een tabelbewuste toets, en die kan niet:** de bron
 *    zegt niet bij welke tabel een stringliteraal hoort. Dit register is de
 *    tweede keus — het maakt niet onmogelijk dat het opnieuw gebeurt, maar het
 *    maakt zichtbaar wannéér het risico groeit.
 *
 * ⚠️⚠️ **En dat het nodig is, is gemeten en niet bedacht.** De dossierrij van
 *    27-08 telde er **veertien** en zei: *"wordt zwaarder als er een vijftiende
 *    bijkomt."* 📏 Op 06-09-2026 zijn het er **zesentwintig**. Er kwam er niet
 *    één bij maar twaalf, vrijwel allemaal in één keer met migratie 0142, die
 *    dezelfde vijftien categorienamen op `goals`, `groups` én `profiles` zette.
 *    Niemand heeft dat gemerkt, want er was niets dat kón melden — en dat is
 *    precies wat dit register nu doet.
 *
 * De ratel slaat twee kanten op, net als bij `BEWUST_ONGESCHREVEN`: een waarde
 * die erbij komt is rood, en een waarde die hier staat maar niet meer gedeeld
 * is, is óók rood. Anders wordt dit een lijst met namen uit het verleden.
 *
 * @type {Record<string, string[]>}
 */
export const GEDEELDE_WAARDEN = {
  // ⚠️ **`organizations` en `organization_members` — QS8-652, migratie 0316.**
  //    Met de hand nagelopen per tabel: `active` is op beide de default en
  //    wordt door `maak_organisatie()` en `word_organisatielid()` geschreven;
  //    `admin` door `maak_organisatie()`, `member` door `word_organisatielid()`,
  //    `inactive` door `verlaat_organisatie()` en `zet_organisatielid_uit()`.
  //    ⚠️ `organizations.status = 'archived'` heeft vandaag **géén** schrijver:
  //    de archiveer-RPC uit besluit 13 is niet gebouwd. Deze controle ziet dat
  //    niet — de waarde staat als tekst in de where-clausules van 0316 en telt
  //    daardoor als geschreven (📏 een rij in `BEWUST_ONGESCHREVEN` werd hier
  //    meteen als verlopen gemeld). Het staat daarom als keuze 7 in
  //    `docs/decisions/2026-11-17-organisaties-en-lidmaatschappen.md`.
  // ⚠️ **`team_goals` — QS8-654, migratie 0319.** Met de hand nagelopen: `active`
  //    is de default en wordt door `maak_teamdoel()` geschreven. `completed`
  //    schrijft `keur_teamdoel_goed()` sinds QS8-662 (0326). `archived` heeft
  //    vandaag **géén** schrijver: archiveren is niet gepland. Dezelfde blinde vlek als bij
  //    `organizations.archived` hierboven; het staat in de aannames van
  //    `docs/decisions/2026-11-17-teamdoelen-en-aandelen.md`.
  active: ['goals', 'group_members', 'groups', 'organization_members', 'organizations', 'team_goals'],
  // QS8-835 (0345): de jobnamen van `pg_cron`. `uurjob_aanroepen` en `uurjob_slot`
  // dragen dezelfde CHECK-lijst; `roep_uurjob_aan()` en `neem_uurjob_slot()` schrijven
  // ze, en `tests/scripts/uurjobs-controle.test.ts` legt ze naast `PG_CRON_JOBS`.
  // QS8-839 (0346): `koppelen` erbij, met dezelfde schrijvers.
  koppelen: ['uurjob_aanroepen', 'uurjob_slot'],
  notificaties: ['uurjob_aanroepen', 'uurjob_slot'],
  rollover: ['uurjob_aanroepen', 'uurjob_slot'],
  admin: ['group_members', 'organization_members'],
  // QS8-736: `badge` is de sleutel in `xp_grootboek` (xp_na_badge) en in de payload van
  // `prestatie_gedeeld`; allebei worden geschreven (deel_prestatie() en de XP-trigger).
  badge: ['chat_messages', 'xp_grootboek'],
  approved: ['completion_approvals', 'deadline_requests', 'weekly_goals'],
  archived: ['goal_events', 'goals', 'groups', 'organizations', 'team_goals'],
  building: ['goals', 'groups', 'profiles'],
  business: ['goals', 'groups', 'profiles'],
  cancelled: ['commitment_events', 'commitments', 'weekly_goals'],
  completed: ['goal_events', 'goals', 'team_goals'],
  connection: ['goals', 'groups', 'profiles'],
  created: ['commitment_events', 'goal_events'],
  creativity: ['goals', 'groups', 'profiles'],
  done: ['ai_jobs', 'milestones'],
  en: ['groups', 'milestone_tips', 'profiles'],
  inactive: ['group_members', 'organization_members'],
  fitness: ['goals', 'groups', 'profiles'],
  // ⚠️ **Met de hand nagelopen per tabel, zoals de melding vraagt (QS8-379).**
  //    `daily_moves`: `deelDagzet()` schrijft `group`, de kolom staat in de
  //    INSERT-grant. `todo_items`: hier stond *"niets schrijft hem"*, met de
  //    voorwaarde erbij — *kijk hier opnieuw zodra QS8-381 landt; komt er dan
  //    geen schrijver, dan hoort de waarde uit de CHECK*.
  //    ✅ **Die voorwaarde is ingetreden en de uitkomst is de andere kant op:
  //    `zet_taakzichtbaarheid()` (0248) schrijft hem.** De kolom blijft voor
  //    geen enkele client schrijfbaar — het pad is de RPC, die door `pin_taak()`
  //    heen komt met een sessiesleutel — maar `group` is niet langer een waarde
  //    die vooruitlopend bestaat. Hij is bereikbaar, en dus is deze rij geen
  //    uitstel meer.
  // ⚠️ **De zes heldsleutels — QS8-471, migratie 0264.** Ze staan in de CHECK van
  //    zowel `hero_profiles` als `hero_appearances`, en dat maakt de
  //    schrijverstoets voor allebei blind: een treffer in de bron kan van de
  //    andere tabel komen.
  //
  //    📏 Met de hand nagelopen per tabel, zoals de melding vraagt. **Vandaag
  //    schrijft niets ze, in geen van beide tabellen** — grep op `hero_profiles`
  //    en `hero_appearances` in `src/`, `app/` en `supabase/functions/` geeft nul
  //    treffers. Dat is geen dode waarde maar een fundering vóór zijn afnemers:
  //    QS8-474 schrijft `hero_profiles` vanuit de quiz, QS8-475 schrijft
  //    `hero_appearances` vanuit de Edge Function onder `service_role`.
  //
  //    ⚠️ Kijk hier opnieuw zodra die twee geland zijn. Schrijft er dán nog
  //       niets, dan is dát de bevinding en horen de waarden uit de CHECK.
  forge: ['hero_appearances', 'hero_profiles'],
  // QS8-755: `group` is ook `ref_type` van de `group_digest`-rij in `notifications_sent`
  // (groepsdigest_voor() kiest hem, stuurGroepsdigest() schrijft hem via stuur()).
  group: ['daily_moves', 'notifications_sent', 'todo_items'],
  huddle_day_changed: ['chat_messages', 'group_events'],
  ignis: ['hero_appearances', 'hero_profiles'],
  lucerna: ['hero_appearances', 'hero_profiles'],
  meridian: ['hero_appearances', 'hero_profiles'],
  milestone_done: ['chat_messages', 'points_ledger'],
  member: ['group_members', 'organization_members'],
  mindfulness: ['goals', 'groups', 'profiles'],
  nl: ['groups', 'milestone_tips', 'profiles'],
  nutrition: ['goals', 'groups', 'profiles'],
  open: ['deadline_requests', 'groups', 'reports'],
  other: ['goals', 'groups', 'profiles', 'reports'],
  pending: ['group_join_requests', 'weekly_goals'],
  // ⚠️ In beide tabellen de standaard: `daily_moves` via de kolomgrant,
  //    `todo_items` via de default en de conjunct in `todo_items_insert` (0246).
  //    ⚠️ Sinds 0248 is dit voor `todo_items` niet meer de énige geschreven
  //    waarde: `zet_taakzichtbaarheid()` zet een gedeelde taak ook weer terug op
  //    `private`. Dat terugpad is met opzet gebouwd — een zichtbaarheid die maar
  //    één kant op kan is geen keuze maar een val (de les van `daily_moves`,
  //    migratie 0197).
  private: ['daily_moves', 'todo_items'],
  productivity: ['goals', 'groups', 'profiles'],
  quip: ['hero_appearances', 'hero_profiles'],
  resolved: ['commitment_events', 'commitments'],
  self_care: ['goals', 'groups', 'profiles'],
  skills: ['goals', 'groups', 'profiles'],
  strix: ['hero_appearances', 'hero_profiles'],
  study: ['goals', 'groups', 'profiles'],
  todo: ['milestones', 'weekly_goals'],
};

/**
 * Welke CHECK-waarden vandaag in meer dan één tabel staan.
 *
 * @param {{ naam: string, sql: string }[]} bestanden
 * @returns {Record<string, string[]>}
 */
export function gedeeldeWaarden(bestanden) {
  const perWaarde = new Map();
  for (const [, c] of checksIn(bestanden)) {
    if (c.tabel === null || c.tabel === undefined) continue;
    for (const waarde of c.waarden) {
      if (!perWaarde.has(waarde)) perWaarde.set(waarde, new Set());
      perWaarde.get(waarde).add(c.tabel);
    }
  }
  const uit = {};
  for (const [waarde, tabellen] of [...perWaarde].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (tabellen.size > 1) uit[waarde] = [...tabellen].sort();
  }
  return uit;
}

/**
 * Het verschil tussen wat er gemeten is en wat er in het register staat.
 *
 * ⚠️ **Ook de tabellen tellen mee en niet alleen de naam.** Komt er bij `done`
 *    een derde tabel bij, dan is het risico gegroeid terwijl de náám al in het
 *    register stond — en dan zou een vergelijking op namen alleen zwijgen. Dat
 *    is dezelfde vorm als de fout die dit hele issue veroorzaakte: kijken naar
 *    het ding en niet naar waar het bij hoort.
 */
export function gedeeldVerschil(gemeten, register = GEDEELDE_WAARDEN) {
  const nieuw = [];
  const veranderd = [];
  const verdwenen = [];
  for (const [waarde, tabellen] of Object.entries(gemeten)) {
    const bekend = register[waarde];
    if (bekend === undefined) nieuw.push({ waarde, tabellen });
    else if (bekend.join(',') !== tabellen.join(',')) veranderd.push({ waarde, tabellen, bekend });
  }
  for (const waarde of Object.keys(register)) {
    if (!(waarde in gemeten)) verdwenen.push(waarde);
  }
  return { nieuw, veranderd, verdwenen };
}

/** CHECK-waarden die geen enkel pad ooit schrijft. */
/**
 * @param {{
 *   bestanden: { naam: string, sql: string }[],
 *   prodBron: string,
 *   elders?: Record<string, string>,
 * }} invoer
 */
export function waardenZonderSchrijver({ bestanden, prodBron, elders = TREFFER_HOORT_ELDERS }) {
  const checks = checksIn(bestanden);
  const romp = zonderChecks(bestanden.map((b) => b.sql).join('\n'));

  const dood = [];
  for (const [naam, c] of checks) {
    const tabel = c.tabel;
    for (const waarde of c.waarden) {
      const rij = { constraint: naam, kolom: c.kolom, waarde, bestand: c.bestand, tabel };

      // ⚠️ Eerst het register, dán de tekstzoektocht. Staat de waarde hier, dan
      //    is een treffer elders geen bewijs — zie `TREFFER_HOORT_ELDERS`.
      if (sleutelVan(rij) in elders) {
        dood.push(rij);
        continue;
      }

      if (new RegExp(`['"\`]${waarde}['"\`]`).test(prodBron)) continue;
      if (new RegExp(`'${waarde}'`).test(romp)) continue;
      dood.push(rij);
    }
  }
  return dood;
}

/** De sleutel waaronder een dode waarde in `BEWUST_ONGESCHREVEN` staat. */
export function sleutelVan({ tabel, kolom, waarde }) {
  return `${tabel}.${kolom}=${waarde}`;
}

/**
 * @param {{
 *   bestanden: { naam: string, sql: string }[],
 *   prodBron: string,
 *   testBron?: string,
 *   bewust?: Record<string, string>,
 *   bewaakt?: Record<string, string>,
 *   wacht?: Record<string, string>,
 * }} invoer
 */
export function controleer({
  bestanden,
  prodBron,
  testBron = '',
  bewust = BEWUST_ONGESCHREVEN,
  bewaakt = BEWAAKT_BUITEN_DE_APP,
  wacht = WACHT_OP_EEN_BESLUIT,
}) {
  const sql = bestanden.map((b) => b.sql).join('\n');
  const alleZonder = functiesZonderAanroeper({ sql, prodBron });

  // ⚠️ Een naam op `bewaakt` zet de controle niet uit: de aanroeper buiten de app
  //    moet er ook echt zijn. Zonder deze splitsing is dit een lijst waarop je
  //    een dode functie parkeert, en dat is precies wat deze controle moet vinden.
  //
  // ⚠️ Hier telt élke vermelding en niet alleen `.rpc('naam')`, en dat is geen
  //    slordigheid maar het verschil in wat er bewezen wordt. Aan de productiekant
  //    gaat het om "loopt hier een pad heen" en dan is de vorm van de aanroep het
  //    bewijs. Hier gaat het om "kijkt er iets buiten de app naar", en dat doen
  //    deze twee allebei ánders: `functies-controle.mjs` doet een kale `fetch()`
  //    op `/rest/v1/rpc/…` én een `select` via psql, en
  //    `migratieregister-uitlijnen.mjs` heeft een eigen `rpc()`-hulpje. Een
  //    strenge vorm meldde die twee als ongetest terwijl ze allebei in `/audit`
  //    draaien — vals alarm, en dat is precies wat je leert negeren.
  const functies = alleZonder.filter((naam) => !(naam in bewaakt) && !(naam in wacht));

  // ⚠️ Ook deze lijst loopt achter zodra de vraag beantwoord is: een naam die
  //    inmiddels een aanroeper heeft, hoort eraf. Zelfde vorm als `verouderd`.
  const beslistVerouderd = Object.keys(wacht).filter((naam) => !alleZonder.includes(naam));
  const beloofdMaarOngetest = alleZonder.filter(
    (naam) => naam in bewaakt && !genoemdIn(testBron, naam),
  );

  // ⚠️ En de andere kant, net als bij `verouderd` hieronder: een naam op de
  //    lijst die inmiddels een echte aanroeper heeft, hoort eraf.
  const bewaaktVerouderd = Object.keys(bewaakt).filter((naam) => !alleZonder.includes(naam));
  const alleDood = waardenZonderSchrijver({ bestanden, prodBron });
  const dood = new Set(alleDood.map(sleutelVan));

  return {
    functies,
    // ⚠️ **De ratel onder de tekstzoektocht.** Zolang een waarde bij één tabel
    //    hoort, bewijst een treffer in de bron dat híj geschreven wordt. Zodra
    //    hij gedeeld is, bewijst diezelfde treffer dat niet meer — en dat is
    //    precies de stilte waar dit issue over gaat. Het register kan dat niet
    //    voorkomen; het maakt zichtbaar wanneer het risico groeit.
    gedeeld: gedeeldVerschil(gedeeldeWaarden(bestanden)),
    beloofdMaarOngetest,
    bewaaktVerouderd,
    beslistVerouderd,
    waarden: alleDood.filter((w) => !(sleutelVan(w) in bewust)),
    // ⚠️ **De andere kant van het register, en die ontbrak.** Een uitzondering
    //    die niet meer nodig is, valt stil buiten beeld: de filter hierboven
    //    haalt hem weg, dus de controle blijft groen en de réden blijft staan.
    //    Op 28-08 waren er twee zo — `approval_rule=majority` (QS8-65 bouwde
    //    hem) en `season_cadence=monthly` (QS8-79, een paar uur later). Beide
    //    beweerden dat de feature niet bestond terwijl hij er stond.
    //
    // ⚠️ Dezelfde vorm als `verdwenen` in `zichtbaarheid-controle` en
    //    `klokgrens-controle`: een register dat achterloopt geeft redenen voor
    //    een toestand die er niet meer is, en dat is erger dan geen register —
    //    want wie het leest, leest de stand van zaken verkeerd.
    verouderd: Object.keys(bewust).filter((sleutel) => !dood.has(sleutel)),
  };
}

function hoofd() {
  const migMap = join(WORTEL, 'supabase/migrations');
  const bestanden = readdirSync(migMap)
    .filter((n) => n.endsWith('.sql'))
    .sort()
    .map((naam) => ({ naam, sql: readFileSync(join(migMap, naam), 'utf8') }));

  const prodBron = PRODUCTIEMAPPEN.flatMap((m) => bronbestanden(join(WORTEL, m)))
    .map((p) => readFileSync(p, 'utf8'))
    .join('\n');

  // ⚠️ Apart van `prodBron` en met opzet: een aanroep uit `tests/` of `scripts/`
  //    maakt een functie níét levend (de les van EPIC 9). Hij telt alleen als
  //    bewijs bij een naam op `BEWAAKT_BUITEN_DE_APP`.
  const testBron = ['tests', 'scripts']
    .flatMap((m) => bronbestanden(join(WORTEL, m), [], /\.(ts|tsx|mjs)$/))
    .map((p) => readFileSync(p, 'utf8'))
    .join('\n');

  const {
    functies,
    beloofdMaarOngetest,
    bewaaktVerouderd,
    beslistVerouderd,
    waarden,
    verouderd,
    gedeeld,
  } = controleer({
    bestanden,
    prodBron,
    testBron,
  });

  if (
    functies.length === 0 &&
    beloofdMaarOngetest.length === 0 &&
    bewaaktVerouderd.length === 0 &&
    beslistVerouderd.length === 0 &&
    waarden.length === 0 &&
    verouderd.length === 0 &&
    gedeeld.nieuw.length === 0 &&
    gedeeld.veranderd.length === 0 &&
    gedeeld.verdwenen.length === 0
  ) {
    const aantal = functiesIn(bestanden.map((b) => b.sql).join('\n')).size;
    const buiten = Object.keys(BEWAAKT_BUITEN_DE_APP).length;
    const wachtend = Object.keys(WACHT_OP_EEN_BESLUIT).length;
    // ⚠️ Drie getallen en geen één. Eén totaal maakt de tweede en derde groep
    //    onzichtbaar, en zo is de blinde vlek van 28-08 ontstaan: alles telde
    //    als "levend" en niemand kon zien waaróm.
    console.log(
      `dode-keten-controle: ${aantal} functies hebben allemaal een verdict — ` +
        `${aantal - buiten - wachtend} met een pad door de app, ${buiten} bewakingen ` +
        `en ops-functies met een aanroeper in tests/ of scripts/, en ${wachtend} ` +
        `zonder pad waar het verdict een productvraag is. Elke CHECK-waarde ` +
        `wordt ergens geschreven of staat met reden op de lijst; ` +
        `${Object.keys(GEDEELDE_WAARDEN).length} waarden staan in meer dan één tabel ` +
        `en maken de schrijverstoets daar blind.`,
    );
    return 0;
  }

  for (const naam of functies) {
    console.error(
      `✗ ${naam}() wordt door niets aangeroepen — niet via .rpc() uit src/, app/ of ` +
        `supabase/functions/, en niet door een trigger, policy, view of andere functie.`,
    );
  }
  for (const naam of beloofdMaarOngetest) {
    console.error(
      `✗ ${naam}() staat op BEWAAKT_BUITEN_DE_APP ("de test of het script is de ` +
        `aanroeper"), maar er staat nergens in tests/ of scripts/ een aanroep. Een ` +
        `bewaking zonder aanroeper is een aanname — zet er een test op of haal hem ` +
        `van de lijst.`,
    );
  }
  for (const naam of beslistVerouderd) {
    console.error(
      `✗ ${naam}() staat op WACHT_OP_EEN_BESLUIT maar heeft inmiddels een ` +
        `aanroeper. De vraag is dus beantwoord — haal hem van de lijst.`,
    );
  }
  for (const naam of bewaaktVerouderd) {
    console.error(
      `✗ ${naam}() staat op BEWAAKT_BUITEN_DE_APP maar heeft inmiddels een echte ` +
        `aanroeper. Haal hem van de lijst, anders geeft het register een reden ` +
        `voor een toestand die er niet meer is.`,
    );
  }
  for (const w of waarden) {
    console.error(
      `✗ ${w.tabel}.${w.kolom} mag '${w.waarde}' zijn (${w.constraint}, ${w.bestand}), ` +
        `maar niets schrijft die waarde ooit.`,
    );
  }
  for (const sleutel of verouderd) {
    console.error(
      `✗ BEWUST_ONGESCHREVEN noemt '${sleutel}' een uitzondering, maar die waarde ` +
        `wordt inmiddels wél geschreven. Haal hem eruit.`,
    );
  }

  if (waarden.length > 0 || functies.length > 0) {
    console.error(
      '\nOfwel er ontbreekt een schrijfpad, ofwel de waarde hoort weg zoals in 0082 en ' +
        '0087. Is het bewust en tijdelijk: zet hem in BEWUST_ONGESCHREVEN mét de ' +
        'voorwaarde die hem weer interessant maakt.',
    );
  }
  if (verouderd.length > 0) {
    console.error(
      '\nEen verlopen uitzondering is geen kleinigheid: zolang hij blijft staan, zegt ' +
        'zijn reden dat de feature niet gebouwd is. Wie het register leest als de ' +
        'stand van zaken, leest dan iets dat niet meer klopt.',
    );
  }

  meldGedeeld(gedeeld);
  return 1;
}

/**
 * De uitslag over `GEDEELDE_WAARDEN` — apart, want de uitleg is langer dan de
 * logica en `hoofd()` zit al tegen de vijftig regels aan.
 */
function meldGedeeld({ nieuw, veranderd, verdwenen }) {
  for (const { waarde, tabellen } of nieuw) {
    console.error(
      `✗ '${waarde}' staat nu in meer dan één tabel (${tabellen.join(', ')}) en niet ` +
        'in GEDEELDE_WAARDEN.',
    );
  }
  for (const { waarde, tabellen, bekend } of veranderd) {
    console.error(
      `✗ '${waarde}' staat in andere tabellen dan het register zegt: ` +
        `${tabellen.join(', ')} tegen ${bekend.join(', ')}.`,
    );
  }
  for (const waarde of verdwenen) {
    console.error(`✗ GEDEELDE_WAARDEN noemt '${waarde}', maar die staat nog maar in één tabel.`);
  }

  if (nieuw.length > 0 || veranderd.length > 0) {
    console.error(
      '\nEen gedeelde waarde maakt de schrijverstoets hierboven blind: een treffer in\n' +
        'de bron kan van de ándere tabel komen, en dan zwijgt de controle over een dode\n' +
        'waarde. Ga per tabel na of de waarde daar écht geschreven wordt — met de hand,\n' +
        'want automatisch kan het niet — en zet hem daarna in GEDEELDE_WAARDEN. Is hij\n' +
        'in één van de tabellen dood, dan hoort hij óók in BEWUST_ONGESCHREVEN of\n' +
        'TREFFER_HOORT_ELDERS.',
    );
  }
  if (verdwenen.length > 0) {
    console.error(
      '\nDat is goed nieuws en toch rood, om dezelfde reden als bij BEWUST_ONGESCHREVEN:\n' +
        'een register dat achterloopt, beschrijft een risico dat er niet meer is.',
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(hoofd());
