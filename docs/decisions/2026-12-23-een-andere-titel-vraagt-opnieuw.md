# Een andere titel vraagt de gezondheidsvraag opnieuw

**Datum:** 23-12-2026 · **Issue:** QS8-980 · **Migratie:** 0395 · **Besluit:** Quinten, 23-12-2026, via Orchestrator B (T1 t/m T8 en V1, telkens optie a; afdrukken 1 t/m 4 akkoord)

Iemand antwoordt "nee" op de gezondheidsvraag en maakt er daarna "Stoppen met drinken" van. Het "nee" ging over een
andere titel, maar gold door voor de groepskoppeling en het buddy zoeken.

## Wat er gebeurt

- Verandert de titel, dan wist de database "nee" of "liever niet". Het doel is dan niet beantwoord.
- *Doel bewerken* stelt de vraag direct onder de titel, met niets voorgeselecteerd. Bewaren kan pas na een keuze.
- Een "ja" blijft staan. Het is het strengste antwoord, en het laten vervallen zou een doel losser maken.
- Een bestaande koppeling blijft staan. Kies je "ja", dan zegt het scherm vóór het bewaren welke groepen de nieuwe titel zien,
  en daarna vraagt het doelscherm per groep of het zo mag blijven (QS8-977).
- De bevestiging per groep vervalt altijd, ook bij een "ja" dat blijft (V1): ze ging over de oude titel. Het scherm zegt dan vooraf
  welke groepen de nieuwe titel zien, en daarna vraagt het doelscherm het per groep.
- Hoofdletters en extra spaties tellen niet als een andere titel.

Niet gekozen: de vraag pas na het bewaren stellen (T1 b), ook de omschrijving meetellen (T3 b), een "ja" opnieuw vragen (T4 b),
het doel bij "ja" uit elke groep halen (T5 b) en het oude antwoord als "verlopen" bewaren (T6 b).

## Waarom de rij weggaat

"Geen rij is niet beantwoord" staat in 0367, en alles wat iets weigert leest het al zo: de trigger op `goal_group_links`,
`bevestig_delen()`, de matcher en `zoek_buddies_aan()`. Een vlag "verlopen" zou elk van die lezers moeten leren wat
verlopen is; wie er een vergeet, laat door. Bijkomend: er blijft geen gezondheidsgegeven staan dat niet meer geldt.

## Wat het niet vangt

- **Alleen de titel.** Wie de omschrijving of een mijlpaal verandert in iets over een verslaving, krijgt de vraag niet.
- **De groep ziet de nieuwe titel vóór de bevestiging per groep.** Het scherm zegt dat vooraf. Een oude versie van de app of een
  eigen API-aanroep zegt het niet.
- **De Doelcoach en de weekdoelen.** `doelcoach` leest het antwoord nergens, dus een tik daarop stuurt de nieuwe titel naar de AI.
  Dat bestond al en is QS8-974.
- **Een straf waarvan je eerder "zo houden" koos,** wordt na een nieuwe titel en een nieuw "ja" niet opnieuw gevraagd (0369).
- Wie in twee tabbladen tegelijk de titel verandert en "nee" bewaart, kan een "nee" op de nieuwe titel krijgen (gemeten door de
  security-review). Voor een bevestiging per groep geldt hetzelfde (beredeneerd): `bevestig_delen()` krijgt de titel niet mee.
- **Is het antwoord niet te lezen,** dan zegt *Doel bewerken* bij een "ja" niet vooraf welke groepen de nieuwe titel zien. De
  bevestiging vervalt wel, en het doelscherm vraagt het daarna.

## Ontkoppelen pakt nu eerst het doel

De titelwijziging houdt `goals` vast en wist dan de bevestiging. Ontkoppelen deed het andersom: de cascade wiste de bevestiging,
en `noteer_ontkoppeling()` raakte daarna `goals`. Dat gaf een deadlock (gevonden door de security-review, daarna gemeten). 0395 zet
bij ontkoppelen daarom eerst het doel vast.

## IJKING

Met de hand, 23-12-2026, elke mutatie apart en teruggezet. Vooraf en achteraf 13 van 13 (database) en 10 van 10 (scherm) groen.

| Mutatie | Rood |
|---|---|
| ook "ja" laten vervallen | "een ja blijft staan" |
| "liever niet" niet laten vervallen | "liever_niet vervalt" |
| de bevestiging per groep niet wissen, of alleen zonder "ja" | "een oude bevestiging voor een groep …" |
| ontkoppelen zonder `zet_doel_vast_bij_ontkoppelen()` | "botst niet met ontkoppelen …" (deadlock) |
| `for update` op het antwoord weg | "wacht op een bevestiging die nog loopt …" |
| scherm: geen groepenzin bij een "ja" dat blijft, of ook bij dezelfde titel | "zegt dat ook bij een ja dat blijft staan …" |
| geen trigger | vijf tests, waaronder "laat een koppeling wachten" |
| ruwe titelvergelijking, of geen `when` | "dezelfde titel, andere hoofdletters …" |
| `security invoker` | acht tests |
| `bewaak_gevoelige_koppeling()` (0368) zonder `for share` | "laat een koppeling wachten, en die weigert dan" |
| scherm: bewaren zonder keuze; "nee" voorgeselecteerd | "komt de vraag terug, met niets gekozen" |
| scherm: antwoord vóór de titel; antwoord niet bewaard | "bewaart eerst de titel en dan het nieuwe antwoord" |
| scherm: ook vragen bij "ja" | "vraagt niets bij antwoord ja" |
| scherm: leesfout werpt | "blijft het doel te bewerken" |
| scherm: groepenzin altijd | "zegt bij ja vóór het bewaren welke groepen …" |
| scherm: ruwe titelvergelijking | "vraagt niets bij antwoord nee en titel VAKER  afspreken" |
