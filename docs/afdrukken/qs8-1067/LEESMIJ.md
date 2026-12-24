# Afdrukken QS8-1067 — expertronde T6, woorden en toon

Gemaakt met `maak-afdrukken.mjs` in deze map: de echte webexport, een nagebootste Supabase en een verzonnen sessie.
390 breed, schaal 2, uiterlijk B en C (baai), donker en licht. Klok: maandag 21-12-2026 07:00 Amsterdam.
Alle gegevens zijn verzonnen.

| Afdruk | Wat je ziet | Keuze |
|---|---|---|
| `doel-afspraak-*` | Het formulier: kop "Straf" (blijft tot Quinten anders beslist), "Wie is je getuige?" | K64 |
| `doel-afspraak-vastleggen-*` | De bevestigingsvraag "Leg je deze afspraak vast?" met "Ja, afspraak vastleggen" | K65 |
| `vandaag-getuige-*` | De getuigenkaart: "Robin heeft een afspraak met jou als getuige: …", "Herinner Robin er vriendelijk aan.", "Nu aan de beurt" | K25, K64 |
| `vandaag-plafond-zonder-buddy-*` | Een gehaalde week zonder buddy: succeskleur, "Deel het met een groep, dan kan een buddy het bevestigen.", één knop | K24, K66 |
| `bevestigen-*` | De wachtrij heet "Bevestigen" | K66 |
| `instellingen-uiterlijk-*` | Dichtheid is weg; stijl, kleur, weergave en emoji blijven | K47 |
| `onboarding-*` | De bovenkop komt uit de catalogus als "Stap 1 van 4" en staat in hoofdletters door de opmaak | K68 |
| `gemeld-*` | Het moderatiescherm heet "Gemeld" | K43 |
| `groep-*` | De bovenkop "Huddledag maandag", zonder `.toUpperCase()` in de code | K68 |

⚠️ De nagebootste Supabase let niet op filters. Daarom staat het weekdoel op `vandaag-plafond-zonder-buddy` ook in
"Wacht nog op je buddy" en "Nog open van eerdere weken". Dat komt door de nabootsing en niet door de app.
De lege staat van "Samen een doel" (K33) staat er niet bij: in deze nabootsing verscheen hij niet. De tekst is
getoetst in `src/shared/i18n/expertronde-qs8-1067.test.ts`.
