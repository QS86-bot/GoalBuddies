# Applaus is van gever en ontvanger, niet van de groep

**Datum:** 22-12-2026 · **Issue:** QS8-932 (functie 5 van EPIC QS8-923, variant b) · **Migratie:** 0367

## Wat er gebouwd is

Een groepslid geeft onder het chatbericht `completion_approved` van een ánder lid een
of meer van drie vaste reacties: **Applaus**, **Top** en **Sterk**. Wie applaus krijgt,
krijgt hoogstens één pushmelding per dag in zijn eigen tijdzone, zonder naam en zonder
aantal. De push gaat aan bij de uitrol (besluit Quinten 22-12-2026).

| Onderdeel | Waar |
|---|---|
| Tabel, RLS, RPC, grens op de melding | `supabase/migrations/0367_applaus_op_een_goedgekeurde_voltooiing.sql` |
| Allowlist-kopie en weigergronden | `src/modules/completions/applaus-schemas.ts` |
| Client | `src/modules/completions/applaus.ts`, `src/schermen/chat/useApplaus.ts` |
| Scherm | `src/shared/ui/Applausrij.tsx`, `src/schermen/chat/ApplausOnderBericht.tsx`, `app/groep/chat/[id].tsx` |
| Push | `src/modules/notifications/regels.ts`, `supabase/functions/notificaties/index.ts` |
| Tests | `tests/rls/applaus.test.ts`, `src/modules/notifications/regels.test.ts` |
| Oppervlak | rij 71 in `docs/decisions/002-domeinregel7-oppervlakken.md` (§2 en §6b) |

## De keuzes

1. **Twee lezers, één schrijver, geen groepstak.** Rechtstreeks op de tabel leest
   alleen de gever zijn eigen rijen (SELECT-policy `giver_id = auth.uid()`). De
   ontvanger leest via de definer-RPC `applaus_bij()`, die het applaus weglaat van
   een gever die de ontvanger **zelf** blokkeerde; dat filter kan een policy niet
   zetten zonder `user_blocks` of `blokkade_tussen()` voor `authenticated` open te
   zetten, en dat zou een orakel zijn op wie jou blokkeert. Schrijven gaat alleen via `geef_applaus()`;
   INSERT, UPDATE en DELETE staan op `false` en de tabel heeft alleen een SELECT-grant. Daardoor is applaus geen nieuw groepsoppervlak
   en geen teller. Wie er een teller op het bericht van wil maken, opent een
   DR7-oppervlak en neemt een besluit onder rij 71.
2. **Alleen op een positief signaal.** De voltooiing moet nog gelden
   (`superseded_by is null`), het weekdoel moet op `approved` staan, én de voltooiing
   moet de drempel gehaald hebben (`goedkeuringsdrempel_gehaald()`, die ingetrokken
   bevestigingen niet meetelt). Dat is dezelfde poort als die van `meld_goedkeuring()`,
   die het bericht plaatst: applaus kan precies waar het bericht staat. Een drempel
   per groep (de eerste vorm) liet een intrekking in één van twee gekoppelde groepen
   uitlekken naar de andere (security-review M1) en gaf in een quorumgroep knoppen
   die altijd faalden (M2). Niet op `pending`, `missed`, `cancelled`, een aandeel of een
   ingetrokken goedkeuring. Eén weigergrond (`not_found`) voor al die gevallen, zodat
   de RPC geen orakel is voor de stand van andermans voltooiing.
3. **Een intrekking ná het applaus** (punt 2 van orchestrator B): de rij blijft staan,
   **zonder statusinformatie**. De tabel heeft geen statuskolom, en het scherm noemt
   bij de limiet het vaste plafond en geen resterend budget. `applaus_over()` uit het
   plan is daarom niet gebouwd: hij had geen aanroeper, en het is één oppervlak minder
   dat op een intrekking kán variëren. Alleen de push (service_role) slaat zo'n rij over.
4. **Een ontkoppeld lid** (punt 3 van B): de gever moet `lid_van_levende_groep()` zijn,
   de bestaande helper. De ontvanger moet nog lid zijn van die groep; dat is een
   inline toets met dezelfde voorwaarde (`status <> 'inactive'`), omdat er geen helper
   bestaat die een andere gebruiker dan `auth.uid()` toetst.
5. **Teamgroepen zijn streng:** applaus staat er uit (`team_off`), afgedwongen in de
   RPC. De push slaat een teamgroep ook over.
