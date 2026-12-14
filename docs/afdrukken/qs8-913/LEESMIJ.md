# Afdrukken van deel 1 van QS8-913: bevestigteksten in `Sectie.hulp`, weekdoelen, organisatie, mensen

Gemaakt op 14-12-2026 van tak `quintenstrijdonk/qs8-913-inspringen-afmaken-overige-schermen`. Breedte 390 en 1280 px, schaal 1, Chromium, licht en donker, uiterlijk B, Nederlands.

| bestand | wat |
|---|---|
| `straf-B-<modus>-<breedte>.png` | de vier bevestigpanelen: deadlineverzoek, straf bevestigen, teamstraf, inzet afwikkelen |
| `organisatie-…` | Leden, Teams, Uitnodigingscode, Archiveren |
| `weekdoelen-…` | Weekcoach: mijlpaal, mislukt, voorstellen |
| `mensen-…` | Doelen en groepen op een profiel, als `Regel` |

Samen 16 afdrukken.

## ⚠️ Wat dit is en niet is

Dit zijn **geen schermafdrukken van de volledige schermen**. Ze zijn gemaakt met een klein Vite-harnas dat de échte `Sectie`, `Regel`, `Regellijst`, `Card`, `Body` en `Caption` en de échte teksten uit de catalogus rendert, in dezelfde samenstelling als het scherm, met nepdata. Een volledig scherm vraagt een sessie, Supabase en een router; die zijn hier niet gemeten. Het harnas is niet gecommit. Of een regel in het echte scherm precies zo valt, is dus een aanname.

## Wat ervan te zien is

- De uitleg bij een bevestiging staat op normale grootte (`Body`, niet gedempt) en springt mee in met de kop.
- Op organisatie staan de koppen ingesprongen en de teams als `Regel`.

## Wat afwijkt

- De leden en de code zelf springen niet mee: dat zijn inhoudsregels, zoals de regels in `Sectie`. De zin onder de code (`organisatie.code_uitleg`) staat in een kind van `Codeblok` en staat dus nog tegen de kaartrand; dat hoort bij een volgende stap.
- Op `weekdoelen-…` staat de eerste kaart (de mijlpaaltitel met `weekcoach.uitleg`) als `Sectie` afgebeeld. In de code is dat na de review teruggezet naar `Subheading` met `Body`, want een titel die de gebruiker zelf typt hoort niet in een `Sectiekop` (12 px, hoofdletters). De andere twee kaarten (mislukt, voorstellen) staan zoals afgedrukt.
