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
  teamgroep is "niet meer delen" de enige keuze. Een collega met de teamcode die geen lid is, ziet de titel niet.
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

📏 Geijkt op 22-12-2026: 24 grendels met de hand gebroken, elke keer rood op de test die bij die grendel hoort
(`tests/rls/doel-deelbevestiging.test.ts`).

## Open, vóór het landen (security-review, 22-12-2026)

- **De uitnodigingskaart verraadt het antwoord.** 📏 Gemeten: bij "nee" ziet een niet-lid de titel, bij "ja" niet. Wie lid is
  en de kaart met een tweede account opent, weet dus welk doel gevoelig is. Voorstel: een niet-lid ziet nooit een doeltitel.
  Dat raakt V1 en besluit d2 (b) van QS8-947, dus het ligt bij Quinten.
- **De bevestigingszin noemt te weinig.** 📏 Gemeten: een groepsgenoot leest ook de omschrijving en de mijlpalen. De nieuwe
  zin ligt bij Quinten.

## Aannames

- Wie niet op "zo houden?" reageert, houdt de koppeling en de vraag.
- "Ja", "nee" en weer "ja" bewaart een bestaande bevestiging zolang de koppeling staat.
- De bevestiging verdwijnt bij ontkoppelen, dus achteraf is de toestemming niet aan te tonen. Vraag voor de jurist (QS8-973).
- De zin over wat de groep ziet noemt titel, streefdatum en weken. PR #958 raakt wat de groep van notities ziet; lees de zin
  opnieuw vlak voor het landen.
- Routes buiten `goal_group_links` staan in QS8-982.
