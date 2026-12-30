#!/usr/bin/env node
/**
 * definers-controle — wie schrijft er met `SECURITY DEFINER` in de kerntabellen?
 *
 * ⚠️ **Dit script bestaat omdat een sweep zich voordeed als een inventarisatie.**
 *    Ronde 5 van QS8-262 haalde bij zeven definer-RPC's de eigenaarspoort weg om
 *    te zien of een test rood werd. Vier van die zeven bleken onbewaakt. Wat
 *    niemand mat is of het er zéven waren: het zijn er twaalf, en de achtste —
 *    `verwijder_weekdoel` — had precies hetzelfde gat. Gevonden door de
 *    security-reviewer, niet door het gereedschap.
 *
 *    De dossierrij die de bevinding laag hield zei *"wordt zwaarder als er een
 *    achtste bijkomt"*, en dat was op de dag van schrijven al onwaar. De echte
 *    aanname was **"de zeven die ik mat zijn de hele klasse"**, en zolang die
 *    opsomming alleen in het hoofd van de meter leeft, is elke volgende ronde
 *    weer een greep.
 *
 * ## Waarom deze klasse geen enkel ander rapport raakt
 *
 * `rls:dekking` meet policies door ze open te zetten. Een `SECURITY DEFINER`
 * -functie komt daar principieel niet langs: hij draait als zijn eigenaar, dus
 * geen enkele policy raakt hem. Zijn poort is de `if` in zijn eigen body, en die
 * staat in geen dekkingsrapport. Dit register is de enige plek waar de klasse
 * geteld wordt.
 *
 * ## ⚠️⚠️ Triggerfuncties horen erbij, en dat is de les van 0149
 *
 * `pin:controle` scopete ooit op `has_function_privilege('authenticated', …,
 * 'EXECUTE')`, en zag daardoor twee `SECURITY DEFINER`-**trigger**functies niet:
 * die hebben dat recht niet nodig, want een trigger vuurt zonder. Een client die
 * een bericht plaatste, vuurde ze wél. Het register telde vijf waar er acht
 * waren.
 *
 * Dat is hier één op één van toepassing, dus de vraag scopet **niet** op het
 * EXECUTE-recht. De reden in het register verschilt per soort:
 *
 * | Soort | Waar zijn autorisatie zit |
 * | -- | -- |
 * | RPC die `authenticated` mag aanroepen | de poort ín de functie — die hoort een test te hebben |
 * | RPC zonder dat recht | de **grant** is de grendel, en die bewaakt `tests/rls/functiegrants.test.ts` |
 * | triggerfunctie | de **policy op de schrijfactie die hem aftrapt** — geen eigen poort |
 *
 * ⚠️ Die derde rij is geen vrijbrief. "Geen eigen poort" is iets anders dan "in
 *    orde": het betekent dat déze controle er niets over zegt en dat de dekking
 *    ergens anders vandaan moet komen. `noteer_ontkoppeling` is het scherpste
 *    voorbeeld — die schrijft `goals.losgekoppeld_op` voor een `old.goal_id` die
 *    hij ongecontroleerd overneemt, en leunt volledig op de DELETE-policy van
 *    `goal_group_links`.
 *
 * ## De SQL kiest niet wie er schrijft
 *
 * Dezelfde reparatie als bij `pin:controle` na 27-08: een regex over
 * `pg_get_functiondef()` leest de definitie **inclusief commentaar**, en sloeg
 * daar aan op een zin die uitlegde wat een functie juist níét doet. De valse
 * positief was het kleine probleem; het grote was dat niemand wist hoeveel valse
 * negatieven eronder zaten.
 *
 * `schrijftNaarKerntabel()` hieronder is daarom een gewone functie, en
 * `tests/scripts/definers-controle.test.ts` biedt hem elke vorm los aan — de
 * vormen die hij moet vinden én de vormen die hij met rust moet laten.
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { psqlArgumenten, verbindingsmelding } from './psql.mjs';

/**
 * De tabellen waar een schrijfactie een autorisatievraag oproept.
 *
 * ⚠️⚠️ **Deze lijst wás de grens van het register, en daarmee de grens van wat
 *    er geteld werd.** Tot 06-09-2026 stonden er vijf tabellen in, allemaal over
 *    een dóél. Daarbuiten schreven **veertien** definer-RPC's die
 *    `authenticated` mag aanroepen aan `groups`, `group_members`,
 *    `deadline_requests`, `approval_withdrawals`, `weekly_plan_steps` en
 *    `badges` — en die stonden in geen enkel rapport. Drie ervan bleken hun
 *    eigenaarspoort ongedekt te hebben (QS8-286).
 *
 *    **Dat is precies het oppervlak waar domeinregel 7 aan hangt.** Wie mag
 *    lezen wat er over een ánder zichtbaar is, wordt bepaald door
 *    groepslidmaatschap — en dat is `group_members`. Een register dat alleen
 *    naar doelen keek, keek langs de helft van het probleem heen.
 *
 * ⚠️ **De les is niet "vijf was te weinig" maar "de lijst is zelf een
 *    aanname".** Dezelfde vorm als de sweep die zich voordeed als
 *    inventarisatie, één laag hoger: het gereedschap dat de klasse telt, trok
 *    zijn eigen grens en niemand mat waar die grens langs liep. Komt er een
 *    tabel bij waar een schrijfactie een autorisatievraag oproept, dan hoort hij
 *    hier — en anders valt de volgende RPC weer buiten élk rapport.
 */
export const KERNTABELLEN = [
  // Over een doel
  'goals',
  'weekly_goals',
  'milestones',
  'completions',
  'points_ledger',
  'weekly_plan_steps',
  'deadline_requests',
  // Over een groep en wie erin zit
  'groups',
  'group_members',
  'approval_withdrawals',
  'badges',
  // Over een commitment device
  //
  // ⚠️ **Deze twee stonden er niet in tot 10-09-2026, en dat kwam boven in de
  //    security-ronde van QS8-181** — precies de vorm van QS8-286, één laag
  //    verder. `herstel_stuurloze_straf()` schrijft `beneficiary_user_id` en
  //    `status = 'resolved'` op een straf en stond alleen in het léésregister,
  //    met een reden die alleen de leesrichting beschreef. Een commitment device
  //    is waar domeinregel 5 over gaat: het mag nooit stilzwijgend aan of los.
  //    Een register dat naar doelen en groepen keek maar niet naar straffen,
  //    keek langs de zwaarste tabel van het schema heen.
  'commitments',
  'commitment_events',
];

/**
 * Het register: elke definer-functie die in een kerntabel schrijft, met waar
 * zijn autorisatie zit. Een functie die hier niet staat, is een functie waar
 * niemand die vraag over gesteld heeft.
 */
