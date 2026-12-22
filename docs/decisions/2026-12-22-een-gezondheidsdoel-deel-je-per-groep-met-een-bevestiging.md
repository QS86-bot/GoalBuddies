# Een gezondheidsdoel deel je per groep, met een bevestiging (QS8-977)

Vervolg op `docs/decisions/2026-12-22-het-antwoord-op-de-gevoeligheidsvraag-staat-apart.md`. Dat stuk bewaart het antwoord;
migratie 0368 dwingt af wat het betekent. Alle keuzes hieronder zijn van Quinten, 22-12-2026.

| Antwoord | Gewone groep | Teamgroep | Buddy's zoeken |
|---|---|---|---|
| geen | eerst antwoorden | eerst antwoorden | eerst antwoorden |
| ja | na bevestiging voor die groep | dicht (QS8-973) | kan nog niet |
| nee of "liever niet" | door | door | door |

## Wat besloten is

- **V1.** Een later "ja" haalt niets weg: de koppeling blijft. In een gewone groep vraagt de app of dat zo mag blijven, in een
  teamgroep is "niet meer delen" de enige keuze. Over de uitnodigingskaart: zie V8.
- **V2.** "Ja" bij een teamaandeel: er komt geen aandeel en geen doel, en het antwoord wordt niet bewaard.
- **V3.** Buddy's zoeken kan nog niet met zo'n doel, en het scherm zegt dat. Een voorstel per groep is een eigen issue.
- **V4.** Een keuze zonder voorselectie plus een knop. Eén knop die meteen deelt is geen uitdrukkelijke toestemming.
- **V5.** Gaat de groep na de bevestiging open, dan vraagt de app het opnieuw. De bevestiging legt daarom de zichtbaarheid vast.
- Er komt geen kolomgrens op `goals.title`: wie lid is van een groep waar het doel staat, ziet de titel.

## Waarom zo

- **Een trigger en geen policy.** De matcher en `neem_aandeel()` koppelen als definer en gaan langs RLS.
- **De foreign key ís het vervallen.** De bevestiging hangt met `on delete cascade` aan de koppeling, dus elke route die
  ontkoppelt wist haar mee, ook een route die er later bij komt.
- **De trigger geeft eerst de policyfout.** Hij draait vóór de policy; zonder die tak leest een groepsgenoot uit de foutmelding
  of andermans doel gevoelig is.
- **De client stuurt mee wat hij liet zien.** Is de groep intussen omgezet, dan weigert de database en leest het scherm opnieuw.
- **Weigeringen gaan niet naar Sentry**: een doel-id met deze reden is zelf een gezondheidsgegeven.

📏 Geijkt op 22-12-2026: 24 mutaties, 23 grendels met de hand gebroken, elke keer rood op de test die bij die grendel hoort
(`tests/rls/doel-deelbevestiging.test.ts`).

## Na de security-review: V8, V9 en V10 (Quinten, 22-12-2026)

- **V8. Wie geen lid is, ziet op de uitnodigingskaart nooit een doeltitel.** Van geen enkel doel, ook een collega met de
  teamcode niet. ⚠️ **Voor teams wijkt dit af van besluit d2 (b) in QS8-947**, waar een organisatielid de volle kaart hield:
  namen blijven, doeltitels gaan weg. 📏 De eerste versie liet alleen de gevoelige titel weg, en dat was een orakel: bij "nee"
  stond de titel er, bij "ja" niet. **Iets weglaten omdat het gevoelig is, vertelt dat het gevoelig is.**
- **V9. De zin boven de bevestiging noemt ook de omschrijving en de mijlpalen.** 📏 Een groepsgenoot leest die. Deze wijziging
  landt na PR #958 (QS8-954), dat de notitie en de foto van een week afschermt.
- **V10. De zin noemt ook de reeks, en de notitie en foto.** Een groepsgenoot leest de huidige reeks
  (`group_visible_streaks`), ook als die op nul staat, en daar is bij een verslavingsdoel een terugval uit af te lezen. De
  notitie en foto leest hij na #958 zolang een week op een oordeel wacht.
- **Uitrol: eerst de webclient, direct daarna de migraties.** Zie `docs/DEPLOY.md` §2.5f.

## Aannames

- Wie niet op "zo houden?" reageert, houdt de koppeling en de vraag.
- "Ja", "nee" en weer "ja" bewaart een bestaande bevestiging zolang de koppeling staat.
- De bevestiging verdwijnt bij ontkoppelen, dus achteraf is de toestemming niet aan te tonen. Vraag voor de jurist (QS8-973).
- Routes buiten `goal_group_links` staan in QS8-982.
