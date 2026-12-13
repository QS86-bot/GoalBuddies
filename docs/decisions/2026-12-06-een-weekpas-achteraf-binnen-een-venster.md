# Een weekpas achteraf, binnen een venster van 48 uur

**Issue:** QS8-756 (Fase 6.1, optie B uit het voorstel over bescherming bij een gemiste week).
**Migratie:** `supabase/migrations/0346_weekpas_achteraf_binnen_een_venster.sql`.
**Datum:** 06-12-2026. **Status:** gebouwd, de migratie wacht op Quintens backup en gaat via Orchestrator B en U.

## Waarom dit gebouwd is zonder aangetoond gat

Het issue was voorwaardelijk: alleen bouwen als de meting van QS8-745 een gat aantoont.
Die meting (`docs/research/meetverslag-gat-bij-een-gemiste-week.md`, herhaald op 22-11)
kon niets vaststellen: productie heeft 2 profielen en 0 weekpas-gebeurtenissen.

**Quinten besloot op 06-12-2026 toch te bouwen.** AC 1 is daarmee vervallen; AC 2 tot en
met 7 gelden onverkort. Het gat waar dit voor bestaat is een **aanname**: een weekpas die
pas na het rolloveruur binnenkomt (bijvoorbeeld door een late goedkeuring van een eerdere
week en `verdien_weekpassen()`) redde de gemiste week tot nu toe niet meer.

Het voorstel zelf staat niet op `main`. Het staat op de tak
`claude/habithuddle-app-ontleding`, als `voorstel-bescherming-bij-een-gemiste-week.md` in `docs/research/`.

## Besluiten (06-12-2026)

Voorgelegd met mock-ups door bouwsessie B6, via Orchestrator B.

| # | Keuze | Besluit | Door |
|---|---|---|---|
| ⚑1 | Bouwen naast de adempauze achteraf (0330), die het minpunt terugboekt? | **Bouwen.** Het scherm wijst bij een gesloten week ook op de adempauze. | Quinten |
| ⚑2 | Wat ziet de groep tijdens het venster? | **De week telt neutraal.** De reeks blijft vlak en valt pas na het venster. | Quinten |
| ⚑3 | Een weekbelofte (0313) op die week? | **De RPC weigert** (`weekbelofte_op_deze_week`). | Quinten |
| ⚑2-H1 | De lopende week binnen het venster afgerond: wanneer loopt de reeks op? | **Pas als het venster dicht is**, of zodra er een pas is ingezet. Zo komt er geen opgeblazen beste reeks (06-12, 18:35 UTC). | Quinten |
| ⚑6/7 | Waar, en een melding? | **Alleen het weekpasblok op Vandaag, met een bevestigingsdialoog.** Geen push, geen systeembericht. | Quinten |
| 4 | Lengte van het venster | **48 uur vanaf het sluitmoment.** | Orchestrator B |
| 5 | Vensters met terugwerkende kracht? | **Nee.** | Orchestrator B |
| 8 | Een doel in een teamgroep? | **Mag**, met een test dat de teamgroep niets ziet. | Orchestrator B |
| 9 | Een weekdoel dat nog op goedkeuring wacht? | **Weigeren** (`keuring_loopt`). | Orchestrator B |
| — | Splitsing | **Twee issues en twee PR's**: QS8-756 is de database, de UI is QS8-827. | Orchestrator B |

## De vorm, en waarom

### Het venster is een duur vanaf een gebeurtenis, geen weekberekening

Correctheidsregel 7 zegt dat geen enkele weekberekening buiten `shared/time` gebeurt, en de
rollover rekent de weekgrens in TypeScript uit (`closableUserCycle()`). Een SQL-functie die
"binnen het venster" moet toetsen, mocht die berekening dus niet nog een keer doen.

Daarom legt `sluit_verstreken_weken_af()` het venster vast **op het moment dat hij de week
sluit**: `venster_tot = now() + 48 uur`, in `weekpas_vensters`. De RPC vergelijkt `now()`
met een tijdstip dat de database zelf schreef. Er komt nergens een moment van de client
binnen (de vorm die 0294 weghaalde).

