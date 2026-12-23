# Afdrukken van de sjablonenbibliotheek — QS8-934

Gemaakt op 22-12-2026 van tak `quintenstrijdonk/qs8-934-sjablonenbibliotheek-kant-en-klare`. Breedte 390 en 1280 px, schaal 1, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | toestand |
|---|---|
| `sjablonen-lijst-B-<modus>-<breedte>.png` | Alle twaalf sjablonen, zoekveld leeg |
| `sjablonen-zoek-…` | Zoekterm "Fiets" (hoofdletter; vindt niets, dus de lege staat) |
| `sjablonen-zoek-woord-…` | Zoekterm "boek maand" (twee woorden, willekeurige volgorde): vindt "Een boek per maand" |
| `sjablonen-leeg-…` | Zoekterm zonder treffer: lege staat met twee uitwegen |

Samen 16 afdrukken.

## Wat dit is en niet is

Het **echte** scherm `app/doel/sjablonen.tsx` met de echte `Screen`, `Regel`, `Pictogramknop`, `Field` en `EmptyState`. Nagemaakt in het harnas: de sessie en het profiel, expo-router, en `pasPlanToe()` (een tik doet hier niets). Pictogrammen zijn een vervangend pad (`play`, `magnify`, `plus`, `arrow-left`) of een vierkantje; het vierkantje onder het zoekveld is de microfoonknop van `Field` en geen onderdeel van dit scherm. De taakbalk en de brede zijbalk zijn die van `Screen`.

## Wat te zien is

- Eén regel per sjabloon: titel, omschrijving, gebied, vloer, plafond en de streefdatum die bij een tik gekozen wordt. De startknop is een symbool (`play`) met een label per sjabloon voor schermlezers.
- De streefdatum staat zichtbaar vóór de tik, want er is geen bevestigstap.

## Aannames (niet besloten, wel zichtbaar voor Quinten om te beoordelen)

- Eén tik maakt het doel direct, zonder bevestiging; de streefdatum is vandaag plus 42 tot 120 dagen.
- De meta-regels (gebied, vloer, plafond, streefdatum) staan als gewone bijschriften onder elkaar. Een compactere vorm kan als dit te druk leest.
- Wat het niet laat zien: de laadtoestand van de startknop en de foutmelding na een mislukte start (die staan onder test in `tests/render/sjablonen-naad.test.ts`).
