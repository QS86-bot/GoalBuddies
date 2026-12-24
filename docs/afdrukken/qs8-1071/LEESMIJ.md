# Afdrukken QS8-1071: de rem per IP op "wachtwoord vergeten"

Gemaakt op 24-12-2026 uit de echte web-export, met een nep-Supabase in Playwright. 390 breed, in uiterlijk B en C-baai,
donker en licht. `/auth/v1/recover` antwoordt in beide gevallen met een 429; alleen de `error_code` verschilt.

| bestand | antwoord van de server | wat de gebruiker ziet |
|---|---|---|
| `1-rem-per-ip-wachtzin-*` | 429 `over_request_rate_limit` (de limiet per IP) | "Je hebt het net al een paar keer geprobeerd. Probeer het over een uur opnieuw." |
| `2-mailrem-succeszin-*` | 429 `over_email_send_rate_limit` (alleen bij een bekend adres) | de neutrale succeszin, dezelfde als bij een onbekend adres |

Het tweede geval laat zien dat het scherm niet verraadt of een adres bestaat (besluit Quinten, reactie op QS8-1071).