6. **Geen emoji, geen vrije invoer.** Een soort is een sleutel uit
   `applaus_soorten()` en de CHECK `completion_applause_soort_bekend`, met een
   vertaalde tekst en een vectorpictogram. A24 gaat over een reactie op een *bericht*;
   deze lijst hoeft `emoji:controle` niet te laten wijken. Eigen teksten en
   pictogrammen; niets overgenomen van Habit Huddle.
7. **Append-only.** Applaus is niet in te trekken, zodat de dagteller niet met een
   delete te resetten is (de les van 0233).
8. **Rate limit (regel 5):** 60 per gever per voortschrijdend etmaal, met een advisory
   lock per gever, het patroon van 0090.
9. **Een blokkade verraadt zich niet** (security-review H1, 0145: *een blokkade
   werkt in twee richtingen en zegt dat nooit*). `geef_applaus()` weigert niet bij
   een blokkade: de rij wordt geschreven en de gever krijgt `ok`, precies als zonder
   blokkade. De eerste vorm gaf `not_found` en vertelde de geblokkeerde dus dat hij
   geblokkeerd was.

   ⚠️ **Het leesfilter werkt in één richting** (security-review N1). `applaus_bij()`
   en `applaus_melding_voor()` verbergen alleen applaus van iemand die de ontvanger
   zelf blokkeerde, ook van vóór die blokkade: dat is de keuze van de ontvanger en hij
   weet ervan. Blokkeert de **gever** later de ontvanger, dan blijft het applaus dat
   die al had staan. De rij is append-only, dus een regel die verdwijnt zou zeggen
   "je bent geblokkeerd". Het blijvende applaus is positief, door de gever zelf
   gegeven, en verandert niet.
10. **Geen systeembericht.** `chat_messages_system_event_bekend` blijft ongemoeid.
   Een systeembericht zou applaus groepszichtbaar maken. Niet in de
   realtime-publicatie, dus `REPLICA IDENTITY` speelt niet.
11. **De registerfuncties zijn `stable` en niet `immutable`.** `applaus_soorten()`
    en `applaus_plafond()` hebben een constant lichaam. Als `immutable` vouwt de
    planner ze tot hun waarde, en dan verdwijnt de aanroep uit het plan dat
    PostgREST per poolverbinding hergebruikt. De EXECUTE-toets komt er dan nooit
    meer aan te pas: één aanroep door een bevoorrechte rol, en de `revoke` geldt
    niet meer voor wie die verbinding daarna gebruikt (QS8-433, 0254;
    `volatiliteit:controle` werd hier rood). `stable` belooft minder en is dus
    altijd veilig. Geen van de twee staat in een CHECK of een index, en die zijn
    de enige plekken die `immutable` eisen. De CHECK
    `completion_applause_soort_bekend` draagt de lijst letterlijk; de
    tweezijdige toets in `tests/rls/applaus.test.ts` houdt die twee gelijk.
12. **De hook woont in de schermlaag, zodat er geen `levend`-vlag bij komt.**
    `useApplaus` staat in `src/schermen/chat/` en gebruikt `useAsync`. De
    datalaag mag `src/shared/ui` niet importeren (QS8-207), en in
    `src/modules/completions` had de hook een eigen vlag nodig gehad. Dan was het
    plafond van `levend:controle` van 21 naar 22 gegaan, en een ratel die omhoog
    gaat is een grendel die zwakker wordt. De ruil: elke beurt vraagt het applaus
    van **alle** voltooiingen in beeld opnieuw op, en niet alleen van de nieuwe.
    Dat blijft in porties van vijftig (regel 12). De weergave wordt afgeleid uit
    één antwoord in plaats van samengevoegd, en `useAsync` houdt de vorige
    uitslag vast tot de nieuwe er is. Wat ik in deze sessie zelf gaf, legt de
    hook optimistisch over die uitslag heen.

## De bundeling: één melding per dag, op de klok van de ontvanger

De grens zit in de database, niet in de job:

- de soort `applause_digest` draagt nooit een `ref_id` (CHECK
  `notifications_sent_applaus_zonder_ref`), dus de bestaande partiële unieke index
  `notifications_sent_per_dag (user_id, kind, local_date) where ref_id is null` geldt;
- de trigger `notifications_sent_applaus_grens` weigert een rij als de vlag uit staat,
  als `local_date` niet `eigenaarsdatum(user_id)` is (de tijdzone van de ontvanger,
  domeinregel 2), of als er de laatste twintig uur al een applausmelding was: het
  vangnet tegen een tijdzonewissel, het gat dat de review op 0309 mat;
