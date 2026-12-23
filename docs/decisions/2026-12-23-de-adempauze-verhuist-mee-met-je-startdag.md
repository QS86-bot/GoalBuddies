# De adempauze verhuist mee met je startdag (QS8-978, migratie 0392)

Besluit Quinten, 23-12-2026, via MC bij Orchestrator B: V1 (a), V2 (a), V3 (a).

## Het geval

`zet_week_startdag()` verhuisde het open weekdoel naar de nieuwe week en liet de adempauze staan.
`sluit_verstreken_weken_af()` zocht daarna een pauze over de nieuwe datum en vond er geen. De week werd `missed`,
kostte een minpunt en brak de reeks, terwijl de bevestiging beloofde dat punten en reeks niet veranderen.

Gemeten op een lokale stack, voor de reparatie: in 7 van de 10 combinaties (vijf soorten pauze, week eerder of
later) verloor een week haar pauze. Een pauze van een week viel altijd weg, ook als hij nog moest beginnen; dat
laatste stond niet in het issue.

## Besluit

1. Een lopende pauze verhuist mee, met evenveel weken. Weigeren is afgewezen: een begonnen pauze is niet te
   annuleren en kan 52 weken duren, dus dan zit je startdag tot een jaar vast.
2. Een geplande pauze verhuist ook mee.
3. De bevestiging krijgt: "Een adempauze die loopt of nog komt, verhuist mee en duurt evenveel weken."

## Hoe

- De verschuiving is `p_nieuwe_start - p_oude_start`, uit `shared/time`. SQL telt alleen in stappen van 7 vanaf
  `p_oude_start` en kent geen eigen weekgrens (correctheidsregel 7).
- **Op de oude datums blijft gedekt wat niet meeverhuist:** weken voor de lopende week (de rollover kan de vorige nog
  moeten sluiten), en open weekdoelen die op hun oude datum blijven staan (`pending`, `cancelled`, of al klaargezet
  voor volgende week). Dat geldt ook voor een weekdoel van voor de lopende week: na een eerdere wissel staat dat naast
  het raster van nu. Valt zo'n weekdoel al binnen de verhuisde pauze, dan komt er geen rest.
- Met een rest wordt een pauze dus twee rijen in `breathers`, en twee regels in de lijst op het doelscherm. `announced_at` gaat ongewijzigd mee; het scherm leidt er
  "Achteraf ingesteld" uit af. Zonder rest houdt de rij ook haar `id`.
- Heen en terug verzetten in dezelfde week geeft dezelfde weken terug.

⚠️ Sinds 0405 (QS8-1009) verhuist een open weekdoel dat al voor volgende week klaarstaat zelf mee, en houdt het dus geen
rest meer vast. Zie `docs/decisions/2026-12-23-een-klaargezet-weekdoel-verhuist-mee-met-je-startdag.md`.

## IJking

`tests/rls/weekstart-adempauze.test.ts` loopt elk geval door allebei de functies en vergelijkt met "dezelfde dag"
(geen wissel). Met de hand gebroken, een mutatie tegelijk, 34 toetsen:

| gebroken | rood |
|---|---|
| geen verhuizing | 15 |
| `user_id`-filter weg | 2 |
| rest voor voorbije weken weg | 2 |
| `cancelled` / `pending` / klaargezet weekdoel vergeten | 2 / 4 / 1 |
| meeverhuizend weekdoel telt als rest | 4 |
| rest kijkt pas vanaf de lopende week | 2 |
| toets "binnen de verhuisde pauze" weg | 1 |
| `announced_at` wordt nu | 4 |
| `on conflict do nothing` | 1 |
| nieuw `id` zonder rest | 2 |
| laatste week verhuist niet | 7 |
| filter op `ends_cycle >= p_oude_start` weg | 0 |
| dat filter en `continue when` samen weg | 2 |

Dat filter alleen is dus niet onder test: `continue when v_laatste < v_eerste` vangt een voorbije pauze ook. Het
filter staat er om die rijen niet te lezen en niet te vergrendelen.

## Security-review

Geen lek en geen manier om een misser te ontlopen. Een bevinding is gerepareerd voor de push: de rest keek alleen naar
weekdoelen vanaf de lopende week, zodat een ingediend weekdoel na een tweede wissel zijn pauze verloor. De toets daarop
was eerst rood in beide richtingen. Vier kleine punten (drie gelijktijdigheid, een opstapeling van rijen) staan in
`docs/ENGINEER-REVIEW.md`. Races zijn beredeneerd en niet gemeten.