const REGISTER = new Map([
  // --- RPC's met een eigenaarspoort, bewaakt door een test -------------------
  ['zet_doelstatus', 'Eigenaarspoort. Bewaakt door `tests/rls/definerpoorten.test.ts` (ronde 5).'],
  ['zet_streefdatum', 'Eigenaarspoort. Bewaakt door `definerpoorten.test.ts`. ⚠️ De zwaarste van de reeks: de directe route om A7 heen.'],
  ['schuif_weekdoel_door', 'Eigenaarspoort. Bewaakt door `definerpoorten.test.ts`.'],
  ['verwijder_weekdoel', 'Eigenaarspoort. Bewaakt door `definerpoorten.test.ts` — de achtste, gevonden bij de review op ronde 5.'],
  [
    'rond_doel_af',
    'Eigenaarspoort. ⚠️ Hier stond "Gemeten: poort weg → `epic9.test.ts` wordt rood", ' +
      'en dat rood was een veranderde fóutreden: die fixture heeft openstaande mijlpalen, ' +
      'dus `open_milestones` ving de mutatie af en de aanroeper kwam nooit bij de `update`. ' +
      'Nagemeten met een doel zónder open mijlpalen: de poort eruit en een vreemde zet het ' +
      'doel van een ander op `completed`. Sinds QS8-283 bewaakt door ' +
      '`definerpoorten.test.ts`, met de groepsgenoot als sterke acteur op een gekoppeld doel.',
  ],
  ['sluit_weekdoel_af', 'Eigenaarspoort. Gemeten: poort weg → `weekpassen.test.ts` wordt rood.'],
  ['trek_goedkeuring_in', 'Moet de goedkeurder zijn én actief lid. Gemeten: poort weg → `besluiten.test.ts` wordt rood.'],
  ['beslis_deadline_verzoek', 'Niet de aanvrager zelf én actief lid. Gemeten: poort weg → `besluiten.test.ts` wordt rood.'],
  [
    'verwijder_doel',
    'Eigenaarspoort. ⚠️ Zelfde geval als `rond_doel_af`: het ene rode test was ' +
      '`expected \'gedeeld_met_groep\' to be \'not_owner\'` — een foutreden, geen effect. ' +
      'Nagemeten met een vers, ongekoppeld doel: de poort eruit en het doel van een ander is weg. ' +
      'Sinds QS8-283 bewaakt door `definerpoorten.test.ts`. ' +
      '⚠️ Twee buddy-predicaten, en ze gedragen zich hier verschillend — noem ze dus bij naam. ' +
      '`shares_group_with_goal()` is niet te raken: hij leest alleen `goal_group_links`, en een doel ' +
      'met een linkrij weigert deze functie al met `gedeeld_met_groep`, een éérdere poort. ' +
      '`shares_group_with_user()` is wél te raken — die leest alleen `group_members` — en wordt ' +
      'gevangen (gemeten: die verruiming maakt de test rood). ' +
      'De eerste vorm wordt toetsbaar zodra `gedeeld_met_groep` verdwijnt of naar achteren schuift.',
  ],
  ['herorden_mijlpalen', 'Toetst `g.owner_id = v_uid` en pint `m.goal_id`. Gemeten: poort weg → één rode test.'],
  [
    'plan_adempauze',
    'Eigenaarspoort. ⚠️ Stapte deze klasse pas in met QS8-227: sindsdien zet een adempauze '
      + 'over een al afgesloten week die week op `excused` en boekt hij het minpunt terug in '
      + '`points_ledger`. Daarvóór schreef de functie alleen in `breathers`. Bewaakt door '
      + '`definerpoorten.test.ts`. ⚠️ Met een eigen doel en een cyclusstart die samenvalt met '
      + 'de gemiste week, want de weekdagtoets zit achter de poort: de bestaande test in '
      + '`epic8.test.ts` zou bij een weggehaalde poort omvallen op `geen_cyclusstart` en dus '
      + 'op een fóutreden. Gemeten: poort weg → de groepsgenoot zet de gemiste week van de '
      + 'eigenaar op `excused` (`expected \'excused\' to be \'missed\'`).',
  ],
  ['dien_opnieuw_in', 'Eigenaarspoort. Gemeten bij de review op ronde 5: poort weg → één rode test.'],
  [
    'zet_week_startdag',
    'Géén losse poort: de scoping zit in de `update … and g.owner_id = v_uid` zelf, ' +
      'en er staat een tweede grendel naast in `update profiles … where id = v_uid`. ' +
      '⚠️ Hier stond tot 05-09 dat dit "de enige RPC is waar de mutatievorm van ronde 5 ' +
      'principieel blind voor is" en dat hij "toetsbaar wordt zodra de scoping naar een ' +
      'aparte `if` verhuist". Béíde helften zijn weerlegd (QS8-282): de conjunct is gewoon ' +
      'weg te halen — de functie draait door en gaf `{"ok": true, "verzet": 2}` — en hij is ' +
      'toetsbaar zonder enige verhuizing. Wat ontbrak was een fixture met een twéede ' +
      'gebruiker erin. Gemeten: zonder die tweede gebruiker nul rood van 963. ' +
      'Bewaakt door `tests/rls/weekstart.test.ts`, met zowel een wildvreemde als een buddy.',
  ],

  // --- Straffen en beloningen: het commitment device (QS8-181) ---------------
  //
  // ⚠️ **Deze vijf kwamen pas in beeld op 10-09-2026**, toen `commitments` en
  //    `commitment_events` aan `KERNTABELLEN` werden toegevoegd. Domeinregel 5:
  //    een commitment device gaat nooit stilzwijgend aan, en dus ook nooit
  //    stilzwijgend los.
  [
    'herstel_stuurloze_straf',
    'Eigenaarspoort (`not_owner`) plus vier standtoetsen, en een bevestiging voor het afwikkelen. ' +
      '⚠️ Stond tot 10-09-2026 in het léésregister met een reden die alleen de leesrichting ' +
      'beschreef — hij schrijft `beneficiary_user_id` en `status = resolved` op een straf. Dat kwam ' +
      'boven in de security-ronde van QS8-181 en is de reden dat de twee commitment-tabellen nu in ' +
      '`KERNTABELLEN` staan. De voorwaarden staan óók in de `where` van beide updates, zodat twee ' +
      'gelijktijdige aanroepen niet allebei een auditrij schrijven.',
  ],
  [
    'zet_groepsgoedkeuring',
    'Beheerderspoort: `is_group_admin(p_group_id)`, ná de teamgroep- en de automatisch-toets en vóór de bevestiging (0387, QS8-926). Elke weigering laat de schakelaar en het spoor ongewijzigd en elke wissel precies één `group_events`-rij en één bericht. Bewaakt door `tests/rls/goedkeuring-zet.test.ts`, waar de beheerderstoets en de bevestiging met de hand gebroken zijn.',
  ],
  [
    'ververs_goedkeuring_vereist',
    'Geen aanroeper onder `authenticated` (geen grant, 0387): enige aanroepers zijn `zet_groepsgoedkeuring()` en de koppeltriggers op `goal_group_links`, en die bepalen de doelen. Schrijft alleen `weekly_goals.goedkeuring_vereist` van open weken; omlaag alleen voor een week die nog niet begonnen is. Bewaakt door `tests/rls/zelf-bevestigen.test.ts` (8 en 9), met de monotone regel met de hand gebroken.',
  ],
  [
    'bevestig_week_zelf',
    'Triggerhulp zonder grant (0387, QS8-926): alleen `mark_weekly_goal_pending()` roept hem aan, na de beslissing van `zet_zelf_bevestigd()` die elke door de client meegestuurde waarde overschrijft. Boekt precies wat `award_points_on_approval()` boekt, zonder goedkeurder. Bewaakt door `tests/rls/zelf-bevestigen.test.ts` (5, 13).',
  ],
  [
    'zet_groepsklassement',
    'Beheerderspoort: `is_group_admin(p_group_id)`, ná de teamgroep- en de automatisch-toets en vóór de bevestiging (0336, QS8-666). Elke weigering laat de schakelaar en het spoor ongewijzigd en elke wissel precies één `group_events`-rij en één bericht. Bewaakt door `tests/rls/klassement-zet.test.ts`.',
  ],
  [
    'sluit_verstreken_weken_af',
    '`authenticated` mag hem niet aanroepen — gemeten: `anon=false auth=false service=true` (0335, QS8-687). ' +
      'De grant ís hier de grendel, en `tests/rls/rollover-week-transactie.test.ts` toetst hem. ' +
      '`p_owner_id` is vrij te kiezen, dus de functie deelt minpunten uit voor een willekeurige eigenaar; ' +
      'enige aanroeper is de rollover-functie, die als `service_role` draait. De cyclusgrens komt van buiten ' +
      '(`shared/time`).',
  ],
  [
    'maak_straffen_verschuldigd',
    '`authenticated` mag hem niet aanroepen — gemeten: `anon=false auth=false service=true`. De ' +
      'grant ís hier de grendel, en die bewaakt `tests/rls/functiegrants.test.ts` (0115). Enige ' +
      'aanroeper is de rollover-functie, die als `service_role` draait. ' +
      '⚠️ Sinds 0294 (QS8-548) zijn er twéé handtekeningen: `(uuid)` doet het werk en is de ' +
      'definer, `(uuid, date)` is een afgeschreven `security invoker` wrapper voor de gedeployde ' +
      'rollover — die roept juist die tweede aan tot hij opnieuw uitgerold is (QS8-559). Beide ' +
      'dragen dezelfde grant, en `tests/rls/de-afgeschreven-wrapper.test.ts` legt dat vast. ' +
      '⚠️ Dit register sleutelt op naam en niet op handtekening, dus een tweede vorm valt hier ' +
      'niet vanzelf om; die zin staat er zodat de volgende lezer dat weet.',
  ],
  [
    'wikkel_commitments_af',
    'Idem: `anon=false auth=false service=true`, dus de grant is de grendel. Wordt verder alleen ' +
      'aangeroepen vanuit `rond_doel_af()`, `zet_streefdatum()`, `zet_week_startdag()` en ' +
      '`herbereken_risico()` — allemaal definer-RPC\'s die hun eigen eigenaarspoort hebben en die ' +
      'in dit register staan.',
  ],
  [
    'noteer_commitment',
    'Triggerfunctie op `commitments` (`commitments_audit`). Geen eigen poort: zijn autorisatie is ' +
      'de policy op de schrijfactie die hem aftrapt. `commitments_insert` en `commitments_update` ' +
      'eisen allebei `g.owner_id = auth.uid()`, en de UPDATE-policy laat alleen `set → set` of ' +
      '`set → cancelled` toe. ⚠️ Schrijft alleen in `commitment_events`, dat append-only is ' +
      '(domeinregel 6).',
  ],
  [
    'meld_commitment',
    'Triggerfunctie op `commitments` (`commitments_systeembericht`). Zelfde grendel als ' +
      '`noteer_commitment`: de policy op de schrijfactie. ⚠️ Plaatst een systeembericht, en dat is ' +
      'een groepszichtbaar oppervlak — de soorten die hij mag gebruiken staan in de CHECK ' +
      '`chat_messages_system_event_bekend`, die ook voor `service_role` geldt, en het bericht noemt ' +
      '“een lid” en nooit een titel of een niveau (beslisdocument 002 §3).',
  ],

  // --- Groeps-RPC's: gemeten in de sweep van QS8-286 -------------------------
  //
  // ⚠️ Alle getallen hieronder zijn zelf nagemeten op 06-09-2026: eerste
  //    autorisatiepoort geneutraliseerd (`if false then`), volledige RLS-suite,
  //    daarna byte-identiek teruggezet en dat gecontroleerd.
  [
    'nodig_uit_voor_groep',
    'Lidmaatschapspoort: een actief lid van een beschermde groep zonder organisatie (0442, QS8-1065). Schrijft in `groups` alleen `ooit_vindbaar` en `klassement_aan` uit, na alle voorwaarden en een bevestiging. Bewaakt door `tests/rls/uitnodiging-vanaf-profiel.test.ts`; gemeten: lidmaatschapstoets gebroken → 2 rood.',
  ],
  ['archiveer_groep', 'Beheerderspoort (`not_admin`) plus een expliciete bevestiging. Gemeten: poort weg → 2 rood.'],
  ['beslis_lidmaatschapsverzoek', 'Beheerderspoort. Gemeten: poort weg → 2 rood.'],
  [
    'heropen_groep',
    'Beheerderspoort. Gemeten: poort weg → 3 rood. ⚠️ De dossierrij van QS8-286 zette hem ' +
      'bij de drie waarvan "de poort niet automatisch herkend" werd; dat was een beperking ' +
      'van dát sweep-script en niet van de functie. Hij heeft een gewone `not_admin`-poort ' +
      'en die is gedekt.',
  ],
  ['rotate_invite_code', 'Beheerderspoort. Gemeten: poort weg → 7 rood. De uitnodigingscode is de enige route naar binnen, dus dit is de zwaarste van de reeks.'],
  ['set_invite_revoked', 'Beheerderspoort. Gemeten: poort weg → 7 rood.'],
  ['verlaat_groep', 'Lidmaatschapspoort (`not_member`) plus een bevestiging. Gemeten: poort weg → 2 rood.'],
  ['verwijder_lid', 'Beheerderspoort. Gemeten: poort weg → 5 rood.'],
  ['zet_groepsontdekbaarheid', 'Beheerderspoort. Gemeten: poort weg → 3 rood.'],
  [
    'zet_huddledag',
    'Beheerderspoort (QS8-360, migratie 0208). Gemeten: poort weg → 7 rood. ' +
      'Schrijft `groups.huddle_day` en verhuist de `chain_links` en ' +
      '`week_reviews` van de lopende periode mee — dat laatste is de reden dat ' +
      'hij bestaat: een kale PATCH liet een openstaande weekafsluiting ' +
      'onbereikbaar achter. Naast de beheerderspoort toetst hij beide ' +
      'periodestarts op hun eigen huddledag en op vandaag; die komen van de ' +
      'client, want de groepsklok hoort in `shared/time`.',
  ],
  ['zet_groepszichtbaarheid', 'Beheerderspoort (besluit A41). Gemeten: poort weg → 5 rood.'],
  [
    'keur_teamdoel_goed',
    'Teamlidpoort (QS8-662, besluit 30): alleen een actief lid van de teamgroep, en nooit wie de afronding vroeg. ' +
      'Schrijft de teambonus in het puntenboek van wie een aandeel heeft. Gemeten: poort weg → 3 rood ' +
      '(`tests/rls/teambonus.test.ts`, de organisatiebeheerder keurt dan goed).',
  ],
  [
    'neem_aandeel',
    'Teamlidpoort (QS8-654, besluit 20): alleen een actief lid van de teamgroep neemt een aandeel, ' +
      'en het doel en de koppeling zijn van de aanroeper zelf. Gemeten: beide lidmaatschapstoetsen weg → ' +
      '1 rood (`tests/rls/teamdoelen.test.ts`, "kan maar één keer per persoon, en niet door wie geen ' +
      'teamlid is").',
  ],
  [
    'archiveer_organisatie',
    'Organisatiebeheerderspoort (QS8-880, besluit 13): alleen een actieve beheerder van een actieve ' +
      'organisatie, en pas na een expliciete bevestiging. Schrijft in `groups`, `team_goals`, ' +
      '`goal_group_links`, `chat_messages`, `group_events`, `organizations` en `organization_role_events`, ' +
      'alleen voor de teams van díe organisatie. Gemeten: de bevestiging vóór de autorisatie gezet → 1 rood, ' +
      'de bevestigingstoets weg → 2 rood (`tests/rls/organisatie-archiveren.test.ts`).',
  ],
  [
    'maak_teamgroep',
    'Organisatiebeheerderspoort (QS8-653, besluit 13): alleen een beheerder van de organisatie ' +
      'maakt er een team in, en de groepsrij krijgt die organisatie mee. Gemeten: poort weg → 1 rood ' +
      '(`tests/rls/teamgroepen.test.ts`, "laat alleen een organisatiebeheerder een team maken").',
  ],
  [
    'ruim_teamlidmaatschappen_op',
    'Triggerfunctie (QS8-653) op `organization_members`, `after update of status`. Geen eigen ' +
      'poort: de schrijfactie die hem aftrapt is alleen bereikbaar via `verlaat_organisatie()` ' +
      '(lidmaatschapspoort) en `zet_organisatielid_uit()` (beheerderspoort); `organization_members` ' +
      'heeft geen UPDATE-policy en geen schrijfgrant (0316). Schrijft alleen rijen van de persoon ' +
      'die inactief werd. Gemeten: trigger weg → 2 rood.',
  ],
  [
    'herorden_weekplan',
    'Eigenaarspoort. ⚠️ **Was ongedekt tot QS8-286: nul rood van 995.** Elke bestaande test ' +
      'riep hem aan als de eigenaar op zijn eigen doel, dus de poort weghalen veranderde ' +
      'niets. Gemeten: mét het nieuwe blok in `definerpoorten.test.ts` → 2 rood, met een ' +
      'effectassertie op de volgorde en niet op de foutreden.',
  ],
  [
    'vraag_deadline_verschuiving',
    'Eigenaarspoort. ⚠️⚠️ **De zwaarste van QS8-286, want een ander argument leunde erop.** ' +
      'QS8-282 verklaarde `beslis_deadline_verzoek` veilig met: die functie heeft geen ' +
      'eigenaarstoets, maar een verzoek kán alleen door de eigenaar aangemaakt zijn — díe ' +
      'toets staat hier. Die redenering klopt en de schakel was door niets bewaakt: nul rood ' +
      'van 995. Valt de poort weg, dan maakt een groepsgenoot een verzoek voor jouw doel en ' +
      'keurt een derde lid het goed. Gemeten met het nieuwe blok → 5 rood.',
  ],
  [
    'trek_deadline_verzoek_in',
    'Aanvragerspoort (`not_yours`). ⚠️ **Was ongedekt tot QS8-286: nul rood van 995.** ' +
      'Gemeten met het nieuwe blok → 3 rood, met een effectassertie op de status.',
  ],
  [
    'create_group',
    'Géén losse poort, en dat is hier geen tekort: alles wat de functie schrijft is op de ' +
      'aanroeper gescopeerd (`created_by = auth.uid()`, en de beheerdersrij gaat naar ' +
      '`auth.uid()`). Er is geen slachtoffer om voor te schrijven. ⚠️ **De vorm die hier wél ' +
      'iets zegt is niet "haal de poort weg" maar "schrijf voor iemand anders"** — dezelfde ' +
      'les als bij `zet_week_startdag` (QS8-282), waar "zo niet te meten" stilletjes "niet ' +
      'gemeten" werd. Gemeten door de beheerdersrij naar een ánder profiel te laten wijzen: ' +
      '**66 rood**. De scoping is dus wél gedekt, alleen niet door de vorm die bij de andere ' +
      'RPCs werkt.',
  ],
  [
    'join_group_with_code',
    'Idem: de code is de sleutel en de lidmaatschapsrij gaat naar `auth.uid()`. Zelfde ' +
      'mutatievorm en zelfde meting als `create_group`: **109 rood**.',
  ],

  // --- RPC's die `authenticated` níét mag aanroepen --------------------------
  ['herstel_weekdoelstatus', 'Geen EXECUTE voor `authenticated`; de grant is de grendel. Bewaakt door `tests/rls/functiegrants.test.ts`.'],
  ['keur_vastgelopen_goedkeuringen_goed', 'Idem: rollover-functie zonder EXECUTE voor `authenticated`.'],
  ['weekplanstap_naar_weekdoel', 'Idem. ⚠️ De naam suggereert een gebruikershandeling; het recht zegt van niet. Verandert dat, dan hoort hij naar het blok hierboven en heeft hij een test nodig.'],

  ['slaap_stille_groepen', 'Geen EXECUTE voor `authenticated`; de grant is de grendel. Rollover-functie. Bewaakt door `tests/rls/functiegrants.test.ts`.'],
  [
    'verdien_badges',
    'Idem. ⚠️ Er staat een tweede grendel naast, en die is er niet voor niets: ' +
      '`tests/rls/badges.test.ts` toetst dat een ingelogde gebruiker hem voor niemand kan ' +
      'aanroepen — ook niet voor zichzelf. Zou het recht ooit terugkomen, dan is dat daar ' +
      'rood en niet stil.',
  ],

  // --- Triggerfuncties: geen eigen poort ------------------------------------
  ['award_points_on_approval', 'Triggerfunctie. Autorisatie is de policy op de goedkeuring die hem aftrapt.'],
  ['mark_weekly_goal_pending', 'Triggerfunctie. Autorisatie is `completions_insert`.'],
  [
    'verborgen_doel_trekt_verzoek_in',
    'Triggerfunctie (0436, QS8-1052). Autorisatie is de policy op de schrijfactie die hem aftrapt: ' +
      '`doel_gevoeligheid` en `doel_deelbevestiging` schrijft alleen de eigenaar van het doel. ' +
      'Zet uitsluitend een openstaand verzoek van dát doel op `withdrawn`, en alleen voor een groep ' +
      'die het doel niet meer ziet. Getoetst door tests/rls/gezondheidsdoel-onbevestigd-dicht.test.ts.',
  ],
  [
    'ontkoppelen_trekt_verzoek_in',
    'Triggerfunctie. Autorisatie is `goal_group_links_delete` — alleen de eigenaar van het ' +
      'doel of een beheerder van de groep mag die rij weghalen, en dat is precies wie het ' +
      'verzoek mag laten vervallen. ⚠️ Schrijft in `deadline_requests`, en dat is een ' +
      'kerntabel: zet uitsluitend een openstaand verzoek op `withdrawn` en raakt een beslist ' +
      'verzoek niet aan (`status = \'open\'` in de `where`), zodat geschiedenis blijft staan. ' +
      'Bestaat omdat ontkoppelen anders wél de strafwaarschuwing van QS8-370 sloot en níet de ' +
      'goedkeurknop; gemeten in de security-ronde van 09-09-2026, en bewaakt door ' +
      '`tests/rls/uitstelbeslisser-ziet-de-straf.test.ts` — de trigger weghalen maakt "en ' +
      'ontkoppelen sluit ook de knop" rood.',
  ],
  ['koppeling_zet_beoordeelbaar_om', 'Triggerfunctie op `goal_group_links`; autorisatie is de policy op die tabel.'],
  [
    'lid_zet_beoordeelbaar_om',
    'Triggerfunctie op `group_members` (QS8-787). Schrijft in weekdoelen van een ánder lid, ' +
      'maar alleen de grendel `beoordeelbaar`, alleen omhoog en alleen voor `todo`/`cancelled`. ' +
      'Autorisatie is de schrijver van `group_members`: `authenticated` heeft daar geen INSERT-grant, ' +
      'en terugkomen uit `inactive` weigert `guard_group_member_update()` buiten ' +
      '`beslis_lidmaatschapsverzoek()` om.',
  ],
  [
    'noteer_ontkoppeling',
    'Triggerfunctie. ⚠️ Schrijft `goals.losgekoppeld_op` voor een `old.goal_id` die ' +
      'hij ongecontroleerd overneemt, en leunt volledig op de DELETE-policy van ' +
      '`goal_group_links`. Het scherpste voorbeeld van "geen eigen poort is iets ' +
      'anders dan in orde".',
  ],
  ['noteer_beoordelaar_weg_groep', 'Triggerfunctie op `groups`; autorisatie is de policy en de pin op die tabel.'],
  ['noteer_beoordelaar_weg_lid', 'Triggerfunctie op `group_members`; idem.'],
  [
    'noteer_uitzetting_in_de_keten',
    'Triggerfunctie op `group_members` en `groups` (QS8-1027, besluit "ja, meetellen"). Schrijft alleen ' +
      '`goals.beoordelaar_weggehaald_op`, ook van een doel van een ánder dan `auth.uid()`: dat is het besluit. ' +
      'De poort is `uitzetting_in_de_keten()`: alleen voor een open week die de stempel nog niet dekt, die nergens meer ' +
      'te halen is, en die het mét de leden die de eigenaar in díe week zelf eruit zette wel was. Aangetrapt door de ' +
      'policies en RPC\'s op die twee tabellen.',
  ],
  [
    'bevries_goedkeuringsdrempel',
    'Triggerfunctie op `completions` (0111; stempel sinds QS8-1027). Schrijft alleen ' +
      '`goals.beoordelaar_weggehaald_op` van het doel van `new.weekly_goal_id`, en alleen als ' +
      '`auth.uid()` de eigenaar van dat doel is. Autorisatie is de INSERT-policy van `completions` ' +
      '(alleen de eigenaar dient in) en `dien_opnieuw_in()`.',
  ],
  [
    'wek_groep',
    'Triggerfunctie op `chat_messages`, `week_reviews` en `chain_links`. Zet een slapende ' +
      'groep terug op `active`; de waarden zijn hardgecodeerd en de rij komt uit ' +
      '`new.group_id`, die door `is_group_member()` in de INSERT-policy van elke brontabel ' +
      'begrensd is. Staat met dezelfde reden in `scripts/pinuitzonderingen-controle.mjs`.',
  ],
  ['wek_groep_via_review', 'Idem, op `week_review_replies`.'],
  [
    'archiveer_lege_groep',
    'Triggerfunctie op `group_members` (after delete or update of status, 0446, QS8-1077). Zet `groups.status` op ' +
      '`archived` als er geen lid meer is met een status anders dan `inactive`, en schrijft een `group_events`-rij met ' +
      '`actor_id null`. De autorisatie zit in de schrijfacties die hem aftrappen: `group_members_delete` is `false` voor ' +
      'een client, en een status naar `inactive` loopt via `verlaat_groep()`, `verwijder_lid()` of ' +
      '`guard_group_member_update()`, die de laatste beheerder niet laten gaan zolang er leden zijn. Een teamgroep ' +
      'slaat hij over. Staat met dezelfde reden in `scripts/pinuitzonderingen-controle.mjs`; getoetst in ' +
      '`tests/rls/lege-groep-archief.test.ts`.',
  ],
  [
    'vorm_een_buddygroep',
    'Schrijft `groups`, `group_members` en `goal_group_links` voor een automatisch ' +
      'gevormde buddygroep (0300, QS8-233). ⚠️ **Geen eigen poort, en dat kan hier omdat ' +
      'er geen aanroeper is die hem kan bereiken:** `authenticated` heeft geen ' +
      '`grant execute` — 0302 herhaalt de `revoke ... from public, anon, authenticated` — ' +
      'en de enige route is `vorm_buddygroepen()`, die als `service_role` uit de ' +
      'Edge Function `koppelen` draait. ⚠️⚠️ **En sinds 0302 verdedigt hij zijn eigen ' +
      'eisen wél**: in 0300 zaten dezelfde persoon tweemaal, een gemengde categorie en ' +
      'een gemengde week-startdag uitsluitend in de bakquery van de aanroeper, dus ' +
      'elke andere lijst vormde een groep die domeinregel 1 brak. Drie `continue when`-' +
      'takken, elk afzonderlijk geijkt (📏 05-10-2026). De poort die hier ontbreekt is ' +
      'dus de grant en niet de controle op de invoer.',
  ],
]);