- `applaus_melding_voor()` (alleen service_role) zegt alleen ja of nee, zonder aantal of
  persoon, en telt alleen applaus op een voltooiing die nog op `approved` staat, van een
  gever die niet geblokkeerd is.

De job rekent het uur via `verschovenUur` en de lokale datum via `shared/time`; het
meldingsuur is 19:00 lokaal, verschoven door de stille uren.

## Grens 1: wat Quinten besliste

- **Besluit Quinten 22-12: aan bij uitrol** (reactie op QS8-932, keuze b, via de
  keuzepagina). Het advies was standaard uit, omdat het een eerste uitgaande stroom naar
  echte mensen is; Quinten koos uitdrukkelijk anders. `applaus_melding_aan()` geeft in
  0367 `true`. De grenzen hangen niet aan de vlag. In de database (index, trigger en RPC):
  hoogstens één melding per lokale dag, en alleen met `notify_approval_received`. In de
  vaste tekst: geen naam en geen aantal. **Alleen in de job**, zoals bij elke pushsoort:
  de stille uren (`meldingPoortReden()` in `stuur()`) en het uur van 19:00 lokaal.
  Uitzetten is een migratie van één regel.
  ⚠️ `notify_approval_received` staat standaard aan. "Aan bij uitrol" betekent dus in
  de praktijk: aan voor vrijwel iedereen met een pushtoken die die dag applaus kreeg.
  Dat is het besluit; het staat hier zodat niemand het voor een opt-in aanziet.
  De volgorde van uitrollen staat in `docs/DEPLOY.md` §2.5c.
- **Afdrukken akkoord, en ook groepen van onbekenden mogen applaus geven** (keuze a),
  zoals gebouwd. Zelfde reactie.
- **De meldingsvoorkeur** hergebruikt `notify_approval_received`. Wie
  goedkeuringsmeldingen uitzet, krijgt ook geen applausmelding. Een eigen schakelaar is
  een eigen kolom en een herdefinitie van `mijn_profiel`.

## AVG

- **Privacy by default:** niemand buiten gever en ontvanger leest een rij. De push staat
  aan (besluit Quinten), maar volgt een bestaande opt-out: wie goedkeuringsmeldingen
  uitzet, krijgt ook geen applausmelding. Getoetst als naad (vlag aan, voorkeur uit,
  geen melding).
- **Wisrecht** (punt 1 van B): `giver_id` en `receiver_id` cascaderen op `profiles`, en
  `verwijder_mijn_account()` neemt de rijen van beide kanten mee. Getoetst in
  `tests/rls/applaus.test.ts` ("applaus en het wisrecht").
- **Afdwinging in de database:** RLS, grants, CHECK's en de definer-RPC; het scherm
  voegt niets toe en haalt niets weg.
- **Geen realtime-lek:** de tabel staat niet in de publicatie; een test bewaakt dat.

## De ijking, per grendel

Elke grendel apart gebroken op de lokale stack, en daarna `tests/rls/applaus.test.ts`
gedraaid. De rij noemt de test die omviel.

| Mutatie | Test die omvalt |
|---|---|
| M1 SELECT-policy `using (true)` | derde lid leest niets; ontvanger leest niet op de tabel |
| M2 zonder `lid_van_levende_groep` | niet-lid; ontkoppeld lid |
| M3 zonder `is_teamgroep` | staat uit in een teamgroep |
| M4 `applaus_bij()` zonder blokkadefilter | verraadt een blokkade niet; derde lid leest niets |
| M4b `applaus_bij()` zonder lezerstoets | derde lid leest niets; blokkade |
| M5a alleen zonder `status = 'approved'` | eist de stand approved én de drempel |
| M5b alleen zonder de drempel | eist de stand approved én de drempel |
| M6 zonder de eigen-toets | applaus op je eigen voltooiing |
| M7 plafond 10.000 | begrenst per gever per etmaal; allowlist gelijk aan de database |
| M8 trigger zonder `eigenaarsdatum` | lokale datum die niet die van de ontvanger is |
| M9 trigger zonder het vangnet van 20 uur | vangnet bij een tijdzonesprong |
| M10 trigger zonder de vlag | vlag uit, handmatige rij geweigerd |
| M11 zonder CHECK `applaus_zonder_ref` | geen ref_id |
| M12 melding zonder `approved` | ingetrokken goedkeuring telt niet mee |
| M13 melding zonder de dagtoets | geen tweede melding, ook niet bij nieuw applaus |
| M14 tabel in de realtime-publicatie | staat niet in de publicatie |
| M15 drempel per groep (de eerste vorm) | intrekking in één van twee groepen lekt niet |
| M16 weigering bij een blokkade (de eerste vorm) | verraadt een blokkade niet |
| M17 leesfilter in twee richtingen (`blokkade_tussen`, de tweede vorm) | laat al ontvangen applaus staan als de gever de ontvanger later blokkeert |
| M18 filter van `applaus_melding_voor()` in twee richtingen | laat een blokkade alleen in de richting van de ontvanger tellen |
| M18b filter van `applaus_melding_voor()` weg | dezelfde |
| M19 voorkeurstoets uit `applaus_melding_voor()` | stuurt niets aan wie de voorkeur heeft uitgezet, ook met de vlag aan |
| M20 vlag in 0367 terug naar `false` | staat aan zoals 0367 hem uitrolt |
| M21 voorkeurstoets uit de trigger | stuurt niets aan wie de voorkeur heeft uitgezet (de handmatige rij); als gevolg ook "één keer ja", want de dag is dan bezet |

