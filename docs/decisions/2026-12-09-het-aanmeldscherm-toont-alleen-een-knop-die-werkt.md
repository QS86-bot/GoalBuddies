# Het aanmeldscherm toont alleen een OAuth-knop die kan werken (QS8-877)

Besluit van Quinten, 09-12-2026 ±11:00 UTC, V10 = a (reacties op QS8-6, QS8-25 en QS8-197).
Aanleiding: `app/aanmelden.tsx` toonde op web een Apple- en een Google-knop, en beide gaven
`auth.oauth.mislukt` omdat er geen provider aanstaat (gemeten op productie: `auth.identities`
kent alleen `email`).

## Wat besloten is

- **Apple is definitief weg.** Besluit A van 22-09-2026 (alleen Google) was nooit in het scherm
  doorgevoerd. `OAuthProvider` is nu `'google'`; een terugkeer van Apple is een nieuw besluit.
- **Google is verborgen tot de provider aanstaat (QS8-25).** Het hele blok "Of gebruik een bestaand
  account" verdwijnt, ook op native, zodat er geen lege kaart of losse kop overblijft.

## Hoe het terugkomt

`EXPO_PUBLIC_OAUTH_GOOGLE=aan` in de omgeving van de build, en niets anders. De waarde wordt bij
het bouwen in de bundel gezet, dus er is een nieuwe web-build nodig; een codewijziging is dat niet.
De voorwaarde staat in `src/modules/auth/oauth-aanbod.ts`: de Google-provider staat aan (QS8-25).

## Afwegingen

- **Een omgevingswaarde en geen constante in de code.** Een constante vraagt een commit op het
  moment dat de provider aangaat, en die commit is dan het enige dat nog tussen Quinten en een
  werkende knop staat.
- **De vlag meet de provider niet.** Hij vertrouwt erop. Zet je hem te vroeg aan, dan is de fout
  van vandaag terug. Dat staat bij de vlag en in `.env.example`.
- **Een vlag die in geen enkele omgeving gezet is, werkt niet in CI.** De deploy-workflow
  (`.github/workflows/deploy-web.yml`) geeft `EXPO_PUBLIC_OAUTH_GOOGLE` niet door. Voor een
  lokale deploy met `.env` is er niets te doen; voor een deploy via de workflow is één regel nodig
  op het moment dat de provider aangaat. Dat is bewust niet in deze PR gedaan: het raakt de
  deploypijplijn en de tests daarvan, en er valt niets te zetten voor er een provider is.
- **Het native pad blijft zoals het was** (QS8-197): zonder provider zegt het scherm niets, met
  provider zegt het eerlijk dat OAuth alleen in de browser werkt.

## Wat de test bewaakt

`tests/beloftes/aanmeldscherm-oauth.test.ts`: zonder vlag levert `oauthProviders()` niets, nooit
Apple, en het scherm tekent zijn knoppen alleen uit die lijst, achter `providers.length === 0`.
Geijkt met de hand, vijf mutaties, steeds de bedoelde test rood.
