# Een gezondheidsdoel zonder bevestiging is voor de groep onzichtbaar

**Datum:** 23-12-2026 · **Issue:** QS8-1052 (vervolg op QS8-960) · **Migratie:** 0436 (voorlopig nummer, batch ronde 3)
· **Besluit:** Quinten, 23-12-2026, via Orchestrator B, op QS8-960 (domeinregel 7)

## Wat er besloten is

`goals_select` toont een groepsgenoot de titel van een gezondheidsdoel pas als het delen voor die groep bevestigd is.
Elke lezer van doeltitels wordt nagelopen. De database dwingt het af, niet alleen het profiel.

## Waarom het nodig was

📏 Gemeten op de lokale stack in de security-review van QS8-1052 (bevinding M1).

- De trigger `goal_group_links_gevoelig_bewaakt` (0368) weigert een gezondheidsdoel aan een groep te koppelen zonder
  bevestiging. Maar hij vuurt alleen bij het koppelen.
- Zet een lid een al gekoppeld doel van "nee" naar "ja", dan hangt er een gezondheidsdoel in de groep zonder
  bevestiging.
- Daarna gaven `goals_select`, `group_overview()`, `openstaande_beoordelingen()` en `invite_preview()` de titel nog aan
  de groep, en `weekly_goals_select` en `milestones_select` de weken en mijlpalen.

Een eerste versie van QS8-1052 sloot alleen het profiel. Daar lekte het in twee richtingen:

- **K1:** de functie werd `security definer` en verloor daarmee het aandeel-slot.
- **K2:** het verschil tussen de tabel en het profiel wees precies het gezondheidsdoel aan.

Beide verdwijnen als de tabel dichtgaat.

## Het profiel (besluit 1, 23-12-2026)

Quinten besliste daarnaast:

- Het profiel wordt alleen leeg bij een gevoelig gemarkeerd doel zonder bevestiging.
- Een onbeantwoord doel telt niet mee.

Dat geldt voor de doelen (`profiel_doelen_van_lid()`) en de weken (`profiel_weekdoelen_van_lid()`, 0373). Die laatste
was tot nu toe ook bij een onbeantwoord doel leeg.

Leeg zegt "er wacht een gezondheidsdoel", en dat zeiden de weken van 0373 al (V7). Daarmee komt er geen nieuw orakel
bij. Het orakel van K2 komt ook niet terug:

- Bij een onbeantwoord doel verbergt niets nog iets.
- Bij een gezondheidsdoel geven de tabel, de koppeling en het overzicht het doel ook niet.

`profiel_doelen_van_lid()` blijft een invoker. De toets loopt via `lid_heeft_onbevestigd_gezondheidsdoel()`, en die
geeft `false` aan wie het profiel niet mag zien.

## Wat er gebouwd is: een rijbeperking

RLS beperkt geen kolommen. De drie vormen die er zijn:

| vorm | gevolg | gekozen |
|---|---|---|
| **rijbeperking** in de gedeelde leeshelpers | het doel bestaat voor die groepsgenoot niet: titel, weken, mijlpalen, voltooiingen, reeksen en profiel gaan tegelijk dicht | ja |
| view met een kolomlijst zonder `title` | elk scherm dat andermans doel leest moet om, en de weken en mijlpalen blijven open; een weektitel zegt evenveel als de doeltitel | nee |
| kolomgrant op `goals.title` | geldt ook voor de eigenaar, dus elke eigen lijst moet via een RPC | nee |

De rijbeperking zit op dezelfde plek en in dezelfde vorm als het aandeel-slot van QS8-661:

- `doel_wacht_op_bevestiging(goal, group)` is een nieuwe DEFINER-helper. Hij is niet aanroepbaar voor
  `authenticated`, want anders kan iedereen per doel-id peilen of een doel gevoelig is.
- De helper staat als regel in drie leeshelpers: `shares_group_with_goal()`, `deelt_open_groep_met_doel()` en
  `aandeel_wacht_op_teamgenoot()`.
- `invite_preview()` leest `goals` zelf en kreeg dezelfde regel.

Elke policy en elke definer die via die helpers loopt, erft de grendel. `profiel_doelen_van_lid()` blijft daardoor de
invoker van 0308.

### Per groep

De bevestiging geldt per groep:

- Bevestigd voor H en niet voor G: een lid van H ziet het doel, een lid van alleen G niet.
- Een lid van G én H ziet het via H. Het lid heeft het met hem gedeeld.

### Alleen "ja"

Een doel zonder antwoord (van vóór 0367) blijft open. Het dichtzetten zou elk oud gedeeld doel uit elke groep halen, en
een onbeantwoord doel is geen gezondheidsdoel. Dit is de conservatieve lezing van het besluit, dat over "een
gezondheidsdoel" gaat.

⚠️ Het profiel is strenger dan de tabel: het is helemaal leeg zolang er een gezondheidsdoel wacht (besluit 1 hierboven).

## Wat de security-review erbij vond

De eerste versie sloot alleen het doel zelf, en dat was niet genoeg:

- **H1, kritiek.** `goal_group_links_select` liet de koppeling staan. Een goal_id met een koppeling en zonder doelrij is
  in een gewone groep altijd een gezondheidsdoel zonder bevestiging. Dat is een orakel met één verzoek. De koppeling
  volgt nu het doel, via `koppeling_leesbaar()`. Die functie is aanroepbaar voor `authenticated` en geeft precies wat
  de rij zelf zegt: lid, de koppeling bestaat, en het doel is van jou of wacht niet.
- **M1.** Een groepsgenoot kon een uitstelverzoek goedkeuren voor een doel dat hij niet zag, en daarmee een straf
  vooruit schuiven (domeinregel 11: het akkoord mag niet blind zijn).
  - `vraag_deadline_verschuiving()` weigert nu met `bevestiging_nodig`.
  - `beslis_deadline_verzoek()` antwoordt `not_found`.
  - De groep leest het verzoek alleen zolang ze de koppeling leest. Gevolg: na ontkoppelen ziet de groep een oud verzoek
    niet meer.
- **M2.** Een nieuwe titel wist de bevestigingen en laat het "ja" staan. Dat is de tweede route naar deze toestand, en
  ook die is getoetst.
- **M3.** `completion_pending` kwam in een groep die het doel niet zag. Niemand daar kon er iets mee. Zo'n groep wordt
  nu overgeslagen.

## De lezers, nagelopen

Nagelopen in `pg_proc`, de views en de Edge Functions, niet in de migratiebestanden. De volledige lijst staat in de kop
van 0436. Kort samengevat:

- **Via RLS:** `goals`, `weekly_goals`, `milestones`, `completions`, `completion_approval_rules` en `goal_events`, plus de
  invoker-RPC's `group_overview()`, `openstaande_beoordelingen()` en `profiel_doelen_van_lid()`.
- **Via een helper:** `group_visible_streaks` en `zichtbare_reeksen_van_groep()`.
- **Eigen lezing:** `invite_preview()`, aangevuld.
- **Zonder doeltitel:**
  - De Ketting, het klassement, XP, applaus, porren, `groep_deze_week()` en `groep_pauzes()`.
  - Systeemberichten: een allowlist zonder titel.
  - Pushteksten: vaste zinnen.
  - De koppelbare doelen zijn je eigen doelen.

## Wat het kost

- **Een week op `pending` van zo'n doel ziet de groep niet.**
  - Ze wacht tot het lid bevestigt of het antwoord terugzet.
  - Bij een weekbelofte telt `pending` als gehouden (domeinregel 11, pad 1), dus het lid betaalt er niet voor.
  - De zevendagenregel grijpt niet in.
  - Dit staat als rij in `docs/ENGINEER-REVIEW.md`.
- **De groep ziet het doel verdwijnen** op het moment van "ja", en kende de titel al. Wie op dat moment kijkt, kan raden
  waarom. Achteraf is het niet meer af te lezen: de koppeling en het uitstelverzoek verdwijnen mee, zodat het eruitziet
  als een ontkoppeld doel.
- **Wat buiten de database staat, blijft staan:** wat de groep eerder zag, of wat in een eigen bericht staat.

## Getoetst

`tests/rls/gezondheidsdoel-onbevestigd-dicht.test.ts`, met JWT's: must-deny en must-allow per lezer, per groep, en voor
onbeantwoord en "zeg ik liever niet". Elk van de vier grendels is met de hand gebroken en werd rood op de bedoelde test.
De ijking staat in de kop van het testbestand.

