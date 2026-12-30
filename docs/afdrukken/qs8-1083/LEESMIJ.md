# Afdrukken van Account zonder naam — QS8-1083

Gemaakt op 30-12-2026. Per bestand links vóór (`main` @ `98932fd8`), rechts na (deze tak). Breedte 390, schaal 2, Chromium;
uiterlijk B en C-baai, donker en licht. Schermen:

- `uitleg`: `/onboarding/uitleg` voor een account zonder naam en zonder onboarding (zoals W7). Na: de link
  "Uitloggen of je account verwijderen" onder Verder.
- `naam`: `/onboarding/naam` voor een account met onboarding maar zonder naam (0447). Na: dezelfde link.
- `account`: het adres `/instellingen/account` voor het account van `uitleg`. Vóór stuurt de routewacht door naar
  `/onboarding/uitleg` (links staat dus het uitlegscherm); na blijft het staan met Uitloggen en Account verwijderen.

De echte webexport met een nagebootste Supabase erachter; het account is verzonnen. De plaatjes zijn tot 256 kleuren
teruggebracht, dus meet er geen kleur op na. iOS, Android en een breed scherm zijn niet afgedrukt. Het afdrukscript is niet
gecommit: dit zijn afdrukken voor een review en geen test. Wat ze tonen staat onder test in
`src/modules/auth/opzeggen-qs8-1083.test.ts`, `src/modules/auth/routewacht.test.ts` en
`tests/render/onboarding-uitleg-qs8-1063.test.ts`.

**Aanname:** het scherm Account toont voor zo'n account ook de tabbalk. Een tik daarop stuurt de routewacht terug naar de
onboarding; dat is niet afgeschermd, want het lekt niets en het is de bestaande wacht.