/**
 * Scheidingstekens die in geen enkele functiedefinitie voorkomen.
 *
 * ⚠️⚠️ **Allebei als JavaScript-stuurteken de SQL in, en niet als tekst.** De
 *    eerste versie schreef de rijscheiding als `'\\x03'` ín de SQL-string, en
 *    Postgres leest dat als vier gewone tekens — geen stuurteken. De uitvoer werd
 *    dus nooit gesplitst: alles kwam als één blok binnen, de naam van de
 *    alfabetisch eerste functie kreeg de bron van álle andere, en het script
 *    meldde precies één "onbekende" functie die niets fout deed.
 *
 *    Het verraderlijke is dat die uitkomst er plausibel uitzag. Hij vond er één,
 *    met een naam die er relevant uitzag, en pas het nameten van díe functie liet
 *    zien dat ze niet eens in een kerntabel schrijft.
 */
const SCHEIDING = '\x02';
const RIJ = '\x03';

const VRAAG = `
  select p.proname
      || '${SCHEIDING}' || (case when p.prorettype = 'trigger'::regtype then 'ja' else 'nee' end)
      || '${SCHEIDING}' || (case when has_function_privilege('authenticated', p.oid, 'EXECUTE') then 'ja' else 'nee' end)
      || '${SCHEIDING}' || p.prosrc
      || '${RIJ}'
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
  order by p.proname
`;

