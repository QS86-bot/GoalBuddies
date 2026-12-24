# De evidente fouten uit de expertronde — QS8-1061

23-12-2026. Bron: de expertronde van QS8-1043, de bevindingen met `keuze_nodig: false`. Besluit van Quinten van 23-12: wat
geen keuze vraagt, wordt direct gebouwd. Dit document legt vast waar de uitvoering iets moest kiezen, wat er bewust niet
gebouwd is, en hoe de grendels geijkt zijn. Gemeten op `main` @ `2f250610`.

## Wat er bij het bouwen te kiezen viel

1. **Punt 8: een code in `ai_jobs.error`, geen zin.** Het issue vraagt een code voor de bedoelde weigeringen. De vier
   zinnen in `src/shared/aitoestemming` (`ZONDER_TOESTEMMING`, `TOESTEMMING_NODIG`, `ANTWOORD_ONLEESBAAR`,
   `ONBEKENDE_SOORT`) zijn nu codes (`weigering.*`), en `BUDGET_OP` is er een vijfde bij. `doelcoach` schreef het budget
   per taal weg na een profiellezing; dat is nu één code en de lezing is weg. De app vertaalt met `aiFoutmelding()` in
   `src/modules/ai`. **Alles wat geen code is**, ook een technische reden bij een time-out, wordt één eigen zin
   (`aifout.vastgelopen`). De technische reden blijft in de kolom staan voor wie zoekt.
   - De tipzinnen (`TIP_ZONDER_NEE`, `TIP_STAAT_UIT`) zijn zinnen gebleven: geen scherm toont ze.
   - `coach.vastgelopen` en `weekcoach.vastgelopen` zijn weg; ze hadden geen aanroeper meer.
   - ⚠️ **Volgorde bij het uitrollen: eerst de webapp, dan `doelcoach`.** Gaat de functie eerst, dan toont een oude app de
     code zelf (`weigering.budget_op`) als foutmelding. Gaat de app eerst, dan toont hij bij een weigering van de oude functie
     de algemene zin in plaats van de Nederlandse weigerzin. Dat is het kleinere kwaad. Er is geen migratie bij.
2. **Punt 5: de subkop valt smal weg voor elk onderdeel.** De dubbele titel kwam uit één plek (`Paneel` in
   `Instellingenscherm.tsx`), dus de reparatie geldt voor alle acht onderdelen en niet alleen voor de twee die het issue
   noemt. Breed blijft de subkop: daar is de schermtitel "Profiel".
3. **Punt 9: `telTekens()` in plaats van `.length`.** De oude grens telde UTF-16-eenheden, dus twee emoji gingen erdoor.
   Nu telt hij codepunten, zoals de opdracht en `CLAUDE.md` vragen. De reden onder de knop is één regel, de bovenste stap
   die ontbreekt, in de volgorde van het scherm.
4. **Punt 13: de vaste kolom staat er alleen zolang de emoji aan staan.** Staan ze uit, dan heeft geen kaart een emoji en is
   er niets uit te lijnen. Breedte 32 bij een emoji van 24.
5. **Punt 14: `data` is `undefined` zolang Vandaag laadt.** `useWeek()` begint met een lege lijst, en `AsyncView` toont de
   laadstaat alleen zonder gegevens. De reparatie zit in `KaartenLijst` en niet in `useWeek()`, want die lege lijst gaat ook
   naar zeven andere hooks.

## De punten 22 tot en met 28: de toegankelijkheidsronde

Orchestrator B voegde ze om 22:19 UTC als reactie aan het issue toe. Dat was vóór de eerste versie van de PR, en de
bouwsessie las die reactie pas na het openen ervan. Ze zitten in dezelfde PR, als tweede commit.

6. **Eén plek voor de kleurkeuze: `src/shared/theme/tekstkleuren.ts`.** Elk component vraagt zijn kleur aan een functie
   (`voorbeeldtekstKleur`, `accentTekstKleur`, `risicolabelKleur`, `legeDagRand`). Zo toetst `tekstkleuren.test.ts`
   het contrast van de kleur die het scherm werkelijk gebruikt, in alle veertien paletten. De gevaarknop staat al in
   `knop.ts`. Dat de componenten die functies ook aanroepen, toetst `tests/render/tekstkleuren-qs8-1061.test.ts`.
   - ⚠️ `exports:controle` vangt een component dat terugvalt op `grey` níet. Gemeten: met `c.grey` terug in
     `Field.tsx` bleef hij groen. Vandaar de render-test.
   - ⚠️ De render-test van het menulabel moest in B licht. Onder de `UiterlijkProvider` is het B donker, en daar zijn
     `knop` en `accent` gelijk. De eerste versie bleef groen op de mutatie, en dat zag ik pas bij de ijking.
7. **Punt 24:** alleen de rustvulling verandert, van transparant naar `panelDark`. Hover (rood op 12%) blijft zoals hij
   was; dat staat niet op de lijst.
8. **Punt 26:** `meta` is opmaak en geen tekst, dus `Regel` kan de meta niet zelf voorlezen. Hij krijgt de prop
   `metaLabel`, en `regelLabel()` voegt titel, omschrijving en `metaLabel` samen. De stip is voor hulpmiddelen
   verborgen, dus de stand moet in `metaLabel` staan. Er is vandaag één tikbare regel: het doel op het tabblad Doelen.
   Die geeft gebied, risicostand, streefdatum en weken afgerond mee, in de volgorde van het scherm.