Een gevolg dat telt: een rollover die te laat draait, kost de gebruiker geen venstertijd,
want het venster begint bij het werkelijke sluitmoment. Dat beantwoordt ook keuze 5 ("geldt
het venster ook als de rollover te laat draaide?").

Afgewezen: het venster laten lopen tot het einde van de nieuwe week van de gebruiker. Dat had
een weekgrens in de database nodig, door de rollover uit `shared/time` meegegeven, en een
tweede kolom die per tijdzone moet kloppen.

### Een open venster is neutraal in de reeks (⚑2b)

Een groepslid ziet `current_streak` (A15, rij 2 van 002). Zonder ingreep zette het
rolloveruur de reeks op 0 en een pas achteraf zette hem terug op N. Een groepslid dat
kijkt, ziet dan "gemist en daarna gered". Dat is een gemiste week die met één verzoek af te
leiden is (domeinregel 7, vraag 1 en 2).

`herbereken_reeks()` laat de reeks bij een gemiste week met een open venster nu
**bevriezen** op de stand van vóór die week: niet breken, en ook geen latere week
optellen tot het venster dicht is.

⚠️ **Bevriezen, en niet alleen "niet breken": dat kwam uit de security-review (H1,
gemeten).** De eerste vorm sloeg de week alleen over en liet de lus doorlopen. Werd de
volgende week binnen de 48 uur goedgekeurd, dan telde de reeks door de gemiste week heen:
📏 3 → 4 en `best_streak` 4, met de badge `streak_4`. Na het venster viel de huidige reeks
terug op 1, maar `best_streak` bleef 4 (`greatest()`), en de badge en de XP bleven ook. Een
gemiste week zonder pas werkte zo als een gratis pas voor de beste reeks, en dat botst met
domeinregel 10. Na de fix blijft het 3/3 zonder badge, en ná het venster 1/3.

De prijs van bevriezen: wie de lopende week binnen het venster afrondt, ziet zijn reeks pas
oplopen als het venster dicht is (hoogstens 48 uur later), of meteen nadat hij een pas
inzet. **Quinten heeft dat op 06-12-2026 om 18:35 UTC zo besloten (keuze a, via Orchestrator B):
de reeks blijft vlak tot het venster dicht is.** Afgewezen: een beste reeks die blijvend
te hoog staat, en een reeks die eerst oploopt en daarna weer daalt.

De rollover neemt een verlopen venster op in `geraakte_doelen`
en zet `herberekend_op`, zodat dezelfde run de reeks dan opnieuw rekent.

📏 `tests/rls/weekpas-achteraf.test.ts` legt het naast de rollover die zelf een pas inzet:
met twee week-starts en twee tijdzones ziet een groepslid tijdens het venster, na de pas
achteraf en na het verlopen van het venster de reeks **2**. Dat is precies wat hij ziet bij
een week die de rollover zelf redde. Zonder pas valt de reeks pas na het venster naar **0**.
Dat geldt voor `current_streak`, de enige kolom die een beschermde groep ziet.
`last_cycle_start` (alleen zichtbaar in een open groep, waar tegenslag mag) staat tijdens het
venster een week vroeger dan bij een pas van de rollover (security-review L2).

⚠️ **De prijs:** `herbereken_reeks()` leest `now()` en is niet meer puur (rij in
`docs/ENGINEER-REVIEW.md`). Valt de rollover uren stil, dan blijft de reeks zo lang te hoog
staan. Dat is een fout in het voordeel van de gebruiker en geen lek.

### De weekbelofte (⚑3a)

`beslis_weekbeloftes()` (0313) leest precies de `spent`-rij die deze RPC zou schrijven, en
beslist in de eerstvolgende run nadat de week gesloten is, dus binnen elk zinnig venster.
Een pas achteraf kon een gebroken belofte zo stil op gehouden zetten. Domeinregel 5 zegt
dat een commitment nooit stilzwijgend losser gaat. De RPC weigert daarom zodra er op die
week een weekbelofte ligt, in elke status, met hetzelfde predicaat als 0313
(`periode_start <= cyclus < periode_einde`).

### Een slot op het doel

Er zijn nu twee paden die een pas inzetten: de rollover en de RPC. `week_pass_events_uniek`
dekt alleen dezelfde week; twee paden op twee verschillende weken konden samen een voorraad
van één twee keer uitgeven. `verbruik_weekpas()` neemt daarom een rijslot op het doel
(`for no key update`) vóór het tellen. De RPC neemt hetzelfde slot vóór zijn eigen toetsen.
`no key` en niet `for update` (security-review L1): het sluit de twee paden net zo goed
uit, en het houdt een foreign-key-insert in een kindtabel van `goals` niet tegen.

### Punten: niets

Een weekpas beschermt de reeks en niet het punt (domeinregel 10). Het correctie-record van
AC 4 is de append-only `spent`-rij in `week_pass_events`. Het minpunt blijft staan en het
grootboek krijgt geen rij. De test telt de rijen in `points_ledger` vóór en na de RPC.

## Wat de RPC teruggeeft

`zet_weekpas_achteraf_in(goal, cyclus) → {ok}` of `{ok: false, reason}`, zoals
`plan_adempauze()`. Redenen, in deze volgorde: `not_signed_in`, `not_owner`,
`buiten_venster`, `weekbelofte_op_deze_week`, `keuring_loopt`, `al_beschermd`,
`niet_gemist` (bijvoorbeeld na een adempauze achteraf), `geen_weekpas`.
Grants: `revoke … from public, anon, authenticated` en `grant execute … to authenticated`
(onwrikbare regel 4).

## Het scherm (QS8-827)

Gebouwd op een eigen tak, na de database van QS8-756.

- **Waar:** het weekpasblok op Vandaag (`Weekpas` via `DoelStandKaart`, gevoed door `StandBlok`). Het aanbod verschijnt
  alleen als `open_weekpasvensters()` voor dat doel een venster geeft, de voorraad minstens 1 is, `laatstVerbruikt`
  niet de week van het venster is, en de **reeks groter dan 0** is (`weekpasAanbod()` in `shared/ui/metrics.ts`): bij
  reeks 0 beschermt een pas niets, dus er is geen aanbod en ook geen aparte zin zonder getal. Is `venster_tot` bij het
  renderen al voorbij, dan verdwijnt het aanbod ook (vergeleken met `now()` uit `shared/time`). Het is de knop en niet
  de grens: de RPC toetst alles opnieuw.
- **De leesfunctie.** De vensters komen via `.rpc('open_weekpasvensters')` en niet uit de tabel: de database geeft
  alleen eigen vensters waar de inzet nu zou lukken (niet na een adempauze, weekbelofte of keuring, niet als al
  beschermd, niet zonder voorraad) en begrenst zelf, dus de client filtert en limiteert niets. Bij een fout: lege lijst
  en `reportError`.
- **Definitieve weigering.** Bij `buiten_venster`, `weekbelofte_op_deze_week`, `keuring_loopt`, `al_beschermd`,
  `niet_gemist`, `geen_weekpas` en `not_owner` is een tweede poging zinloos: bevestiging en knop verdwijnen, op de plek
  van het aanbod staat de neutrale tekst (Caption, niet rood) en `onKlaar()` laat het scherm herladen. Alleen een
  netwerk- of serverfout (`mislukt`) en `not_signed_in` laten de bevestiging staan, met de fout, om opnieuw te proberen.
- **Knoppen en volgorde (besluit Quinten, 06-12-2026 19:00 UTC, keuze a).** Twee gelijkwaardige routes, de adempauze
  eerst: beide knoppen zijn `secundair`, geen is primair. Bovenaan het aanbod staat letterlijk: "Twee manieren om die
  week te beschermen. Adempauze achteraf: kost geen weekpas en je krijgt het punt terug. Weekpas: je reeks loopt door,
  maar het punt blijft eraf." (`weekpas.achteraf_twee_routes`). De bevestiging van de weekpas houdt "Het punt voor die
  week blijft eraf."
- **Bevestiging als dialoog, in het scherm:** `shared/ui/Bevestiging.tsx` (geen `Modal`, zoals elders in de app), met
  uitleg dat de reeks doorloopt, het punt eraf blijft en hoeveel passen er daarna zijn (aparte sleutels voor nul en
  voor "nog n"), en de zin "Je groep ziet hier niets van" (binnen het bevestigingskader, vóór de knoppen). Na een geslaagde inzet laadt Vandaag opnieuw; de bestaande
  melding "Een weekpas heeft je reeks gered" verschijnt dan vanzelf. Geen push, geen systeembericht.
- **Knop naar de adempauze achteraf** (besluit ⚑1): naar `/doel/<id>`; de uitleg staat in de tweeroutes-tekst.
- **Aanname: `toonMoment()` in plaats van weekdag plus tijd.** De mock-up zegt "Kan tot zondag 23:59". Het venster is
  48 uur vanaf het sluitmoment en valt dus niet op een weekdaggrens; een weekdagnaam zou een afronding zijn die de
  database niet kent. Het scherm toont daarom het werkelijke einde, in de tijdzone en notatie van de gebruiker.
  Niet getoetst door Quinten; visueel te controleren.
- **De typebrug.** `src/lib/database.types.ts` kent `open_weekpasvensters` en `zet_weekpas_achteraf_in` nog niet (0346 staat
  niet op productie), en een gegenereerd bestand werk je niet met de hand bij. Daarom stond de brug in
  `weekpas-achteraf.tijdelijk.ts` (één `as unknown as` op de client, verder alles getypeerd) en in
  `BRUGGEN` van `tests/beloftes/typebrug-register.ts`. **Vervolgstap na de uitrol van 0346:** `npm run types:db`, de
  brug weg, `achterafDb()` vervangen door `supabase()` de ingang uit `BRUGGEN` en de rij in `ZONDER_TOETS` van `tests/beloftes/typecorrecties.test.ts` (die zeef eist dat een
  client op de correctielaag zelf staat, en de brug is die laag plus twee namen); de wekker wordt zelf rood zodra
  de typen de functie kennen. Tot dan lezen en schrijven beide aanroepen tegen een tabel en functie die op productie
  nog niet bestaan: de lezing geeft dan een lege lijst (en een `reportError`), dus Vandaag blijft werken en er is
  geen aanbod. Dat is gemeten tegen een mock, niet tegen een database.

  **Opgeruimd op 10-12-2026**, na de uitrol van 0344–0348: de types zijn opnieuw gegenereerd, het brugbestand is weg,
  `weekpas-achteraf.ts` roept `supabase()` aan, en `BRUGGEN` en `ZONDER_TOETS` dragen de ingangen niet meer.
- **"Je groep ziet hier niets van" klopt voor de beschermde groep.** De vensters zijn alleen voor de eigenaar
  leesbaar, de RPC boekt niets in `points_ledger` en plaatst geen bericht. In een **open** groep zijn weekdoelen met hun
  status al zichtbaar, dus een gemiste week met een doorlopende reeks verraadde ook vóór dit venster al een pas (L2
  uit de security-review van QS8-756). Dat is geen nieuw lek; de zin gaat over wat dit scherm en deze handeling
  de groep laten zien, namelijk niets.

### Waarom geen aparte laad- en foutstand voor het aanbod (regel 16)

Het aanbod is geen eigen scherm en geen eigen blok. Het is een regel binnen het
weekpasblok op Vandaag, en dat blok heeft zijn eigen laad-, fout- en lege staat al.
`useVandaag` leest de vensters met `useAsyncMetTerugval` en een lege terugval
(`GEEN_VENSTERS`). Zolang de lezing loopt, of als hij faalt (bijvoorbeeld vóór de uitrol
van 0346, als de functie nog niet bestaat), is er dus geen aanbod en rendert de rest van
het blok gewoon. Een eigen spinner of foutmelding zou een storing in een extraatje
zwaarder laten wegen dan het blok eromheen. Wie het aanbod mist, verliest niets: de
rollover zet een pas automatisch in, en de adempauze achteraf staat ook op het
doelscherm. Een fout bij de **handeling** heeft wél een eigen staat: de bevestiging
toont hem, en bij een definitieve weigering staat er een neutrale tekst.
📏 Getoetst in `tests/render/weekpas-achteraf.test.ts` ("tijdens het laden geen aanbod"),
met de echte hook en de echte terugval. Een venster in `GEEN_VENSTERS` maakt precies die
test rood.

## Eerst een pas, dan een adempauze (QS8-848, QS8-861, migratie 0353)

Op Vandaag staan de twee routes naast elkaar. Wie eerst de weekpas inzette en daarna toch een
adempauze over die week legde, kreeg het minpunt terug maar de pas niet: `plan_adempauze()`
(0330) keek niet naar `week_pass_events`. Quinten koos op 07-12-2026 06:30 UTC optie A: eerst
waarschuwen (QS8-848, #879), daarna de pas teruggeven (QS8-861).

- **Een eigen gebeurtenis `returned`, append-only** (domeinregel 6). De `spent`-rij blijft staan.
  Elk saldo telt `spent` als −1 en al het andere als +1, dus de teruggave telt vanzelf mee;
  `verdien_weekpassen()` telt alleen `earned` en `granted` als uitgegeven recht.
- **Hoogstens één keer per week**, door `week_pass_events_uniek` en een `not exists` op `returned`.
  Een tweede adempauze over dezelfde week geeft `overlapt`, en annuleren geeft `al_begonnen`.
- **`laatst_verbruikt` slaat een teruggegeven pas over**, anders blijft Vandaag zeggen dat de
  weekpas die week redde.
- **Keuze: nooit boven `weekpas_maximum()`.** Zit de voorraad vol (alleen als er sinds de inzet
  een pas is verdiend), dan komt de pas niet terug, net als vóór 0353. De invariant van
  `verdien_weekpassen()` blijft zo heel. Het alternatief, altijd teruggeven en dus tijdelijk
  boven het maximum, is voorgelegd aan Orchestrator B. Het formulier zegt in dat geval
  "De weekpas voor die week komt niet terug: je hebt er al het maximum."
- **De zin in het formulier volgt dezelfde voorwaarde** (`voorraad < maximum`): "De weekpas die
  je voor die week inzette, krijg je terug." Kan de stand niet gelezen worden, dan staat er niets.
- **Naadreview van 08-12-2026** (critical-user en code-critic op #876, #878, #879 en #885 samen):
  - De zin van QS8-848 in de bevestiging van de weekpas, "Kies je liever een adempauze, doe dat dan
    eerst.", is met 0353 weggehaald. Sinds 0353 geeft een adempauze ná de pas die pas terug; de zin
    stuurde de gebruiker weg van de route die punt én pas oplevert. Tot 0353 en de bundel samen live
    staan, klopt hij nog, dus hij gaat pas met QS8-861 weg.
  - "De weekpas die je voor die week inzette" wordt "die voor die week gebruikt is": meestal zette
    de rollover de pas zelf in.
  - De voorspelling leest alleen `weekpas_standen()` (één lezing, `returned` al eruit) en staat als
    kale functie in `src/schermen/doel/weekpas-voorspelling.ts`. `tests/rls/weekpas-teruggave.test.ts`
    voedt die functie met de echte stand en legt haar naast de echte `teruggegeven`.
- **Volgorde bij de uitrol: 0353 vóór de bundel.** Een bundel zonder 0353 zou "krijg je terug"
  zeggen terwijl de database de pas houdt.

## Wat nog moet

- **De typebrug weghalen** na de uitrol van 0346 (zie het scherm hierboven).
- **De meting herhalen** zodra er tientallen gebruikers een volle week gespeeld hebben.

## Aannames

1. Het gat bestaat. Dat is niet gemeten.
2. 48 uur is lang genoeg om een pas te verdienen en in te zetten. Dat is niet gemeten.
3. De rollover gaat elk uur elk profiel langs. Dat volgt uit `verwerkProfiel()` en is
   niet tegen de productieplanning gemeten.
