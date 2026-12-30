# QS8-197: geen knop voor Apple of Google op het aanmeld- en registratiescherm

Besluit van Quinten van 30-12-2026: verberg de knoppen voor Apple en Google tot ze
werken. Inloggen met e-mail blijft.

**Voor en na zijn hier hetzelfde.** QS8-877 had het al gebouwd: Apple bestaat niet
in `OAuthProvider`, en de Google-knop staat er alleen met `EXPO_PUBLIC_OAUTH_GOOGLE=aan`.
`deploy-web.yml` zet die vlag niet. Deze tak verandert geen gedrag. Daarom is er
één set afdrukken en niet twee.

Gemaakt op 30-12-2026 van de live site `goalbuddies.q-projects.tech/aanmelden`, in
Chromium, 390 breed, schaal 2, Nederlands. Het uiterlijk is gekozen met de lokale
kopie van de keuze (`goalbuddies.uiterlijk` in localStorage), zonder account.

| Bestand | Wat je ziet |
|---|---|
| `aanmelden-<B\|C-baai>-<donker\|licht>.png` | Inloggen: e-mail, wachtwoord, inloggen, wachtwoord vergeten, nieuw hier. Geen Apple of Google. |
| `registreren-<B\|C-baai>-<donker\|licht>.png` | Na "Ik ben nieuw hier": account maken met e-mail. Geen Apple of Google. |

Samen 8 afdrukken. In alle acht stond geen "Apple" of "Google" in de tekst van de
pagina (gemeten met `innerText`).

**Wat dit niet is:** iOS en Android zijn niet gemeten. Op native toont het scherm
zonder vlag ook geen knop, omdat het hele blok wegvalt bij een lege lijst; dat staat
onder test in `tests/beloftes/aanmeldscherm-oauth.test.ts`.
