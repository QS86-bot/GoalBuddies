# Afdrukken van het klassement in Groepsbeheer — QS8-666 (deel 3a en 3b-2)

Gemaakt op 07-12-2026 van `main` @ `1d208dd`. Breedte 390 en 1280 px, schaal 1, Chromium, licht en donker (uiterlijk B,
weergave volgt het systeem). Dezelfde afdrukken op schaal 2 staan in https://claude.ai/artifact/XWkALubaNYDrfaiPvYBxxX.

Ze worden achteraf gemaakt omdat PR #790 (3a) beloofde dat de schermfoto's met 3c zouden komen. De afdrukken van 3c
(PR #845) tonen alleen het scherm Alle klassementen.

| bestand (`<nr>-<toestand>-<breedte>-<licht\|donker>.png`) | toestand |
|---|---|
| `1-beheer-uit-*` | Groepsbeheer, klassement uit, blad dicht |
| `2-beheer-uit-bevestiging-aanzetten-*` | na een tik op de schakelaar: `bevestiging.klassement_aanzetten` |
| `3-beheer-aan-*` | Groepsbeheer, klassement aan, blad dicht |
| `4-beheer-aan-bevestiging-uitzetten-*` | na een tik op de schakelaar: `bevestiging.klassement_uitzetten` |
| `5-L3-bevestiging-vindbaar-maken-*` | klassement aan, na *Maak deze groep vindbaar*: `bevestiging.groep_ontdekbaar_maken` met de L3-zin |
| `6-beheer-vindbaar-bevestiging-aanzetten-*` | vindbare groep, klassement uit: `bevestiging.klassement_aanzetten_vindbaar` |
| `7-uitnodigingskaart-*` | `KlassementUitnodiging` zoals een beheerder hem ziet op het groepsscherm |

Gerenderd met de echte componenten (`src/schermen/groep/KlassementSchakelaar.tsx`, `src/schermen/groep/OntdekKaart.tsx`,
`src/schermen/groep/KlassementUitnodiging.tsx`) in `Screen`, via een Expo-webexport met nepgegevens. Dat gebeurde in een
wegwerp-harnas buiten de repo, zonder database en zonder routewacht, en niet op een toestel. Groepsbeheer toont hier alleen
de twee kaarten van dit oppervlak. De kaart zichtbaarheid en de rest van het formulier staan er niet bij. Het harnas zelf is
niet gecommit: het zijn afdrukken voor een review en geen test. Wat ze tonen staat onder test in
`tests/beloftes/klassement-zet-redenen.test.ts` en `tests/beloftes/klassement-uitnodiging-keten.test.ts`.
