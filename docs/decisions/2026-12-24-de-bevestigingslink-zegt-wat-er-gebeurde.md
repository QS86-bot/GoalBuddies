# De bevestigingslink zegt wat er gebeurde — QS8-1070

**Datum:** 24-12-2026 · **Issue:** QS8-1070 · **Gevonden door:** Orchestrator U, bij de live meting van QS8-1059

## Wat er mis was

Wie op de bevestigingslink in de aanmeldmail tikte, kwam op `/aanmelden` terecht. Daar stond geen melding, en
`rpc/mijn_porren` gaf een 401.

## De meting

📏 **Auth-logs van productie (alleen gelezen), 24-12-2026, één IP:**

| tijd (UTC) | wat |
|---|---|
| 11:40:26 | aanmelding (`user_confirmation_requested`) |
| 11:41:16 | `/verify` geslaagd (`user_signedup`), 303 naar `/` met de tokens in de hash |
| 11:41:34 | `/verify` opnieuw, 403 "One-time token not found", 303 naar `/` met `#error=access_denied&error_code=otp_expired` |

Op 23-12 om 13:25 zag het er anders uit. Eerst kwam er een HEAD van Microsoft Safe Links, en één seconde later de echte
klik. Een mailscanner kan de link dus al openen voordat de mens het doet.

📏 **Nagespeeld in de web-export met een nep-Supabase** (de drie hashvormen hierboven):

1. **Geldige hash:** de sessie wordt opgepakt en de routewacht stuurt je naar `/onboarding/uitleg`. Daar stond nergens
   dat je adres bevestigd was.
2. **Hash met een fout:** auth-js gooit hem weg en de routewacht stuurt je naar `/aanmelden`, ook zonder melding. Dit is
   wat U zag, bij de tweede klik.
3. **Zonder hash (elk uitgelogd bezoek aan `/`):** Vandaag wordt getekend vóór de routewacht doorstuurt, en `PorKaart`
   riep `mijn_porren` aan met alleen de anon-sleutel. Dat is de 401. Hij had dus niets met de link te maken.

## Wat er gebouwd is

- `src/modules/auth/linksignaal.ts` leest de hash **één keer, bij het laden van de bundel**. Later is hij weg:
  `detectSessionInUrl` wist hem en `router.replace` neemt hem niet mee. Er blijven alleen twee booleans over, nooit de
  tokens. Dit is dezelfde vorm als `SIGNAAL_BIJ_START` in `wachtwoordherstel.ts`.
- `/aanmelden` toont bij een fout in de hash: "Deze link werkt niet meer. Hij is al gebruikt of verlopen. Is je adres al
  bevestigd, log dan gewoon in." Een foute link op `/wachtwoord-nieuw` telt hier niet mee, want die toont het
  herstelscherm zelf.
- ⚠️ **Sinds #1098 (QS8-1063) stuurt de routewacht een uitgelogde bezoeker naar `/welkom`**, niet naar `/aanmelden`.
  Bij het inmergen bleek de melding daardoor op een scherm te staan waar niemand meer kwam: gemeten in de export, waar
  `/#error=…` op `/welkom` eindigde. De melding staat daarom óók op `/welkom`, met een render-test die dat vastlegt.
- `/onboarding/uitleg` toont na een geslaagde link "Je adres {email} is bevestigd.", met het adres van de sessie.
- `PorKaart` roept zonder sessie niets aan. De andere zoekvragen van Vandaag wachtten al op `userId`. Dat heeft de
  security-review nagelezen in de code; het is niet in een browser gemeten.

## Twee keuzes, uit de security-review

1. **De bevestiging noemt het adres en verschijnt alleen mét een sessie.** De tekst gaat af op wat er in de link stond.
   Iemand kan een slachtoffer een link sturen met de tokens van zijn eigen verse account. auth-js neemt die sessie stil
   over (de login-CSRF van rij 2026-12-23 in `docs/ENGINEER-REVIEW.md`). Een kale "je adres is bevestigd" zei dan "klopt",
   precies op het scherm waar het slachtoffer zijn doelen begint in te vullen. Met het adres erbij ziet hij dat het niet
   het zijne is. Het herstelscherm deed in QS8-1059 hetzelfde, om dezelfde reden.
2. **`/aanmelden` toont nooit "bevestigd".** Na een geslaagde link is er een sessie, en dan kom je daar niet. Het kan
   alleen nog met een token dat auth-js afwijst, en dan zou de app iets beweren dat niet waar is.

## Wat een aanname is

- Dat een tweede klik, een mailscanner of een verlopen link de **enige** wegen zijn naar `otp_expired` in de hash. De
  tekst dekt alle drie ("al gebruikt of verlopen").
- Het **ingelogd verder** van de geslaagde link is gemeten in de export met een nep-Supabase en in de logs (`user_signedup`
  op 11:41:16), maar niet live met een browser. U meet dat opnieuw.
- Een geannuleerde OAuth-login zet ook een fout in de hash, en zou dan dezelfde tekst krijgen. Google staat nu uit
  (QS8-25). Komt dat aan, dan hoort de tekst naar `error_code` te kijken.
