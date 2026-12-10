# Afdrukken van een organisatie archiveren — QS8-880

Gemaakt op 10-12-2026 van tak `quintenstrijdonk/qs8-880-een-organisatie-archiveren-besluit`. Elke toestand staat erin op 390 en 1280 px, licht en donker. Gemaakt in Chromium, schaal 2, en teruggebracht tot 128 kleuren. De mock-up (https://claude.ai/artifact/3F7Cx84fm7L9C2h58ZB2nv) is op 10-12-2026 goedgekeurd door Quinten; bij V1–V5 koos hij telkens A.

| bestand | toestand | wat er gerenderd is |
|---|---|---|
| `1-beheerder-blok-*` | Je bent beheerder. Onderaan staat het blok *Organisatie archiveren*, boven *Organisatie verlaten*. | het echte scherm `app/organisatie/[id].tsx` |
| `2-bevestiging-*` | Je tikt op *Deze organisatie archiveren* en ziet de bevestiging met de gevolgen. | idem |
| `3-geweigerd-*` | De server weigert (`niet_toegestaan`, bijvoorbeeld bij een oud scherm). De zin komt uit de catalogus. | idem |
| `4-laatste-beheerder-verlaten-*` | Je bent de enige beheerder en kiest *Organisatie verlaten*. De weigering noemt archiveren nu als tweede uitweg. | idem |
| `5-lid-ziet-geen-blok-*` | Je bent lid: geen blok, geen code, geen *Team aanmaken*. | idem |
| `6-profiel-na-archiveren-*` | Na afloop kom je op het profiel. De kaart *Organisaties* toont één algemene zin, en de organisatie staat er niet meer in. | het echte scherm `app/(tabs)/profiel.tsx` |
| `7-teamchat-systeembericht-*` | Het systeembericht in een gearchiveerd team, met de archiefzin erboven. De beheerder is geen lid van het team, dus de naam is niet leesbaar en er staat "Een beheerder" (securityreview M2). | **niet het hele groepsscherm**: de echte `ChatRegel` en de echte `systeemberichtTekst()` in een `Screen` |
| `8-los-aandeel-*` | De melding op het doelscherm bij een los aandeel. Op het echte scherm staat de kaart *Gedeeld met* eronder. | **niet het hele doelscherm**: het echte `LosAandeel` in een `Screen` |

**Hoe het gemaakt is.** Via react-native-web, op de manier van `tests/browser/bundel.ts`. Nagemaakt zijn alleen:
- de Supabase-client;
- de router;
- `useSession` en `useProfiel`;
- de native expo-pakketten.

`api.ts`, `archiveren.ts` en de catalogus zijn de echte. De pictogrammen zijn een lege stub, dus de knoppen met drie puntjes zijn leeg. Het harnas zelf is niet gecommit: het levert afdrukken voor een review en geen test. Wat de afdrukken tonen, staat onder test in `tests/render/organisatie-archiveren-naad.test.ts` en `tests/rls/organisatie-archiveren.test.ts`. Op een echt toestel is het niet bekeken.

**Afwijkingen van de mock-up** (zie het beslisdocument):
- de knop is niet rood, want `Button` heeft geen gevaarvariant;
- de profielzin noemt de organisatie niet;
- de losse-aandeelmelding heeft geen eigen knop.
