# Afdrukken van de vormtaal van de Status Tracker — QS8-897

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-897-vormtaal-afronding-randen-panelen` (werkmap op `38fabbdf`, met de aanpassing aan `Choice` erbij). Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker, uiterlijk B en C-baai, Nederlands.

| bestand | scherm |
|---|---|
| `vandaag-<uiterlijk>-<modus>-<breedte>.png` | Vandaag (`/`) |
| `doelen-…` | Doelen (`/doelen`) |
| `groep-…` | Groep (`/groep`) |
| `lijst-…` | Lijst (`/lijst`) |
| `profiel-…` | Profiel (`/profiel`) |

`<uiterlijk>` is `B` of `C-baai`, `<modus>` is `licht` of `donker`, `<breedte>` is `390` of `1280`. Samen 40 afdrukken.

## Hoe ze gemaakt zijn

Een echte web-export (`npx expo export --platform web`) met `EXPO_PUBLIC_SUPABASE_URL` op een nepadres, lokaal geserveerd, en Playwright erop. Elk verzoek naar het nepadres is afgevangen en kreeg nepdata. De sessie stond vooraf in `localStorage`. Het uiterlijk kwam uit een nagemaakte rij in `gebruikersvoorkeuren`, de weg die de app zelf leest. De klok stond op dinsdag 15-12-2026 om 14:00 (Europe/Amsterdam). React-native-web scrolt binnen een element; daarom is de viewport na het laden zo hoog gemaakt als de inhoud, zodat de hele pagina erop staat.

Het harnas zelf is niet gecommit: het zijn afdrukken voor een review en geen test.

## Wat er nagemaakt is

- een profiel ("Sanne", onboarding af, week begint op maandag);
- twee doelen met elk één weekdoel in de week van 14-12, en `goal_dashboard` met mijlpalen;
- twee buddy-groepen zonder organisatie;
- vier taken in de lijst, waarvan één afgevinkt.

Alle andere tabellen en RPC's gaven een lege lijst: reeksen, badges, punten, meldingen, beoordelingen en organisaties.

## Wat afwijkt

- **Groep:** de sectiekop (`Sectiekop`, nieuw in dit issue) staat er niet op. Hij verschijnt pas als je zowel privé- als werkgroepen hebt, en de nepdata heeft alleen privégroepen.
- **Het menu** (de taakbalk, en het menu bovenaan op 390) volgt de vormtaal nog niet: het is QS8-899 en valt buiten dit issue.
- **Vandaag:** de keuzeknoppen bij de Dagzet (`Choice`) volgen de knopnorm sinds de tweede ronde afdrukken: omlijnd, 12px, en de gekozen knop met een accentrand.
- **Doelen:** het brede omlijnde vlak met "•••" onder een doeltitel is `CategorieMerk`, dat dit issue niet raakt.
- **Lege staten:** er staat geen lege staat op deze vijf schermen, want elk scherm heeft nepdata.
