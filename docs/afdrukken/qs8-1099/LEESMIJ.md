# Afdrukken van de melding "elders" — QS8-1099

Gemaakt op 31-12-2026, op de tak van QS8-1099. Breedte 390, schaal 2, Chromium; uiterlijk B en C-baai, donker en licht.

| Bestand | Wat |
|---|---|
| `aanmelden-elders-*.png` | Een bevestigingslink uit de mail (`/aanmelden?link=aanmelding&code=…`) in een andere browser dan die van de aanmelding: geen sessie, wel de melding `auth.link.elders`. |
| `wachtwoord-nieuw-elders-*.png` | Een herstellink (`/wachtwoord-nieuw?code=…`) in een andere browser: de lege staat `auth.herstel.elders_*` met de knop voor een nieuwe link. |

De echte webexport, met een nagebootste Supabase erachter. Er is geen sessie en geen code-verifier in de localStorage, dus
auth-js wisselt de code niet in: zo ziet een andere browser het. 📏 Daarmee is ook gemeten dat de export in een echte
Chromium het signaal geeft: alle acht afdrukken vonden de tekst. De plaatjes zijn tot 256 kleuren teruggebracht, dus meet
er geen kleur op na. iOS, Android en een breed scherm zijn niet afgedrukt. De meldingen staan onder test in
`tests/render/linksignaal-qs8-1070.test.ts` en `tests/render/wachtwoord-nieuw-pkce.test.ts`.

Opnieuw maken: `node docs/afdrukken/qs8-1099/maak-afdrukken.mjs <webexport> docs/afdrukken/qs8-1099`.

Quinten keurt ze goed vóór de merge (besluit (a) op QS8-1099).
