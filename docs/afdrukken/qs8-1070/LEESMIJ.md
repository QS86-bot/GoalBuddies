# Afdrukken QS8-1070: de bevestigingslink

Gemaakt op 24-12-2026 uit de echte web-export (`npx expo export --platform web`), met een nep-Supabase in Playwright,
390 breed, in uiterlijk B en C-baai, donker en licht.

| bestand | staat |
|---|---|
| `1-link-gelukt-onboarding-*` | na een geslaagde bevestigingslink (`#access_token=…&type=signup`): ingelogd op de eerste onboardingstap, met "Je adres {email} is bevestigd." |
| `2-link-gebruikt-aanmelden-*` | na een al gebruikte of verlopen link (`#error=access_denied&error_code=otp_expired`): op `/aanmelden`, met "Deze link werkt niet meer. Hij is al gebruikt of verlopen. Is je adres al bevestigd, log dan gewoon in." |

📏 In dezelfde run is elke REST-aanroep zonder sessie geteld: **geen**. Vóór deze wijziging ging `rpc/mijn_porren` bij
elk uitgelogd bezoek aan `/` uit met alleen de anon-sleutel, en kreeg dan een 401.

De tekst in de melding wacht op het akkoord van Quinten.