⚠️ De regel in `aandeel_wacht_op_teamgenoot()` is niet geijkt: er is geen test met een gevoelig aandeel op `pending`.

## Tweede security-review (ronde 2)

Ook blokkerend. De bevindingen en wat ermee gebeurd is:

| | Bevinding | Gedaan |
|---|---|---|
| H-a | `straffen_bij_uitstelverzoek()` noemde het goal_id van het verborgen doel | regel erbij (blok 8), getoetst |
| H-b | `groep_deze_week()` en `groep_pauzes()` telden het verborgen doel mee | regel erbij in beide (blok 8); alleen de eerste getoetst |
| H-c | `lid_heeft_onbevestigd_gezondheidsdoel()` was aanroepbaar en zei ondubbelzinnig `true` | niet meer aanroepbaar; `profiel_doelen_van_lid()` wordt definer, met expliciet `shares_group_with_goal()` voor een ander |
| M-a | `meld_mijlpaal()` meldde een mijlpaal in een groep die het doel niet ziet | regel erbij (blok 8), getoetst |
| M-b | een open uitstelverzoek hield de straf tegen, en niemand kon het nog afwijzen | het verzoek vervalt (`withdrawn`) bij "ja" en bij een verdwenen bevestiging (blok 7), getoetst |
| M-c | het lege profiel reikte verder dan de weken | smaller: alleen een lopend doel in een niet-gearchiveerde groep. Wat blijft, staat hieronder |
| Laag | de tekst van een verschuldigde straf, `groep_teller()` | rijen in `docs/ENGINEER-REVIEW.md` |

⚠️ **Wat Quinten moet weten over het lege profiel (M-c).** Het profiel is leeg voor elke kijker, ook voor het lid
zelf, zodra er in een willekeurige groep een gezondheidsdoel wacht. Een lid van G ziet het profiel dus leeg worden
door een doel in H. Dat zegt alleen "er wacht ergens iets", hetzelfde als de lege weken van 0373, maar het geldt nu
ook buiten een groep met een ja. In een teamgroep kan bevestigen niet, dus daar blijft het profiel leeg tot het lid
ontkoppelt of het antwoord terugzet.

## De naad met 0435 (ronde 3)

0435 (QS8-1049) wist het antwoord "nee" zodra er bij een doel een mijlpaal bijkomt of verandert. Een gewoon doel is dan
onbeantwoord. De versie van 052aa089 telde een onbeantwoord doel mee voor het lege profiel, en daarmee maakte elke nieuwe
mijlpaal het hele profiel leeg. BATCH-R2 mat dat in ronde 3: vijf rode toetsen in `profiel-van-een-ander` en K1 in
`aandeel-dicht`.

Deze versie telt alleen een gezondheidsdoel zonder bevestiging, conform besluit (1). De naad is getoetst:

- een gewoon doel met "nee";
- een nieuwe mijlpaal, waarna het antwoord weg is;
- het profiel blijft gevuld, voor een groepsgenoot en voor het lid zelf.

`aandeel-dicht` hoeft daarvoor niet meer opnieuw te antwoorden. Met de onbeantwoord-tak terug in de toets (mutatie R)
worden de naadtest en K1 allebei rood.

## Security-review ronde 3: F1 en F2

**F1 (Middel).** Met de onbeantwoord-tak kon een groepsgenoot de gezondheidsvlag aflezen: een mijlpaal op een nee-doel
maakte het profiel leeg (0435 wist het nee), een mijlpaal op een bevestigd ja-doel niet. De tak is weg. Getoetst: een
mijlpaal op een ja-doel en een mijlpaal op een nee-doel geven exact hetzelfde profiel.

**F2 (Middel, na F1 Hoog).** De leeg-regel keek niet naar de kijker. Wie alleen in H zit, zag het profiel leeg worden
door een doel dat alleen in G hangt, terwijl `goals` hem de andere doelen nog toonde. De toets telt nu alleen een groep
die niet gearchiveerd is en waarin de kijker en het lid allebei lid zijn: dezelfde join als `shares_group_with_goal()`.
Getoetst met Cor, die alleen in H zit.

