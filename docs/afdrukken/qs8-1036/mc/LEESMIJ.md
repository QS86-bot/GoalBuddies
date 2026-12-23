# Afdrukken QS8-1036, MC: de samenvatting van de vragenlijst wijzigen zonder terug te springen

Gemaakt op 23-12-2026 in Chromium via react-native-web, 390 px breed, schaal 2. Stijl C is de kleurvariant `baai`.
Echte componenten: `Samenvatting` (voor), `Keuzelijst`, `Field`, `Card`, `Sectie` en de vraag `Focus`. De
meerkeuzelijst met vinkjes van V1(a) is in dit harnas nog een proef in de vorm van `Keuzelijst`. Pictogrammen (pijltje,
de i van de toelichting) zijn in het harnas leeg; de vorm eromheen is echt. Het harnas staat niet in de repo.

Bestandsnaam: `<variant>-<B|C-baai>-<donker|licht>-390.png`.

| variant | wat je ziet |
|---|---|
| `voor` | zoals `main` het vandaag tekent: elk antwoord is een knop naar zijn eigen vraag |
| `na` | het voorstel dicht: elk antwoord is een uitklapveld |
| `v1a` | focus open als uitklaplijst met vinkjes en de drie groepskopjes |
| `v1b` | focus open met de knoppen van de vraag zelf, in de kaart |
| `v2a` | gevoel open; de eigen tekst staat altijd als veld eronder, met teller |
| `v2b` | gevoel open met "In mijn eigen woorden" als laatste optie; alleen dan verschijnt het veld |
| `v3a` | held open als uitklaplijst met de zes helden |
| `v3b` | held blijft een knop naar de vier heldenvragen |

Teksten in deze proef die nog geen sleutel hebben ("In mijn eigen woorden", de nieuwe uitleg onder de kop) zijn
voorlopig en krijgen bij de bouw een NL- en EN-sleutel.
