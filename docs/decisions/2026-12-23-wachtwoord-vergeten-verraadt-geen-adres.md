# Wachtwoord vergeten verraadt geen adres — QS8-1059

**Datum:** 23-12-2026 · **Issue:** QS8-1059 · **Beslist door:** de bouwsessie (onder *Beslisbevoegdheid*), na security-review

## Wat er gebouwd is

- `/aanmelden` krijgt in de inlogmodus de link "Wachtwoord vergeten?".
- `/wachtwoord-vergeten` vraagt een mail aan met `resetPasswordForEmail(email, { redirectTo })`. `redirectTo` is
  `EXPO_PUBLIC_APP_URL` + `/wachtwoord-nieuw` (`herstelRedirect()`).
- `/wachtwoord-nieuw` zet het wachtwoord met `updateUser({ password })`, met `wachtwoordSchema` (dezelfde eisen als het
  aanmelden), en zet daarna de andere sessies uit met `signOut({ scope: 'others' })`.

Alles staat in `src/modules/auth/wachtwoordherstel.ts`; de schermen beslissen niets zelf.

## Besluit 1: elk serverantwoord krijgt dezelfde bevestiging

GoTrue antwoordt voor een onbekend adres met een 200 en stuurt niets. Voor een bekend adres kan hij falen: de rem per
adres (429) en een mislukte verzending (500). Een scherm dat die fouten doorgeeft, is een adrestoets.

Daarom: alleen "geen verbinding" is een fout voor de gebruiker, en alleen als er **zeker** geen antwoord kwam
(`isZekerGeenVerbinding()`: `AuthRetryableFetchError` met status 0, binnen vijf seconden).

⚠️ **De eerste versie toetste alleen `isAuthRetryableFetchError()`, en dat was fout.** 📏 auth-js maakt van élke
500–504 en 520–530 een `AuthRetryableFetchError` mét die status (`node_modules/@supabase/auth-js/dist/main/lib/fetch.js`,
`NETWORK_ERROR_CODES`). De test bootste de 500 na als `AuthApiError`, een vorm die de bibliotheek nooit oplevert, en bleef
groen. Gevonden door de security-review; de test gebruikt nu de echte vorm, en de mutatie is geijkt.

⚠️ **De duur is er voor de timeout.** GoTrue mailt binnen het verzoek. Een trage mailer laat alleen een bekend adres tegen
de vijftien seconden van `fetchMetTimeout` lopen, en dat komt ook als status 0 terug. Echt offline faalt `fetch` vrijwel
meteen.

**Wat het kost:** loopt de mailquota vol, dan zegt het scherm toch "je krijgt een mail". De tweede zin
(`auth.herstel.geen_mail`) zegt wat je dan doet. De reactietijd zelf kan de client niet verbergen; dat staat als rij in
`docs/ENGINEER-REVIEW.md`.

## Besluit 2: het formulier vraagt een herstelsignaal, niet alleen een sessie

`updateUser` werkt met elke sessie. Zonder signaal zou `/wachtwoord-nieuw` voor iedere ingelogde gebruiker een
wachtwoordwissel zonder het oude wachtwoord zijn. `herstelstand()` opent het formulier alleen bij `type=recovery` in de
URL én een sessie. Het signaal wordt bij het laden van de bundel gelezen, want `detectSessionInUrl` wist de hash na een
geslaagde link; alleen de afgeleide booleans worden bewaard, nooit de tokens.

**Aanname:** na een herlaadactie op het formulier is het signaal weg en vraag je een nieuwe link aan. Bewust niet in
`sessionStorage` gezet.

## Besluit 3: de routewacht

`wachtwoord-nieuw` is publiek (`PUBLIEKE_WORTELS`): de link levert een sessie, en die mag niet naar `/` of de
onboarding wegsturen voordat het wachtwoord staat. `wachtwoord-vergeten` gedraagt zich als `aanmelden`
(`UITGELOGDE_WORTELS`).

## Wat buiten dit issue valt, en bij Quinten ligt

- **De Redirect-URL-allowlist in het Supabase-dashboard** (QS8-141). Staat `https://goalbuddies.q-projects.tech/wachtwoord-nieuw`
  er niet in, dan valt Supabase terug op de Site URL en komt de gebruiker op `/` uit, zonder formulier. Staat er een
  wildcard in, dan kan een aanvaller een eigen `redirect_to` meegeven.
- **CAPTCHA op Supabase Auth**, tegen het leegtrekken van de mailquota en het meten van reactietijden.
- **De mailer.** Aanname uit het issue: de ingebouwde mailer volstaat voor de testfase. Geen betaalde SMTP (grens 1).
- **Native.** De link opent in de browser. Op iOS en Android is er geen URL, en daar toont het scherm "open de link uit
  je mail". Niet gemeten.
