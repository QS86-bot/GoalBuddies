# Afdrukken van de drie fixes op deel a — QS8-1064

Gemaakt op 24-12-2026, voor het besluit van Quinten op QS8-1064 (reactie van 12:22 UTC): deel a is akkoord, op voorwaarde
dat drie punten opgelost worden. Hier staan alleen die drie punten.

- **Na:** tak `quintenstrijdonk/qs8-1064-expertronde-t3-visueel-systeem`, met de drie fixes.
- **Vóór:** de stand die Quinten beoordeelde (`5654e4b5`; `ad474779` veranderde niets aan het uiterlijk).

Breedte 390, schaal 2, Chromium, dezelfde nagebootste Supabase als de afdrukken in `docs/afdrukken/qs8-1064/`. De plaatjes
zijn tot 256 kleuren teruggebracht, dus meet er geen kleur op na. De kleurmetingen staan in de toetsen.

## Overzicht: elk blad links vóór, rechts na

**`1-dagzet.png`: de placeholder van de Dagzet.** Per rij B donker, B licht, C-baai donker en C-baai licht. Het veld groeit
nu mee, dus het voorbeeld loopt door op een tweede regel in plaats van afgekapt te worden. Dat geldt op elke breedte.

**`2-verloop.png`: Avondgloed en Koraal in donker.** De hoofdknop "Doel aanmaken". Avondgloed loopt van amber naar magenta.
Koraal liep van perzik naar koraal en loopt nu van rozewit naar koraal. De eerste tinten lagen op 8,4 van elkaar en nu op
19,1, met 10 als drempel. Een nieuwe toets houdt elke tint van elk accentverloop per modus op die drempel van elk ander.

**`3-knop-uit.png`: een uitgeschakelde gevulde knop in licht.** Per rij een uiterlijk, met drie kolommen:

1. uit, vóór;
2. uit, na;
3. dezelfde knop aan, ter vergelijking.

Uit is nu 75% dekking in plaats van 55%, zonder verloop. Tegen het paneel haalt de vulling in elk licht uiterlijk minstens
3,21:1; vóór was dat in B 2,24:1. De afstand tot de ingeschakelde vulling is minstens 11,5. Donker is niet veranderd.

De losse uitsneden staan ernaast als `[voor-]dagzet-…`, `[voor-]verloop-…` en `[voor-]knop-uit-…`, en de ingeschakelde knop
als `knop-aan-…`.
