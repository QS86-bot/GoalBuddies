# Afdrukken van het profiel van een groepsgenoot na 0436 (QS8-1052, vervolg op QS8-960)

Gemaakt op 23-12-2026 met de webexport op 390 px, schaal 2, in Chromium. Stijl B, en stijl C in de variant `baai`, elk licht
en donker. Er draait een nagebootste Supabase achter. ⚠️ **De app verandert in dit issue niet; alleen het antwoord van
`profiel_doelen_van_lid()` verandert.** De rijen hieronder zijn het antwoord dat de RPC op de lokale stack gaf voor die
stand. Dat is gemeten in `tests/rls/gezondheidsdoel-onbevestigd-dicht.test.ts`. Voor deze afdrukken is dat antwoord nagebootst.
Sanne heeft drie doelen. Eén daarvan is een gezondheidsdoel: "Stoppen met roken".

| bestand | stand | wat de RPC geeft |
|---|---|---|
| `1-ja-bevestigd-beschermde-groep-*` | Sanne zei ja, en het gezondheidsdoel is bevestigd voor een beschermde groep | drie doelen en hun weken |
| `2-ja-bevestigd-open-groep-*` | hetzelfde, in een open groep | hetzelfde: de stand van de groep telt niet mee (V7) |
| `3-ja-gezondheidsdoel-onbevestigd-*` | Sanne zei ja, en het gezondheidsdoel wacht op een bevestiging | geen enkel doel en geen enkele week (besluit Quinten 23-12-2026 (1), zoals de weken in 0373) |
| `4-zonder-ja-gezondheidsdoel-onbevestigd-*` | Sanne zei geen ja, en het gezondheidsdoel is niet bevestigd | geen enkel doel; de weken staan er zonder ja toch niet. Het gezondheidsdoel staat voor deze groep ook niet in `goals` (0436) |
| `5-zonder-ja-bevestigd-*` | Sanne zei geen ja, en het gezondheidsdoel is bevestigd | drie doelen, zonder weken (weken alleen met een ja, 0373) |
| `6-ja-doel-onbeantwoord-*` | Sanne zei ja, en één doel heeft de gevoeligheidsvraag nooit beantwoord (en geen doel is gevoelig) | drie doelen en hun weken: een onbeantwoord doel telt niet mee (besluit 1). Vóór 0436 was het profiel hier zonder weken |

Vóór 0436 stond bij stand 3 en 4 de titel "Stoppen met roken" er nog. Zie de afdrukken van B187:
https://claude.ai/artifact/7nsotqxZd7EbdbptpxN1Fu

⚠️ Bij stand 3 en 4 staat de lege tekst "Doelen die in een groep staan die jullie delen, komen hier." Die zegt niet waarom het
profiel leeg is, en dat is zo bedoeld (0373: nul rijen zegt niet waarom). Het gezondheidsdoel staat voor deze groep ook niet
in `goals`, de koppeling of het groepsoverzicht (0436), dus er is niets naast te leggen.