📏 De eerste ronde liet M5a, M5b, M8 en M13 groen: twee grendels die elkaar overlappen
(stand en drempel; dagtoets en `created_at` na de vorige melding) en een datumtoets die
het vangnet al afving. Voor elk is een eigen geval toegevoegd en daarna opnieuw geijkt.

## De security-review

`security-reviewer` draaide op de eerste vorm en gaf **blokkerend**: H1 (de blokkade
verraadde zich), M1 en M2 (de drempel per groep). Alle drie zijn zelf nagelopen tegen de
functiedefinities in de database, verwerkt zoals hierboven, en met M15 en M16 geijkt.
De herreview vond in de fix voor H1 één nieuw lek in de andere richting, N1 (Hoog): het
leesfilter werkte in twee richtingen, zodat de ontvanger aan verdwenen applaus zag dat de
gever hem blokkeerde. Verwerkt zoals in keuze 9 en met M17 geijkt. M1, M2 en de
UI-wijziging (een gegeven soort is accent, niet uitgeschakeld) zijn in de herreview
akkoord bevonden.

Een derde ronde keek alleen naar de diff sinds ronde 2 en gaf **akkoord**: N1 is
opgelost, de nieuwe vorm is geen orakel, en `immutable` → `stable` brengt niets in
gevaar. Twee punten met risico Laag zijn direct verwerkt. Het filter van
`applaus_melding_voor()` stond onder geen test; dat is nu het geval, geijkt met M18
en M18b. Daarnaast zijn twee verouderde commentaarregels gecorrigeerd.
L1 staat in `docs/ENGINEER-REVIEW.md`; L2 (applaus ook in groepen van onbekenden) en L3
(de `.in()` van vijftig ids) zijn als aanname en als gemeten in orde genoteerd.

Een vierde ronde keek alleen naar het aanzetten van de push (een nieuwe uitgaande
stroom) en gaf **akkoord**, zonder bevindingen van risico Hoog of Middel. De vier punten
van risico Laag zijn direct verwerkt:
- de voorkeur wordt nu ook in de trigger afgedwongen (M21);
- de stille uren staan in dit document als een grens die alleen de job bewaakt;
- een onjuiste zin in DEPLOY is gecorrigeerd, en er staat een controlestap bij;
- in `regels.ts` stond nog "standaard uit", en dat is aangepast.

## Aannames

- Alleen `approved` telt als positief signaal, geen `pending`.
- Op een samengevouwen chatregel (`vouwSysteemberichten`) staan geen knoppen; dat is
  een vervolgstap als het in actieve groepen een gemis blijkt.
- De namen van gevers komen uit de afzenders die het chatscherm al geladen heeft; een
  gever die er nooit schreef, heet "een groepslid".
- Nieuw applaus van anderen verschijnt pas bij het heropenen van het scherm.
- Applaus kan op elke goedgekeurde voltooiing uit de geschiedenis, binnen het dagplafond
  (security-review L1; rij in `docs/ENGINEER-REVIEW.md`).
- Groepen van onbekenden: applaus mag daar ook, onder dezelfde blokkade- en
  limiettoets. Wie dat wil beperken tot groepen via een uitnodigingscode, voegt één
  voorwaarde toe aan de RPC.
- De Edge Function is niet tegen een draaiende stack uitgevoerd; `deno check` en de
  unittests op `regels.ts` zijn het bewijs voor de jobkant, de RLS-suite voor de
  database-kant.
