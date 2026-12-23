# Instellingen is een menubestemming, geen tabblad (QS8-899)

Besluit van Quinten, 14-12-2026, onder EPIC QS8-896: Instellingen krijgt een eigen knop in het menu en staat niet meer als kaart op Profiel.

## Wat er gebouwd is

- `src/shared/ui/tabbladen.ts` kent nu `MENUGROEPEN` en `MENU_BESTEMMINGEN`. Het menu, het oplichten (`actiefTabblad`) en de kop van het ingeklapte menu (`kopSleutel`) lezen die lijst.
- Breed: Instellingen staat direct onder Profiel. Smal: het is het laatste item van het uitklapmenu. Op `/instellingen` en elke route eronder licht Instellingen op en Profiel niet.
- De kaart Instellingen is van `app/(tabs)/profiel.tsx` gehaald. Er is geen snelle link voor in de plaats gekomen: het menu staat op elk scherm, en een tweede ingang is precies het "dubbel" dat het issue niet wil.
- De stijl volgt de zijbalk van de Status Tracker (`index.css:1132-1185`): kolom `panelDark`, een tab met een linkerrand van 2 punten (accent als hij actief is), en groepskoppen van 11 punten in hoofdletters.

## Waarom een aparte lijst naast `TABBLADEN`

`TABBLADEN` betekent "de vijf routes in `app/(tabs)`". Vier toetsen leunen daarop (`paginakop-overal`, `tabblad-foutstaat`, `taakbalk-overal` en `schermingang:controle`). `/instellingen` woont in `app/instellingen/`. Het erbij zetten is de kleinste wijziging, maar het verschuift de betekenis van de lijst van "routes" naar "menu", en dan worden die toetsen rood of opgerekt. Wie de twee lijsten ooit samenvoegt, herziet eerst die vier.

## Wat `schermingang:controle` hier niet bewijst

`/instellingen` had al een ingang via `app/instellingen/[onderdeel].tsx` (die verwijst naar zijn eigen indexpagina). De controle blijft dus groen als het menu-item verdwijnt. De echte grendels zijn `tests/render/taakbalk-route.test.ts` (route, `tabbladen.ts`, `Taakbalk` en `aria-current` in het DOM) en `tests/beloftes/menu-instellingen.test.ts`.

## Afwijkingen van de Status Tracker, met reden

- **Tikvlak 44 punten blijft** (QS8-705). De Status Tracker komt met padding 7 op ongeveer 30. Verticaal gebruikt het menu `afstand.s` (8) onder `minHeight: 44`; een token voor 7 bestaat niet en is niet toegevoegd, omdat QS8-897 tegelijk aan `tokens.ts` werkt. Rechts is 14 (`space.sectie`), links 12 (`afstand.m`).
- **Letterafstand van de groepskop** (0.9) heeft geen token en staat in `Groepskop` (`Text.tsx`).
- **Tablabel blijft 15 punten** (de Status Tracker gebruikt 13).
- **De groepsnamen** zijn tekst voor de gebruiker. "Dagelijks" is door de bouwsessie gekozen. De groep met Profiel en Instellingen heet "Jij" (EN: "You"), besluit van Quinten op 14-12-2026; "Account" botste met het onderdeel Account in Instellingen.

## Niet gedaan, en bewust

- De terugknoppen van `/instellingen` en `/instellingen/[onderdeel]` wijzen nog naar `/profiel`. Dat past niet meer bij de nieuwe indeling; het vervolgissue QS8-905.
- `VragenlijstIngang` (QS8-817) stond "direct onder Instellingen". Dat ankerpunt is weg; de kaart staat nu direct onder de kaart Reeks, voor iedereen en zonder voorwaarde. De toets is daarop aangepast.
- `/prestaties`, `/statistiek`, `/meldingen` en `/organisatie/*` laten nog steeds niets oplichten.
- De stip voor een wachtende melding blijft alleen op Profiel.
