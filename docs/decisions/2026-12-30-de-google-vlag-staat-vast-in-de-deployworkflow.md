# De Google-vlag staat vast in de deployworkflow (QS8-25)

Besluiten: V10 van Quinten (09-12-2026): de Google-knop komt terug zodra de provider
aanstaat, en dat hoort bij QS8-25. Op 30-12-2026: inloggen met Google komt na 1-1, en
Quinten zet de provider dan zelf aan in Google Cloud en in Supabase.

## Wat er verandert

`.github/workflows/deploy-web.yml` zet `EXPO_PUBLIC_OAUTH_GOOGLE: aan` in de stap
**Droge run** en in de stap **Echte deploy**. Daarmee staat de Google-knop in de volgende
web-export. Er verandert geen app-code: de knop zat al achter die vlag (QS8-877).

## Afwegingen

- **Een vaste waarde en geen repositoryvariabele.** Met `${{ vars.… }}` kan Quinten de knop
  aan- en uitzetten zonder commit, maar dan is er een tweede plek waar hij iets moet zetten,
  en een variabele die vergeten wordt geeft een groene deploy zonder knop. Een vaste regel
  staat in de diff, onder test, en komt alleen op `main` via een PR die pas uit draft gaat
  als Quinten "google aan" meldt. Wordt aan- en uitzetten zonder commit later belangrijk, dan
  is de variabele een kleine wijziging.
- **Ook in de droge run.** De droge run bouwt de bundel die gescand en ingepakt wordt; zonder
  de vlag zou hij een andere bundel toetsen dan de echte deploy uitrolt. De vlag is geen
  geheim, dus de regel "de droge run krijgt geen secret" blijft gelden.
- **De test toetst de waarde, niet de regel.** `tests/beloftes/aanmeldscherm-oauth.test.ts`
  leest beide stappen en geeft de waarde aan `oauthProviders()`. Een `ja` of `true` zou een
  deploy zonder knop geven die groen is; die test wordt dan rood. Geijkt met drie mutaties.

## Het pad naar een profiel

📏 Gemeten op 30-12-2026, alleen SELECT op productie: op `auth.users` staat alleen
`on_auth_user_created`, op `auth.identities` geen trigger, en `handle_new_user()` is op
productie en op de lokale stack dezelfde functie (gelijke md5 van `pg_get_functiondef`).
`tests/rls/aanmelding.test.ts` meldt een gebruiker aan met de metadata zoals GoTrue die voor
Google schrijft (tien sleutels, de foto twee keer) en toetst: er is een profiel, zonder naam
(naamstap, 0447), zonder avatar (de URL van Google past niet in `avatar_url`), en zonder
`onboarded_at`, zodat de routewacht naar `/onboarding/uitleg` stuurt. Geijkt: een trigger die
`onboarded_at` vult maakt precies die test rood.

## Wat aangenomen is

- De sleutels van de Google-metadata komen uit het formaat van GoTrue en niet uit een echte
  aanmelding; die is er nog nooit geweest. De trigger leest alleen `avatar_url`.
- Na Google komt de gebruiker terug op de Site URL van Supabase (geen `redirectTo`), en de
  client leest de sessie uit de URL (`detectSessionInUrl` op web). Dat is niet end-to-end
  gemeten: de provider staat uit.
- De knop is een tekstknop zonder merklogo. Het brandingpakket (V8) is er nog niet.