| Mutatie (punten 22 tot en met 28) | Rood |
|---|---|
| `voorbeeldtekstKleur` → `grey` | `tekstkleuren`: punt 22, alle paletten |
| `Field` gebruikt `c.grey` in plaats van de functie | render: punt 22 |
| `accentTekstKleur` → `accent` | `tekstkleuren`: punt 23, B licht |
| eyebrow / menulabel gebruiken `c.accent` | render: punt 23, eyebrow / menulabel |
| gevaarknop weer transparant | `tekstkleuren` en render: punt 24 |
| `risicolabelKleur` → `grey` / label weer in de toonkleur | `tekstkleuren` / render: punt 25 |
| `regelLabel` niet gebruikt, label weer alleen de titel | render: punt 26 |
| de oude, lange voorbeeldtekst terug | catalogus: punt 27 |
| `legeDagRand` → `border` / weekstrook weer `border` | `tekstkleuren` / render: punt 28 |

## De aanvulling: vier dingen die eerst buiten de lijst vielen

Orchestrator B vroeg om 23:14 UTC om de vier bevindingen van hieronder in dezelfde PR mee te nemen. Het zijn
evidente fouten van dezelfde soort. Drie zijn gebouwd:

- **De ISO-datums in je eigen uitstelverzoek** (`/doel/[id]`). Die gaan nu door `toonDatum()`. Het register `NOG_KAAL`
  in `tests/beloftes/geen-ruwe-datum-in-tekst.test.ts` is leeg.
- **"daily notes" in het Engels.** Bij het bouwen bleek er een tweede: `voltooiing.dagzet_laden`. Beide heten nu
  Daily Moves, en de catalogustest weigert de term overal.
- **De pijl bij "Volgende".** `arrow-right`, het spiegelbeeld van `arrow-left` bij "Vorige" ernaast. Dat paar is de
  reden voor deze pijl, en geen keuze voor een nieuw pictogram.

⚠️ **De dubbele kop bij Installeren is niet gebouwd.** Er is geen reparatie zonder keuze: `Sectie` vraagt een kop,
en de uitleg hangt als i aan die kop. Weghalen verandert de indeling, en een andere kop is een nieuwe tekst. Dat
laat ik aan Quinten.

| Mutatie (aanvulling) | Rood |
|---|---|
| `oud: verzoek.old_date` terug | `geen-ruwe-datum-in-tekst` |
| "daily notes" terug, in de uitleg of bij het laden | catalogus: de aanvulling |
| `chevron-down` terug bij "Volgende" | `beoordelen-bladert-zijwaarts` |

## Wat er gezien is en niet gebouwd

Elk van deze is dezelfde soort fout als een punt op de lijst, maar staat er niet op. Ze zijn gemeld in het verslag en niet
gerepareerd.

- **`tellers.label_vangnet`** (punt 1) had het enkelvoud al: `label_vangnet_een`. Niets te doen.
- **`weekafsluiting.v1.uit_dagzetten_uitleg`** zegt in het Engels nog "Your daily notes" onder de knop "Copy from my Daily
  Moves" (punt 17).
- **`/doel/[id]`** toont je eigen uitstelverzoek nog met ISO-datums (`deadline.verzoek_uitleg`, zelfde fout als punt 3). Het
  staat in het register `NOG_KAAL` van `tests/beloftes/geen-ruwe-datum-in-tekst.test.ts`, dat alleen mag krimpen.
- **Installeren** heeft smal nog twee keer "App installeren": de schermtitel en de kaartkop `installeren.titel` (punt 5).
- **/beoordelen**: de knop heet nu "Volgende", maar zijn pictogram is nog een pijl omlaag (punt 11). Dat is een
  opmaakkeuze.

## IJking

Met de hand, 23-12-2026: per grendel één mutatie in de bron, daarna de nieuwe en de gewijzigde testbestanden. "Ervoor" was
groen. Per mutatie viel precies de test van dat punt om.

| Mutatie | Rood |
|---|---|
| P1 Tellers zonder `_een` | `vandaag-laden-en-vangnet`: 1 weekpas |
| P2 Dagzet `{zet.local_date}` | `geen-ruwe-datum-in-tekst`: de schermen |
| P3 `oud: verzoek.old_date` | `geen-ruwe-datum-in-tekst`: de schermen |
| P4, P6, P7, P11, P15 tot en met P21: oude tekst terug | `expertronde-qs8-1061`: het geval van dat punt, en alleen dat |
| P5a subkop ook smal | `instellingenpanelen`: smal, 7 onderdelen |
| P5b subkop nooit | `instellingenpanelen`: breed, 7 onderdelen |
| P8a plan toont `job.error ?? …` | `ai-fout-gaat-niet-kaal-het-scherm-op` |
| P8b `aiFoutmelding()` geeft de kolom door | `foutmelding`: 3 gevallen (technisch, oude zin, lege string) |
| P8c budget weer als zin | `doelcoach-budget`: 3 talen |
| P9 geen reden onder de knop | `doelplan-zegt-waarom`: de volgorde |
| P9b `.length` in plaats van `telTekens()` | `plan-ontbreekt`: codepunten |
| P10 `optioneel` terug | `doelplan-zegt-waarom`: geen wisknop |
| P12 "Overslaan" altijd | `onboarding-laatste-stap` |
| P13 kolom alleen bij een emoji | `prestatiekolom`: emoji aan |
| P14 `data={v.weekdoelen}` | `vandaag-laden-en-vangnet`: laadstaat |

⚠️ **P10 bleef de eerste keer groen.** De test keek naar de wisknop nadat het kalenderpaneel na de keuze dicht was gegaan, en
de knop staat ín dat paneel. Hij opent het paneel nu opnieuw en toetst eerst dat het open is. Daarna werd P10 rood.

## Wat aanname is

- Dat de web-export representatief is voor de afdrukken: iOS en Android zijn niet bekeken.
- Dat er na de uitrol van de webapp geen oude `doelcoach` meer weigert met een Nederlandse zin die iemand nodig had. Die
  zinnen staan nu in de catalogus, in beide talen.
