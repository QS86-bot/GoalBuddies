# Na de tweede merge van main (QS8-920)

Gemaakt op 23-12-2026. Links staat de tak vóór deze merge (`bb5498d3`), rechts dezelfde tak met `main` @ `aed338a5` erin
(`076dd4b`). Die `main` bracht #1042 (één hoekradius, `vorm.hoek`) en #1046 (`Knoppenrij`). Breedte 390, schaal 2, Chromium;
uiterlijk B en C-baai, donker en licht. Beide kanten zijn de echte webexport met een nagebootste Supabase erachter. De plaatjes
zijn tot 256 kleuren teruggebracht.

⚠️ **Dit zijn niet dezelfde gegevens als in `na-merge/`.** Dat afdrukscript is nooit gecommit en was niet terug te vinden. Deze
afdrukken komen uit een nieuw script op de manier van `tests/browser/nep-app.ts`, met minder gegevens: één doel met één mijlpaal,
één groep, en verder leeg. Het `groep`-scherm toont daardoor "Deze groep is er niet", en een open groepsoverzicht ontbreekt.
Links en rechts zijn wel met hetzelfde script en dezelfde gegevens gemaakt, dus het verschil tussen links en rechts komt van de
merge. Het script is ook nu niet gecommit.

## Verschil per scherm

Op alle 36 afdrukken is er beeldverschil. Niets ervan raakt de uitleg achter de i: de teksten en de plaats van de i zijn gelijk.

- **Alle schermen:** de hoeken van knoppen, velden, uitklaplijsten en de i-knop zijn de hoek van het blok (#1042). Op
  `profiel`, `statistiek`, `overzicht` en `groep` is dat het enige verschil.
- **vandaag:** 4 px korter door de hoek en de rij; verder gelijk.
- **doelnieuw en groepnieuw:** de microfoon staat links onder het veld in plaats van rechts op een eigen regel (#1046). Daardoor
  is het scherm 12 en 4 px korter.
- **doel en uitleg-open:** de knoppen van een mijlpaal hebben er een pijl omhoog en een pijl omlaag bij, en Verwijderen staat
  rechts in de rij. Bij Beloning staan de microfoon en het opslaan naast elkaar links (#1046). Het scherm is 45 px korter. De i
  van Adempauze en haar open uitleg zijn gelijk.

## Bij het oplossen van de conflicten

- **Weekafsluiting:** "Uit je Dagzetten overnemen" staat nu in de rij van het veld (#1046), en de uitleg daarbij staat achter een
  i. Niet afgedrukt.
- **Link van de groep (beheer):** de twee knoppen staan in een `Knoppenrij`, en de uitleg over sluiten staat achter een i. Niet
  afgedrukt.
