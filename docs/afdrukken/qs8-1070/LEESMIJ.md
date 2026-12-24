# Afdrukken QS8-1070: de bevestigingslink

Gemaakt op 24-12-2026 uit de echte web-export (`npx expo export --platform web`), met een nep-Supabase in Playwright,
390 breed, in uiterlijk B en C-baai, donker en licht.

| bestand | staat |
|---|---|
| `1-link-gelukt-onboarding-*` | na een geslaagde bevestigingslink (`#access_token=…&type=signup`): ingelogd op de eerste onboardingstap, met "Je adres {email} is bevestigd." |
| `2-link-gebruikt-welkom-*` | na een al gebruikte of verlopen link (`#error=access_denied&error_code=otp_expired`): op `/welkom`, met "Deze link werkt niet meer. Hij is al gebruikt of verlopen. Is je adres al bevestigd, log dan gewoon in." |

📏 In dezelfde run is elke REST-aanroep zonder sessie geteld: **geen**. Vóór deze wijziging ging `rpc/mijn_porren` bij
elk uitgelogd bezoek aan `/` uit met alleen de anon-sleutel, en kreeg dan een 401.

Quinten keurde beide teksten goed op 24-12-2026, op head `517cef7d` (reactie op QS8-1070).

⚠️ **Opnieuw gemaakt na het inmergen van #1098 (QS8-1063).** Twee dingen zien er sindsdien anders uit, en geen ervan
is een andere tekst:
- de onboarding is één scherm met Meridian geworden, en de melding staat erboven;
- een uitgelogde bezoeker van `/` komt sinds #1098 op `/welkom` en niet meer op `/aanmelden`. De melding over een
  gebruikte link staat daarom op `/welkom`. Op `/aanmelden` blijft ze staan voor wie daar rechtstreeks met een foute
  link binnenkomt.