⚠️ **Wat F2 níet raakt: de weken (0373).** Daar telt de wachtend-regel nog elke groep waar het lid ja zei, voor elke
kijker. Dat is zo ontworpen ("wacht er één doel, dan staat er in geen enkele groep nog een week, voor welke kijker
ook", V7), en `tests/rls/profiel-weekdoelen.test.ts` legt het vast. Wie alleen in H zit, ziet dus nog steeds de weken
verdwijnen door een doel in G, maar niet meer de doelen. Of de weken dezelfde inperking moesten krijgen, is aan Quinten
voorgelegd.

**Besluit Quinten 23-12-2026 (V7, antwoord A):** ja. De weken tellen nu ook alleen een groep die kijker en lid allebei
delen, dezelfde join als de doelen. "Voor welke kijker ook" vervalt. Een gearchiveerde groep telt voor de weken wel mee
(0373: archiveren haalt de stop er niet af), en zoals altijd alleen een groep waar het lid ja zei. Getoetst met Cor
(alleen in K en H, niet in G) in `tests/rls/profiel-weekdoelen.test.ts`; de mutatie zonder de join (W) maakt die toets
rood.

## Security-review ronde 3, tweede deel: K1, M1, L1

**K1 (Kritiek).** De `todo`-tak van `weekly_goals_select` (0434) loopt via `mag_open_week_zien()` (0420), en die kende de
rijbeperking niet. In een open groep met een ja op "meer laten zien" las een groepsgenoot de weektitel van een
gezondheidsdoel zonder bevestiging, en aan een week zonder doelrij en zonder koppeling zag hij dat het er een was. Eén
regel erbij (blok 9), getoetst en geijkt. ⚠️ **Productie draait 0420 al:** tot 0436 uitrolt, staat dit daar open voor
elk gekoppeld doel dat van nee naar ja ging.

**M1 (Middel).** `geef_applaus()` gaf `ok` op een voltooiing van een verborgen doel, en `not_found` na ontkoppelen. Nu
`not_found` in beide gevallen, getoetst.

**L1 (Laag).** `groep_teller()` en de uitslag van `groepsuitdaging()` telden een verborgen doel mee. De teller daalt nu
zoals bij ontkoppelen, dus de twee gevallen zien er hetzelfde uit. Een vastgelegde uitslag blijft staan. `groep_teller()`
is getoetst; `groepsuitdaging()` draagt dezelfde regel maar is niet geijkt.

⚠️ Dat de teller daalt, botst niet met "alleen optellen" (domeinregel 10): ontkoppelen deed dat al, en zonder de daling
was het verschil met ontkoppelen het orakel.

## Vervolgreview ronde 3: M-1, L-a en L-b

**M-1 (Middel).** `bevestig_week_zelf()` (0387) boekte de punten van een zelf bevestigde week op de enige gekoppelde
groep, ook als die groep het doel niet ziet. Het klassement steeg dan zonder zichtbare week, en dat wees een
gezondheidsdoel aan. Nu telt alleen een koppeling die de groep ziet (blok 10), getoetst en geijkt (X). Zo boekt het
precies wat een groepsgenoot verwacht van wat hij ziet. ⚠️ Een geboekte rij blijft staan: komt de bevestiging later,
dan verschuift er niets terug.

**L-a (Laag).** `seizoensrecap_cijfers()` (0112) telt een verborgen doel niet meer mee. Dezelfde regel als
`groep_teller()`; niet geijkt.

**L-b, besluit voor Quinten.** `zet_groepsgoedkeuring()` weigert met `straf_loopt` ook om een straf op een verborgen
doel. Een beheerder van een groep waarin het lid geen zichtbaar doel heeft, krijgt die reden dan wel, en bij een
ontkoppeld doel niet: dat verraadt een verborgen doel, in een groep van twee ook van wie. Het is een uitbreiding van het
lek dat Quinten op 22-12 bewust accepteerde (domeinregel 11, derde verruiming). Een filter erbij zou de garantie breken
dat een straf nooit aan een doel in een groep zonder goedkeuring hangt. Niet gebouwd. 📏 Gemeten in de laatste review: `straf_loopt` bij een verborgen doel, `ok` bij ontkoppeld.

**Besluit Quinten 23-12-2026 (L-b, antwoord A): zo laten.** Het is een benoemde uitzondering, rij 87 in 002.
