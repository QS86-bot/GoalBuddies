# Afdrukken van "Meld deze zin" — QS8-1073

Gemaakt op 30-12-2026, tak `quintenstrijdonk/qs8-1073-een-ongewenste-zin-terug-bij-een` @ `d3438c90`. De vóór-kant is
`origin/main` @ `e7a123d4`. Breedte 390, schaal 2, Chromium; uiterlijk B en C-baai, donker en licht. De bestandsnaam is
`<stap>-<uiterlijk>-<weergave>.png`; `C` is C-baai.

| Bestanden | Wat erop staat |
|---|---|
| `1-voor-*` | vóór: de kaart "Je week is bevestigd" met de zin terug, zonder meldknop |
| `2-na-kaart-*` | na: dezelfde kaart met "Meld deze zin" onder de zin |
| `3-na-melden-*` | na: het meldpaneel open, met de uitleg van V1 ("Een beheerder van je groep leest deze zin.") |
| `4-na-gemeld-*` | na: na het versturen is de zin weg en staat de naam er nog, met "Ook blokkeren?" (V3) |

Gebruikt is de echte webexport (`npx expo export -p web`) met een nagebootste Supabase erachter: sessie, profiel, één
goedgekeurd weekdoel, `bevestigingen_van_mijn_weken()` met één bevestiging en een zin, en `meld_zin_terug()` met
`ok`. Na het melden geeft de nabootsing de zin niet meer terug, net als de database sinds 0452. De mensen, het doel en
de zin zijn verzonnen. De klok staat op woensdag 30-12-2026, en `reducedMotion` staat aan (anders staat de kaart
halverwege zijn intro). Bij `3-na-melden-*` is het venster 1300 hoog in plaats van 900, zodat het hele paneel te zien
is. De plaatjes zijn teruggebracht tot 256 kleuren, dus meet er geen kleur aan.

Niet afgedrukt: iOS, Android en een breed scherm; de foutregel van het paneel; de stand na "Blokkeren" (dat is de
bestaande `BlokkeerKnop` van QS8-1075); het meldingenscherm van de beoordelaar (alleen de kop "De gemelde zin terug" is
nieuw). Het afdrukscript is niet gecommit: dit zijn afdrukken voor een review en geen test. Het gedrag staat onder test in
`tests/rls/zin-terug-melden.test.ts` en `src/modules/buddies/zin-melden.test.ts`.