/**
 * Haalt SQL-commentaar weg vóór er iets besloten wordt.
 *
 * ⚠️ Zonder dit slaat de toets aan op een zin die uitlegt wat een functie juist
 *    níét doet. Dat is op 27-08-2026 bij `pin:controle` gebeurd, en de reparatie
 *    was toen de zín herschrijven in plaats van de code.
 *
 * @param {string} definitie
 * @returns {string}
 */
export function zonderCommentaar(definitie) {
  return definitie.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

/**
 * Schrijft deze functie in een kerntabel?
 *
 * ⚠️ `\\M` in de SQL-regex bestaat in JavaScript niet; hier staat `\\b` met een
 *    expliciete uitsluiting van een liggend streepje, anders matcht `goals` ook
 *    in `goal_group_links` en `weekly_goals` in `weekly_goals_archief`.
 *
 * @param {string} definitie
 * @returns {boolean}
 */
export function schrijftNaarKerntabel(definitie) {
  const schoon = zonderCommentaar(definitie);
  const tabellen = KERNTABELLEN.join('|');
  const patroon = new RegExp(
    `(insert\\s+into|update|delete\\s+from)\\s+(only\\s+)?(public\\.)?"?(${tabellen})"?(?![\\w-])`,
    'i',
  );
  return patroon.test(schoon);
}

/**
 * Leest deze functie uit een kerntabel?
 *
 * ⚠️ **`from` en `join`, en niet "komt de tabelnaam erin voor"** — QS8-181. Dat
 *    tweede vindt ook de naam in een `insert into`, in een kolomnaam en in een
 *    `raise`-tekst, en dan meldt het register functies waar niets aan de hand is.
 *    Een controle die alles meldt, leer je te negeren.
 *
 * ⚠️ Zelfde `(?![\w-])` als hierboven, en om dezelfde reden: zonder die
 *    uitsluiting matcht `from goal_group_links` op `goals` en
 *    `join weekly_goals_archief` op `weekly_goals`.
 *
 * @param {string} definitie
 * @returns {boolean}
 */
export function leestKerntabel(definitie) {
  const schoon = zonderCommentaar(definitie);
  const tabellen = KERNTABELLEN.join('|');
  const patroon = new RegExp(
    `(from|join)\\s+(only\\s+)?(public\\.)?"?(${tabellen})"?(?![\\w-])`,
    'i',
  );
  return patroon.test(schoon);
}

/**
 * Welk register deze functie aangaat, of `null` als geen van beide.
 *
 * ⚠️ **Schrijven wint van lezen, en dat is geen willekeur.** Bijna elke schrijver
 *    leest óók — een `update … where owner_id = …` staat in beide patronen. Het
 *    schrijfregister is het strengere van de twee (het vraagt een gemeten
 *    poort), dus daar hoort hij thuis; hem in allebei zetten zou dezelfde functie
 *    twee redenen laten dragen die uit elkaar kunnen lopen.
 *
 * ⚠️ **De leeskant scopet op een aanroepbare niet-triggerfunctie**, en de reden
 *    staat bij `LEESREGISTER`: een trigger heeft geen aanroeper om te toetsen, en
 *    een functie zonder grant wordt door `functiegrants.test.ts` bewaakt.
 *
 * @param {{trigger: boolean, aanroepbaar: boolean, definitie: string}} functie
 * @returns {'schrijft' | 'leest' | null}
 */
export function soortVan({ trigger, aanroepbaar, definitie }) {
  if (schrijftNaarKerntabel(definitie)) return 'schrijft';
  if (!trigger && aanroepbaar && leestKerntabel(definitie)) return 'leest';
  return null;
}

/**
 * Uit de ruwe psql-uitvoer: de definer-functies die een kerntabel aangaan.
 *
 * @param {string} uitvoer
 * @returns {{naam: string, trigger: boolean, aanroepbaar: boolean, soort: string}[]}
 */
export function ontleed(uitvoer) {
  return uitvoer
    .split(RIJ)
    .map((blok) => blok.trim())
    .filter((blok) => blok.length > 0)
    .map((blok) => {
      const [naam, trigger, aanroepbaar, ...rest] = blok.split(SCHEIDING);
      // ⚠️ `'ja'`/`'nee'` en niet een boolean. `||` in Postgres maakt van een
      //    boolean de tekst `true`/`false`, niet `t`/`f` — de eerste versie
      //    vergeleek met `'t'` en meldde daardoor "0 RPC's, 0 triggerfuncties"
      //    boven een lijst van 22. Het getal klopte, de uitsplitsing loog.
      return {
        naam,
        trigger: trigger === 'ja',
        aanroepbaar: aanroepbaar === 'ja',
        definitie: rest.join(SCHEIDING),
      };
    })
    .map((f) => ({ ...f, soort: soortVan(f) }))
    .filter((f) => f.soort !== null)
    .map(({ naam, trigger, aanroepbaar, soort }) => ({ naam, trigger, aanroepbaar, soort }));
}

/**
 * Legt de gevonden functies naast één register — tweezijdig.
 *
 * ⚠️ `soort` is optioneel en filtert vooraf. Zonder filter kijkt hij naar alles
 *    wat je hem geeft; dat is wat de tests doen, en wat het schrijfregister deed
 *    toen het het enige register was.
 *
 * @param {{naam: string, soort?: string}[]} gevonden
 * @param {Map<string, string>} register
 * @param {string} [soort]
 */
export function beoordeel(gevonden, register = REGISTER, soort = undefined) {
  const eigen = soort === undefined ? gevonden : gevonden.filter((f) => f.soort === soort);
  const gezien = new Set(eigen.map((f) => f.naam));
  return {
    onbekend: eigen.filter((f) => !register.has(f.naam)).map((f) => f.naam),
    verdwenen: [...register.keys()].filter((naam) => !gezien.has(naam)),
  };
}

/**
 * Het leesregister: elke definer-**RPC** die `authenticated` mag aanroepen en
 * die uit een kerntabel léést, met waar zijn autorisatie zit — QS8-181.
 *
 * ⚠️⚠️ **Waarom dit naast het schrijfregister staat en niet erin.** Het register
 *    hierboven telt wie er schrijft; de dossierrij van 15-08-2026 gaat over iets
 *    breders. `SECURITY DEFINER` omzeilt RLS in beide richtingen: een functie die
 *    alleen `select`t komt net zo hard langs elke policy heen, en dan is de vraag
 *    niet "mag hij dit veranderen" maar **"zijn deze rijen van de aanroeper om te
 *    zien"**. Dat is precies de vraag waar domeinregel 7 aan hangt, en die stond
 *    voor deze klasse in geen enkel rapport. 📏 Op 10-09-2026 waren het er
 *    dertig, naast de drieënveertig schrijvers.
 *
 * ⚠️ **De grens van dit register is zelf een keuze, en die staat hier met
 *    zoveel woorden** — dezelfde les als bij `KERNTABELLEN`. Buiten beeld blijven
 *    twee klassen, elk omdat hun grendel érgens anders bewaakt wordt:
 *
 *    | Buiten beeld | Waar zijn grendel dan wél staat |
 *    | -- | -- |
 *    | een **triggerfunctie** die leest | de policy op de schrijfactie die hem aftrapt — hij heeft per constructie geen aanroeper |
 *    | een functie die `authenticated` **niet** mag aanroepen | de `grant`, en die legt `tests/rls/functiegrants.test.ts` naast de migratieregels |
 *
 *    Verschuift een van die twee — een interne functie die alsnog een grant
 *    krijgt — dan komt hij hier vanzelf bij en wordt deze controle rood tot
 *    iemand opschrijft waarom hij open mag.
 */
const LEESREGISTER = new Map([
  [
    'uitnodigbare_groepen_voor',
    'Alleen de eigen actieve lidmaatschappen van de aanroeper (0442, QS8-1065): groepsnaam en of uitnodigen de groep vastlegt. ' +
      'Over de ander alleen of hij al een lidrij heeft in een groep waar de aanroeper zelf in zit; niets als hij niet vindbaar ' +
      'is. Geen week, reeks of punt.',
  ],
  [
    'mijn_groepsuitnodigingen',
    'Alleen uitnodigingen aan de aanroeper zelf (0442, QS8-1065): groepsnaam, voornaam van de uitnodiger en moment. Verder ' +
      'niets over de groep. Bewaakt door `tests/rls/uitnodiging-vanaf-profiel.test.ts`; het ontvangerfilter is met de hand gebroken.',
  ],
  [
    'beantwoord_groepsuitnodiging',
    'Leest alleen de uitnodiging aan de aanroeper zelf (0442, QS8-1065) en geeft niets van de groep terug dan de uitkomst van ' +
      '`join_group_with_code()`. Gemeten: ontvangerfilter weg → rood.',
  ],
  [
    'bevestigingen_van_mijn_weken',
    'Poort: `a.subject_id = auth.uid()` (QS8-1065, 0439) — alleen goedkeuringen over je eigen voltooiingen, alleen bij een ' +
      'week die `approved` is, zonder ingetrokken rijen en zonder wie jij blokkeerde. Geeft naam, avatar, zin en moment; ' +
      'nooit iets over de week van een ander. Getoetst in `tests/rls/sociale-lus.test.ts`.',
  ],
  [
    'groepskaart_signalen',
    'Poort: `lid_van_levende_groep(g.id)` (QS8-1065, 0441) — actief lid, niet gearchiveerd. Geeft de leden die de groep al ' +
      'toont, het laatste chatbericht van een ander en het laatste applaus aan jezelf; geen aantal, geen persoon bij een ' +
      'tijdstip, niets over weken of reeksen. Getoetst in `tests/rls/sociale-lus.test.ts`.',
  ],
  [
    'groep_dagzetten',
    'Poort: `groep_deelleden(p_group_id)` (QS8-956, 0372) — de kijker is actief lid van een levende groep, de schrijver zei ' +
      'ja, geen team, niet automatisch, nooit vindbaar, geen blokkade. Daarbovenop: alleen de gekozen groep, zeven dagen, en ' +
      'alleen van na de aansluiting van de kijker. Geeft naam, dag en tekst; wie niets schreef komt er niet in voor, dus ' +
      'geen gemiste dag of week af te leiden. Getoetst in `tests/rls/dagzet-in-een-groep.test.ts`.',
  ],
  [
    'houd_straf',
    'Poort: `s.user_id = auth.uid()` én `g.owner_id = auth.uid()`; anders `not_found`, met en zonder vraag gelijk (QS8-982, ' +
      '0369). Geeft alleen een reden terug, geen rij, dus geen gemiste week af te leiden. Getoetst in ' +
      '`tests/rls/straf-na-later-ja.test.ts`.',
  ],
  [
    'bevestig_delen',
    'Poort: `g.owner_id = auth.uid()` én actief lid van een levende groep; anders `not_found`, ook voor een verzonnen ' +
      'id (QS8-977, 0368). Geeft alleen een reden terug, geen rij, dus geen gemiste week af te leiden. Getoetst in ' +
      '`tests/rls/doel-deelbevestiging.test.ts`.',
  ],
  [
    'groep_xp',
    'Poort: `lid_van_levende_groep()` en per lid het ja uit `groep_deelleden()` (QS8-957, 0376), met een eigen toets op ' +
      'team, automatisch en vindbaar. Geeft `user_id`, het XP-totaal en het niveau; geen bron, bedrag of datum, geen XP uit teamdoelen, en geen rij onder ' +
      'de eerste drempel, zodat een ja zonder XP niet te onderscheiden is van geen ja. ⚠️ Wie steeds opnieuw kijkt, ziet aan de ' +
      'stap dat er een week bij kwam: benoemde verruiming (Quinten, 21-12 en 23-12-2026). `tests/rls/groep-xp.test.ts`.',
  ],
  [
    'groep_pauzes',
    'Poort: `lid_van_levende_groep()` en per lid het ja uit `groep_deelleden()` (QS8-958, 0375), met een eigen toets op ' +
      'team, automatisch en vindbaar. Geeft `user_id` en `soort` (`adempauze` of `weekpas`), geen datum en geen doel. ' +
      '⚠️ Een weekpas zegt dat een week gemist is: benoemde verruiming van domeinregel 7 (Quinten, 22-12-2026), alleen over ' +
      'wie ja zei en alleen van ná dat ja. Over een pauze achteraf zwijgt ze. `tests/rls/groep-pauzes.test.ts`.',
  ],
  [
    'groep_deze_week',
    'Poort: `lid_van_levende_groep()` en per lid het ja uit `groep_deelleden()` (QS8-927, 0374), met een eigen toets op ' +
      'team, automatisch en vindbaar. Geeft `user_id` en `bezig`, alleen voor de lopende groepsweek. ⚠️ Op de laatste dag ' +
      'van die week is een lege week eruit af te lezen: dat is de verruiming van QS8-923, en alleen over wie ja zei. Een ' +
      'eerdere week is niet op te vragen. `tests/rls/groep-deze-week.test.ts`, elk slot apart gebroken.',
  ],
  [
    'mijn_porren',
    'Poort: `p.ontvanger_id = auth.uid()` (QS8-928, 0378), met actief lidmaatschap van gever en ontvanger, het eigen ja en ' +
      'zonder blokkades. Geeft alleen wie jou porde; er is geen parameter. Niemands week is eruit af te leiden. ' +
      '`tests/rls/porren.test.ts`: de gever en een groepsgenoot krijgen nul rijen.',
  ],
  [
    'mijn_porantwoorden',
    'Poort: `p.gever_id = auth.uid()` (QS8-1066, 0445), met dezelfde filters als `mijn_porren`: actief lidmaatschap van ' +
      'gever en ontvanger, het ja van de ontvanger, zijn por-schakelaar en geen blokkade. Geeft de gever alleen het ' +
      'antwoord (ik_ga_ervoor of bedankt), geen tijdstip; er is geen parameter. Een antwoord zegt iets positiefs en ' +
      'niets over iemands week. `tests/rls/porantwoord.test.ts`: de ontvanger en een groepsgenoot krijgen niets.',
  ],
  [
    'mag_open_week_zien',
    'Poort: `lid_deelt_met_groep()` in dezelfde open groep (QS8-969, 0420). Geeft een boolean over een week-id, alleen ' +
      '`true` bij een week op `todo` van wie voor die groep ja zei. `false` zegt niet wie geen ja gaf. ' +
      '`tests/rls/open-week-alleen-met-ja.test.ts`.',
  ],
  [
    'mijn_voltooiingsmomenten',
    'Poort: `c.user_id = auth.uid()` (QS8-969, 0420). Alleen je eigen indienmomenten; de parameter kiest een periode ' +
      'en nooit een persoon. `tests/rls/statistiek-eigen-voltooiingen.test.ts`.',
  ],
  [
    'mijn_weekdelingen',
    'Poort: `g.owner_id = auth.uid()` op het doel van de week (QS8-962, 0423). Geeft je eigen deelkeuzes per groep; voor de ' +
      'week van een ander nul rijen. Gemeten: poort weg → rood in `tests/rls/week-delen.test.ts`.',
  ],
  [
    'zet_weekdeling',
    'Poort: `g.owner_id = v_ik`, anders `not_found` (QS8-962, 0423). Schrijft alleen de eigen deelkeuze; aanzetten vraagt ' +
      'daarnaast `lid_deelt_met_groep()`, en bij een gevoelig doel een `doel_deelbevestiging` voor die groep (0427). ' +
      'Gemeten: elke poort weg → rood in `tests/rls/week-delen.test.ts`.',
  ],
  [
    'gedeeld_in_groep',
    'Poort: `zichtbare_delingen()`, dus `groep_deelleden()` (0370): actief lid van een levende groep, en een ja van de ' +
      'eigenaar (QS8-962, 0423). Geeft alleen wat de eigenaar zelf aanzette van een goedgekeurde week; wie niets deelt komt ' +
      'er niet in voor. Gemeten: poort weg → rood in `tests/rls/week-delen.test.ts`.',
  ],
  [
    'mijn_groepstoestemmingen',
    'Poort: `m.user_id = auth.uid()` op `group_members` (QS8-925, 0370). Geeft je eigen actieve groepen met je eigen ' +
      'antwoord; de parameter kiest een groep en nooit een persoon. Niemands week is eruit af te leiden. ' +
      '`tests/rls/groepstoestemming.test.ts`: een ander krijgt zijn eigen rij, een buitenstaander nul rijen.',
  ],
  [
    'zet_groepstoestemming',
    'Poort: actief lidmaatschap van `auth.uid()`, anders `not_member` (QS8-925, 0370). Leest en schrijft alleen de ' +
      'eigen rij en het eigen spoor; er is geen parameter voor een ander lid.',
  ],
  [
    'geef_applaus',
    'Poort: `lid_van_levende_groep(p_group_id)` (de aanroeper is actief lid van een levende groep), daarna ' +
      '`is_teamgroep` en een eigenaar die actief lid is van díe groep (QS8-932, 0382). Leest `completions`, ' +
      '`weekly_goals`, `goals` en `goal_group_links` alleen om de eigenaar te vinden van een voltooiing op ' +
      '`approved` die `goedkeuringsdrempel_gehaald()` haalt: precies de voltooiingen waarover ' +
      '`completion_approved` al in de chat staat. Geeft alleen `ok` of een vaste reden terug, nooit een stand ' +
      'of een rij; pending, ingetrokken en onbekend zijn allemaal `not_found`, dus geen gemiste week af te ' +
      'leiden. Gemeten: poort weg → `weigert een niet-lid` rood in `tests/rls/applaus.test.ts`.',
  ],
  [
    'zet_taakzichtbaarheid',
    'Poort: `t.user_id = auth.uid()` op de taak en `is_group_member(p_group_id)` op de groep (0248). Leest daarna ' +
      '`groups.organization_id` (0384, QS8-1013) en geeft alleen `teamgroep` terug aan wie al lid is; een ' +
      'buitenstaander krijgt eerst `geen_groepsgenoot`. Geen persoon en geen week. Gemeten: de toets vóór de ' +
      'lidmaatschapstoets → rood in `tests/rls/groepstaken.test.ts`.',
  ],
  [
    'groepsuitdaging',
    'Poort: `lid_van_levende_groep(p_group_id)`, en een teamgroep en een automatische groep geven hetzelfde lege ' +
      'antwoord als een niet-lid (0397, QS8-935). Geeft geen persoon terug: datums, de tekst van de ' +
      'beheerder en ná veertien dagen één groepstotaal van goedgekeurde weekdoelen, zonder naam, zonder noemer en ' +
      'zonder tussenstand; nul komt terug zonder getal, en wie dat ' +
      'weet leest het als nul voor iedereen (restrisico in rij 88 van 002). Bewaakt door `tests/rls/groepsuitdaging.test.ts`.',
  ],
  [
    'start_groepsuitdaging',
    'Beheerderspoort: `is_group_admin(p_group_id)`. Leest `groups` alleen voor de soort groep, de status en de ' +
      'huddledag; een buitenstaander krijgt altijd `not_admin` (0397, QS8-935). Bewaakt door `tests/rls/groepsuitdaging.test.ts`.',
  ],
  [
    'stop_groepsuitdaging',
    'Beheerderspoort: `is_group_admin(p_group_id)`. Leest `groups` alleen voor de status; een buitenstaander krijgt ' +
      'altijd `not_admin` (0397, QS8-935). Bewaakt door `tests/rls/groepsuitdaging.test.ts`.',
  ],
  [
    'vraag_teamdoel_afronding',
    'Teamlidpoort: `is_group_member()` vóór en ná de lock (QS8-886, 0411). Leest `groups` alleen om de groep van ' +
      'het teamdoel `for key share` te vergrendelen (securityreview QS8-892, M1); er gaat niets uit `groups` terug ' +
      'naar de aanroeper. Gemeten: poort weg → 2 rood in `tests/rls/teamafronding-lidtoets.test.ts`.',
  ],
  [
    'organisatieteams',
    'Poort: `is_organisatielid(p_organization_id)` (QS8-657, 0324), als one-time filter vóór de scan. ' +
      'Geeft id en naam van de teams van je eigen organisatie, aan elk actief lid hetzelfde (besluit 6); ' +
      'geen persoon, dus geen gemiste week af te leiden. Een niet-lid en een verzonnen id krijgen nul ' +
      'rijen. Gemeten: poort weg → 2 rood in `tests/rls/organisatieteams.test.ts`.',
  ],
  // --- Predicaten: geven een boolean over de aanroeper zélf -----------------
  //
  // ⚠️ Deze negen zijn de predicaten. Ze lezen `group_members` als eigenaar
  //    om de recursie te vermijden die policies op die tabel anders veroorzaken,
  //    en ze scopen allemaal hard op `auth.uid()`: de uitkomst gaat over de
  //    aanroeper en over niemand anders. `tests/rls/hulpfuncties.test.ts` pint
  //    hun onderlinge model vast (QS8-146).
  ['is_group_member', 'Predicaat op `m.user_id = auth.uid()`. Geeft alleen iets over de aanroeper zelf.'],
  ['is_group_admin', 'Predicaat op `m.user_id = auth.uid()` plus `role = admin`.'],
  ['mag_groep_lezen', 'Predicaat op `m.user_id = auth.uid()`. ⚠️ Kijkt bewust niet naar `groups.status`: dit is de leesvariant, en een gearchiveerde groep blijft leesbaar voor wie erin zat.'],
  ['lid_van_open_groep', 'Predicaat op `m.user_id = auth.uid()` plus `zichtbaarheid = open`. Draagt de grendel van A54.'],
  ['lid_van_levende_groep', 'Predicaat op `m.user_id = auth.uid()`, actief lid van een groep die niet gearchiveerd is (A57, 0333). Zelfde lichaam als is_group_member() (0329); een eigen naam zodat een latere versoepeling daarvan het klassement niet meeneemt.'],
  ['shares_group_with_user', 'Predicaat op `mine.user_id = auth.uid()`; béíde kanten moeten actief lid zijn.'],
  [
    'groepsgenoot_zichtbare_weekdoelen',
    'Verzameling van `weekly_goals_select` (QS8-1041, 0434, batch ronde 3). Poort: `m.user_id = auth.uid()` en ' +
      '`shares_group_with_goal(l.goal_id)`, dus de kijker is actief lid van een groep met de eigenaar. Neemt niets aan en geeft ' +
      'alleen id\'s die de policy toch al laat zien, zodat hij geen orakel is op `profiles.tz` (security-review). Getoetst in ' +
      '`tests/rls/gesloten-week-van-een-ander.test.ts`.',
  ],
  ['shares_group_with_goal', 'Predicaat op `m.user_id = auth.uid()`; de kijker én de eigenaar moeten actief lid zijn en de groep niet gearchiveerd.'],
  [
    'straf_groepsband_klopt_voor_mij',
    'Poort: de vrager is zelf actief lid van de groep (`m.user_id = auth.uid()`), anders `false` (QS8-820, 0343). ' +
      'Geeft één boolean: is de eigenaar van het doel lid van die groep. Leest `goals` alleen om de eigenaar op te ' +
      'zoeken; geen rij, geen stand, dus geen gemiste week af te leiden. Een lid leert alleen wat de ledenlijst al ' +
      'zegt (security-review L2). Gemeten: de vragertoets weg → "geen orakel" rood in ' +
      '`tests/rls/begunstigde-groep-band.test.ts`.',
  ],
  ['deelt_groep_met_eigenaar', 'Leunt volledig op `shares_group_with_user()`, en die scopet op `auth.uid()`. Leest `goals` alleen om de eigenaar op te zoeken.'],
  ['deelt_open_groep_met_doel', 'Predicaat op `m.user_id = auth.uid()` in een groep met `zichtbaarheid = open`.'],
  ['weekbelofte_begunstigde_bekend', 'Predicaat op `auth.uid()` in beide takken (QS8-760, 0314): de groep is er een van de aanroeper en niet automatisch, de getuige deelt met de aanroeper een niet-automatische groep. Geen uid-argument, en het antwoord zegt alleen iets over de band van de aanroeper zelf.'],

  // --- Eigen rijen: de scoping is `auth.uid()` in de query zelf --------------
  ['dagafvinkingen_over', 'Ratelimiet-teller. Telt uitsluitend `g.owner_id = auth.uid()` en geeft 0 zonder sessie.'],
  ['weekdoelen_over', 'Ratelimiet-teller. Idem: alleen eigen rijen, 0 zonder sessie.'],
  ['weekplanstappen_over', 'Ratelimiet-teller. Idem.'],
  [
    'zet_weekpas_achteraf_in',
    'Eigenaarspoort: `g.owner_id = auth.uid()` (met `for no key update`) vóór elke lezing (QS8-756, 0346). Leest daarna ' +
      'alleen rijen van dat ene doel: het venster (met `user_id = auth.uid()`), weekbeloftes, weekdoelen en eigen ' +
      'weekpasrijen, en geeft alleen `{ok, reason}` terug. Een groepsgenoot krijgt `not_owner`. ' +
      'Gemeten: poort weg → `tests/rls/weekpas-achteraf.test.ts` (alleen de eigenaar) wordt rood.',
  ],
  [
    'open_weekpasvensters',
    'Scoping in de `where`: `v.user_id = auth.uid()` en de join op `g.owner_id = v.user_id` (QS8-756/827, 0346). ' +
      'Geeft alleen eigen vensters terug (doel, cyclus, eindtijd); een ander krijgt nul rijen. ' +
      'Gemeten: `tests/rls/weekpas-achteraf.test.ts` (de buddy ziet 0).',
  ],
  [
    'open_adempauzeroutes',
    'Scoping in de `where`: `g.owner_id = auth.uid()`, en elke deelquery hangt aan dat doel en aan `user_id = auth.uid()` ' +
      '(QS8-874, 0357). Geeft alleen eigen routes terug (doel, cyclus, of de pas terugkomt); een groepslid krijgt nul ' +
      'rijen, en zonder sessie stopt de functie vooraan. Gemeten: `tests/rls/adempauze-route.test.ts` (privé: de buddy ziet geen).',
  ],
  ['weekpas_standen', 'Scoping in de `where`: `auth.uid() is not null and g.owner_id = auth.uid()`.'],
  ['mijn_bevestigingsstanden', 'Scoping in de `where`: `g.owner_id = auth.uid()`. Geeft per weekdoel alleen `gedaan`/`nodig`, geen namen.'],
  ['mijn_weken_zonder_termijn', 'Scoping in de `where`: `g.owner_id = auth.uid()` (QS8-1053, 0431). Geeft alleen ids van eigen open weekdoelen; de stempel zelf en geen namen.'],
  ['verwijder_mijn_account', 'Alles hangt aan `mij := auth.uid()`; leest `group_members` alleen om de laatste-beheerder-toets te doen.'],
  ['vraag_ai_job', 'Poort op `auth.uid()`, en `p_goal_id` moet van de aanroeper zijn (`not_your_goal`). Leest `goals`/`milestones` alleen daarvoor.'],
  ['start_weekplanstap', 'Eigenaarspoort (`not_owner`) vóór de doorgifte aan `weekplanstap_naar_weekdoel()`.'],

  // --- Groepsoppervlakken: een lidmaatschapspoort in de functie zelf ---------
  //
  // ⚠️ Dit is de klasse waar domeinregel 7 aan hangt. Bij élk van deze negen geldt
  //    de vraag uit CLAUDE.md: kan hieruit iemands gemiste week worden afgeleid,
  //    en kan iemand dat met één API-verzoek uitlezen buiten de UI om?
  ['profiel_doelen_van_lid', 'Poort op `p_user = auth.uid() or shares_group_with_user(p_user)` en per doel `owner_id = auth.uid() or shares_group_with_goal(d.id)` (0436, QS8-1052): wat `goals_select` de invoker van 0308 gaf, expliciet, met het aandeel-slot en de rijbeperking voor een gezondheidsdoel zonder bevestiging. Leeg zolang het lid een lopend gezondheidsdoel heeft dat voor een niet-gearchiveerde groep niet bevestigd is (besluit Quinten 23-12-2026), zoals de weken. Getoetst door tests/rls/gezondheidsdoel-onbevestigd-dicht.test.ts en tests/rls/aandeel-dicht.test.ts.'],
  ['koppeling_leesbaar', 'Poort op `mag_groep_lezen(p_group)` (0436, QS8-1052), plus: de eigenaar, of het doel wacht voor die groep niet op een bevestiging. Geeft alleen een boolean over een koppeling die de aanroeper via `goal_group_links_select` al zou zien; rechtstreeks aangeroepen is een verborgen doel niet te onderscheiden van een ontkoppeld doel. Getoetst door tests/rls/gezondheidsdoel-onbevestigd-dicht.test.ts.'],
  ['profiel_weekdoelen_van_lid', 'Poort op `lid_deelt_met_groep(l.group_id, p_user)` per koppeling (0373, QS8-960): beiden lid van dezelfde groep, het lid zei ja, geen team, archief, automatische of ooit vindbare groep en geen blokkade. Geeft titel, vloer en plafond, niets zolang één gezondheidsdoel van dit lid op een bevestiging wacht in een groep met een ja (sinds 0436 telt een onbeantwoord doel niet mee, besluit Quinten 23-12-2026) (anders wijst de lege plek het gevoelige doel aan), en nooit een week die `weekly_goals_select` voor een groepsgenoot verbergt: anders zegt het verschil tussen de twee dat de week misging. Getoetst door tests/rls/profiel-weekdoelen.test.ts.'],
  ['groep_teller', 'Lidmaatschapspoort: `where is_group_member(p_group_id)` — geen lid, nul rijen. Telt alleen omhoog (domeinregel 7).'],
  ['ketting_stand', 'Lidmaatschapspoort: `where is_group_member(p_group_id)`. Geeft `{schakels, in_aanmerking, voltallig}` en nooit een naam.'],
  ['deel_prestatie', 'Poort op `badges.user_id = auth.uid()` (alleen een prestatie die je zelf hebt) en op `is_group_member(p_group_id)`; schrijft één systeembericht zonder naam, titel of niveau. Getoetst door tests/rls/prestatie-delen.test.ts met echte JWT\'s.'],
  ['groep_klassement', 'Poort op `lid_van_levende_groep(p_group_id)` plus de schakelaar `groups.klassement_aan` en een teamtoets (A57, 0333): nul rijen voor een niet-lid, een uitgezet lid, een gearchiveerde groep, een groep zonder klassement en een teamgroep. Geen delta en geen datum over punten; de enige tijdkolom, `cursor_at`, is de eigen `joined_at` van de aanroeper en al leesbaar via `group_members_select`. Geen gemiste week af te leiden.'],
  ['mijn_klassementen', 'Poort op `lid_van_levende_groep(g.id)` plus `m.user_id = auth.uid()`, de schakelaar `groups.klassement_aan`, een teamtoets en een expliciete toets op automatisch gevormde groepen (A57, 0338): per groep de bovenste vijf plus de eigen plek, gepagineerd op groepen met een cursor op de eigen (joined_at, group_id) (QS8-869, 0358). Nul rijen voor een niet-lid, een uitgezet lid, een gearchiveerde groep, een groep zonder klassement, een teamgroep en een automatisch gevormde groep. Geen delta en geen datum over punten; de enige tijdkolom, `cursor_at`, is de eigen `joined_at` van de aanroeper en al leesbaar via `group_members_select`. Geen gemiste week af te leiden.'],
  // ⚠️ **De enige rij in dit register waar het antwoord op de eerste vraag "ja"
  //    is, en dat is geen bezwaar maar het oppervlak zelf** (0268, QS8-477).
  //    `trigger = 'misser'` zégt dat er iets gemist is. Besluit A41 staat dat toe
  //    in een open groep; de poort is wat het bij die groep houdt.
  ['groep_helden', 'Poort op `lid_van_open_groep(p_group_id)`: in een beschermde groep nul rijen, en ook aan een niet-lid en een uitgezet lid. ⚠️ Hieruit is iemands gemiste week wél af te leiden — `trigger` draagt `misser` en `stilte` — en dat is precies wat besluit 5 van QS8-468 een open groep gunt. Wat er niet uit komt is het tijdstip, het rij-id en `hero_profiles`; die kolommen bestaan niet in de handtekening. Alles ouder dan zeven dagen valt eruit, zodat een misser geen merkteken wordt dat nooit vervalt. DEFINER is hier noodzaak: `hero_appearances_select` staat op `user_id = auth.uid()`, dus een INVOKER-functie gaf een lijst van één persoon.'],
  ['zichtbare_reeksen_van_groep', 'Lidmaatschapspoort in de `where` plus `shares_group_with_goal()` per doel; `best_streak` en `last_cycle_start` zijn gemaskeerd buiten een open groep (0078).'],
  ['verzoekers_eerder_lid', 'Beheerderspoort: `and is_group_admin(p_group_id)` in de `where`.'],
  ['getuigenissen', 'Scoping op `c.beneficiary_user_id = auth.uid()` plus `deelt_groep_met_eigenaar()` (QS8-306). ⚠️ Bestaat als RPC en niet als policy omdat RLS geen kolommen kan beperken — de kolomlijst ís hier de grendel.'],
  ['straffen_bij_uitstelverzoek', 'Poort op `shares_group_with_goal()` én `mag_groep_lezen()`. ⚠️ Geeft één kolom terug — `goal_id`, en niet de tekst, de foto, de getuige of de stand. Zelfde vorm en zelfde reden als `getuigenissen()`; zie domeinregel 11.'],
  ['meld', 'Lidmaatschapspoort (`not_member`) plus een ratelimiet. Leest `chat_messages` en `group_members` alleen om de gemelde persoon te bepalen en geeft geen rijen terug.'],
  [
    'meld_zin_terug',
    'Poort: `a.subject_id = auth.uid()` en daarna `bevestigingen_van_mijn_weken()` zelf (QS8-1073, 0452): alleen een zin die ' +
      'de aanroeper over zijn eigen week nu te zien krijgt. Geeft `{ok, onderwerp}` terug, waarbij onderwerp de schrijver is ' +
      'die de eigenaar al in `completion_approvals` leest (0100); geen rijen. Getoetst in `tests/rls/zin-terug-melden.test.ts`.',
  ],
  ['vraag_lidmaatschap_aan', 'Leest `groups`/`group_members` alleen om `ontdekbaar`, archivering, blokkade en bestaand lidmaatschap te toetsen; geeft `{ok}` en verder niets, en is geratelimit.'],

  // --- Met opzet open voor iedere ingelogde gebruiker ------------------------
  [
    'ontdek_groepen',
    'Géén lidmaatschapspoort, en dat ís de functie: dit is de ontdekpagina. Wat hem begrenst staat in de `where` — ' +
      'alleen `g.ontdekbaar`, niet gearchiveerd, en niet langs een blokkade heen (QS8-232, route 4). ' +
      'De groep heeft zelf besloten vindbaar te zijn; `zet_groepsontdekbaarheid()` is een beheerders-RPC.',
  ],
  [
    'invite_preview',
    'Géén lidmaatschapspoort: de uitnodigingscode ís de sleutel. Drie grendels dragen dat — één antwoord (`null`) voor ' +
      'ingetrokken, verlopen én onbestaand zodat de functie geen orakel is (0019), een teller van 60 per uur in ' +
      'hetzelfde statement als de lezing (ingelogd per gebruiker, anders per groep met een zuinige kaart erboven, 0417), en `avatar_url` altijd `null` omdat dat pad sinds 0126 de `auth.uid()` ' +
      'van elk lid draagt (0128). Wie geen lid is, krijgt geen namen en geen doeltitels (0371).',
  ],

  // --- De twee die geen poort hádden, en dat was de opbrengst van deze ronde -
  //
  // ⚠️⚠️ **Ze zijn hulpfuncties gewórden zonder dat iemand de vraag over ze
  //    gesteld heeft** — precies waarvoor dit register bestaat. Geen van beide is
  //    dicht te zetten met een `revoke`: `bevestigingsstand()` en
  //    `openstaande_beoordelingen()` zijn `SECURITY INVOKER` en roepen de eerste
  //    aan, en `chain_links_select` roept de tweede aan in een policy-expressie,
  //    die als de bevragende rol draait. De eerste heeft sinds 0249 een poort met
  //    drie takken; de tweede lekt niets over een persoon en staat als Laag-rij
  //    in `docs/ENGINEER-REVIEW.md`, met de voorwaarde waaronder hij zwaarder
  //    wordt.
  [
    'vereiste_goedkeuringen',
    'Poort sinds 0249 (QS8-181): `auth.uid() is null or auth.uid() = p_owner or mag_groep_lezen(p_group_id)`. ' +
      '⚠️ **Hij had er geen, en dat was een orakel op `group_members`.** Zijn antwoord hangt van een pérsoon af — ' +
      '`beoordelaars` telt de actieve leden mínus `p_owner`. 📏 Gemeten met vier leden en `approval_rule = majority`, ' +
      'als iemand die geen lid is en aan wie `groups` en `group_members` nul rijen geven: 2 voor een lid, 3 voor een ' +
      'niet-lid. Een weggestuurd lid houdt beide uuid\'s en kon zo blijven volgen wie er nog in de groep zit. ' +
      '⚠️ De derde tak is geen beleefdheid: `bevries_goedkeuringsdrempel()` schrijft de uitkomst in een ' +
      '`not null`-kolom bij het insert op `completions`, en `completions_insert` eist géén lidmaatschap. Zonder ' +
      '`auth.uid() = p_owner` valt de indiening om met 23502. Beide takken apart geijkt in ' +
      '`tests/rls/goedkeuringsdrempel-verraadt-niets.test.ts`. ' +
      '⚠️ Een `revoke` kon niet: `bevestigingsstand()` én `openstaande_beoordelingen()` zijn `SECURITY INVOKER` ' +
      'en roepen hem aan.',
  ],
  [
    'openstaande_meldingen',
    'Poort in drie conjuncten (0297): `r.subject_id <> auth.uid()` én ' +
      '(`mag_melding_als_beheerder(r.group_id)` óf `mag_melding_als_escalatie(r.group_id, r.subject_id)`), ' +
      'met `moderatiepoort()` ervóór als kostenpoort. Alle drie scopen op `auth.uid()`. ' +
      '⚠️ **Definer is hier de reparatie en niet het gemak**: de eis is een expliciete kolomlijst — ' +
      '`reporter_id` gaat niet mee — en *RLS kan geen kolommen beperken*. Zelfde vorm en zelfde reden als ' +
      '`getuigenissen()` (0169) en `straffen_bij_uitstelverzoek()` (0218). ' +
      '⚠️ Domeinregel 7, de twee vragen: uit `reden`, `toelichting` en `bericht_kopie` is geen gemiste week van ' +
      'een derde af te leiden — het is door een mens getypte tekst over een mélding — en `meld()` weigert ' +
      'systeemberichten (`v_type = \'system\'`), dus er kan geen app-gegenereerde tegenslag in `bericht_kopie` ' +
      'belanden. Buiten de UI om uitlezen kan niet: sinds 0298 heeft `authenticated` géén tabelbrede `select` ' +
      'op `reports` maar een kolomgrant zonder `reporter_id`, en `reports_select` is `reporter_id = auth.uid()`. ' +
      '⚠️ Een `revoke` kon niet: dit ís het leespad van het beheerscherm. Tien toetsen in ' +
      '`tests/rls/melding-komt-aan.test.ts`, geijkt met zes mutaties (QS8-586).',
  ],
  [
    'groepsdatum',
    '⚠️ **Geen poort.** Geeft de datum van vandaag in de tijdzone van een groep, voor elk uuid. Wat eruit lekt is de ' +
      'tijdzone van de groep en niets anders. Staat in `chain_links_select`, dus `authenticated` móet hem kunnen ' +
      'aanroepen.',
  ],
  [
    'buddyzoek_stand',
    'Eigenaarspoort, en een harde: de `mijn`-CTE eist `g.owner_id = (select auth.uid())`, dus een vreemde ' +
      'krijgt nul rijen en niet een lege kolom (📏 getoetst in `tests/rls/buddywachtrij.test.ts`). ' +
      '⚠️⚠️ **Wat hij daarbuiten over ánderen geeft is één verzadigd getal:** `nog_nodig` is ' +
      '`least(2, greatest(0, 3 - count(distinct user_id)))` over de wachtenden in jouw categorie, ' +
      'periodeband en week-startdag. Zonder die `least` is het een bevolkingsmeter op een bak waar je ' +
      'zelf in zit, met één verzoek te herhalen terwijl je de categorie varieert; mét is `0` niet van ' +
      '`1` te onderscheiden. Rij 41 in `docs/decisions/002-domeinregel7-oppervlakken.md`.',
  ],
  [
    'zoek_buddies_aan',
    'Eigenaarspoort op het doel, plus twee remmen die de rij erna leest: 5 aanmeldingen per dag en ' +
      '3 gelijktijdig. ⚠️ **Sinds 0302 staat er een `pg_advisory_xact_lock(hashtextextended(auth.uid()' +
      '::text, 0))` vóór beide tellingen**, dezelfde vorm die `vraag_ai_job()` sinds 0182 voor deze ' +
      'klasse gebruikt — zonder die lock lazen gelijktijdige aanroepen allemaal dezelfde teller en ' +
      'schreven er allemaal langs (📏 gemeten met een burst van twaalf op één startsignaal: 10 rijen ' +
      'waar het plafond 3 is).',
  ],
  [
    'aandeel_wacht_op_teamgenoot',
    'Predicaat op `m.user_id = auth.uid()`, plus de eigenaar als actief lid en een weekdoel op `pending`. Geeft een ' +
      'boolean over de aanroeper; het goedkeurvenster van QS8-661 (0321). Getoetst in `tests/rls/aandeel-dicht.test.ts`.',
  ],
  [
    'maak_teamdoel',
    'Leest `groups.organization_id` van de opgegeven groep, en geeft dat niet terug: geen lid, geen teamgroep en ' +
      'een onbekend id krijgen alle drie `niet_toegestaan` (poort `is_group_member()`). Telt verder alleen de eigen ' +
      'teamdoelen van vandaag (`created_by = auth.uid()`). Gemeten in `tests/rls/teamdoelen.test.ts` (QS8-654).',
  ],
  [
    'voltooiing_bewijs',
    'Geeft alleen `note` en `attachment_url`, en alleen als `mag_bewijs_zien()` ja zegt: de eigenaar (`g.owner_id = auth.uid()`), ' +
      'of een groeps- of teamgenoot zolang het weekdoel `pending` is en de voltooiing niet vervangen (QS8-954, 0419). ' +
      'Getoetst in `tests/rls/bewijs-alleen-voor-eigenaar-en-beoordelaar.test.ts`.',
  ],
  [
    'mag_bewijsfoto_lezen',
    'Poort is `mag_bewijs_zien()` op de voltooiing die aan dit pad hangt; geeft een boolean over de aanroeper (0419). ' +
      'Definer omdat `attachment_url` niet meer in de kolomgrant staat.',
  ],
]);

/**
 * De uitleg die bij een onbekende schrijver hoort.
 *
 * ⚠️ Staat apart van `hoofd()` om coderegel 15: die functie liep over de vijftig
 *    toen het tweede register erbij kwam, en `scripts/` is sinds QS8-291 een
 *    ratel — het aantal lange functies mag daar alleen dalen.
 */
function meldSchrijvers(namen) {
  console.error(`✗ ${namen.length} definer-functie(s) schrijven in een kerntabel zonder reden:\n`);
  for (const f of namen) console.error(`    ${f}()`);
  console.error(
    '\nEen SECURITY DEFINER-functie draait als zijn eigenaar, dus geen enkele policy\n' +
      'houdt hem tegen — zijn poort is de `if` in zijn eigen body, en `rls:dekking`\n' +
      'ziet die niet.\n\n' +
      'Mag `authenticated` hem aanroepen? Dan hoort er een test te staan die rood\n' +
      'wordt als die poort weggehaald wordt — zie tests/rls/definerpoorten.test.ts.\n' +
      'Is het een triggerfunctie? Dan zit de autorisatie in de policy op de\n' +
      'schrijfactie die hem aftrapt; schrijf op wélke.\n' +
      'Zet hem daarna met die reden in REGISTER in scripts/definers-controle.mjs.',
  );
}

/**
 * De uitleg die bij een onbekende lezer hoort — QS8-181.
 *
 * ⚠️ Een eigen tekst en niet die van de schrijvers, want de vraag is een andere:
 *    niet "waar is de poort die dit tegenhoudt" maar "zijn deze rijen van de
 *    aanroeper om te zien".
 */
function meldLezers(namen) {
  console.error(`✗ ${namen.length} definer-RPC('s) lezen uit een kerntabel zonder reden:\n`);
  for (const f of namen) console.error(`    ${f}()`);
  console.error(
    '\n`SECURITY DEFINER` omzeilt RLS in beide richtingen: ook een `select` komt\n' +
      'langs elke policy heen. De vraag is hier niet of hij iets mag veranderen\n' +
      'maar of deze rijen van de aanroeper zijn om te zien.\n\n' +
      'Twee vragen, uit CLAUDE.md bij domeinregel 7: kan hieruit iemands gemiste\n' +
      'week worden afgeleid, en kan iemand dat met één API-verzoek uitlezen\n' +
      'buiten de UI om?\n\n' +
      'Schrijf op waar de poort zit — een `where is_group_member(...)`, een\n' +
      '`owner_id = auth.uid()`, of met zoveel woorden dat er geen poort is en\n' +
      'waarom dat hier mag. Zet dat in LEESREGISTER in\n' +
      'scripts/definers-controle.mjs.',
  );
}

function psql(vraag) {
  return execFileSync('psql', psqlArgumenten(vraag), { encoding: 'utf8' });
}

function hoofd() {
  let gevonden;
  try {
    gevonden = ontleed(psql(VRAAG));
  } catch (fout) {
    console.error(
      verbindingsmelding({
        naam: 'definers-controle',
        leest: 'Deze controle leest `pg_proc` en niet de migratiebestanden.',
        melding: fout instanceof Error ? fout.message : String(fout),
      }),
    );
    return 1;
  }

  const schrijvers = beoordeel(gevonden, REGISTER, 'schrijft');
  const lezers = beoordeel(gevonden, LEESREGISTER, 'leest');

  if (schrijvers.onbekend.length > 0) {
    meldSchrijvers(schrijvers.onbekend);
    return 1;
  }

  if (lezers.onbekend.length > 0) {
    meldLezers(lezers.onbekend);
    return 1;
  }

  const verdwenen = [...schrijvers.verdwenen, ...lezers.verdwenen];
  if (verdwenen.length > 0) {
    console.error(`✗ ${verdwenen.length} functie(s) in het register bestaan niet meer:\n`);
    for (const f of verdwenen) console.error(`    ${f}()`);
    console.error(
      '\nEen register dat achterloopt, geeft redenen voor code die weg is. Haal ze eruit.',
    );
    return 1;
  }

  const schrijft = gevonden.filter((f) => f.soort === 'schrijft');
  const rpcs = schrijft.filter((f) => !f.trigger && f.aanroepbaar).length;
  const triggers = schrijft.filter((f) => f.trigger).length;
  console.log(
    `definers-controle: ${schrijft.length} definer-functies schrijven in een kerntabel ` +
      `(${rpcs} aanroepbare RPC's, ${triggers} triggerfuncties) en ` +
      `${gevonden.length - schrijft.length} lezen er alleen uit, allemaal met een reden.`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(hoofd());
