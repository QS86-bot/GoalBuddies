# Een link werkt in de browser die hem aanvroeg — QS8-1099

**PKCE voor het inloggen**, het vervolg op QS8-1097 en bevinding H2 van de security-review van QS8-25. Het dicht ook
de login-CSRF uit de security-review van QS8-1059. Besluit van Quinten van 31-12-2026: nu bouwen. Mergen pas na zijn
"google aan" en na #1152 en #1149.

## Wat er verandert

`src/lib/supabase.ts` zet `flowType: 'pkce'`. Onder implicit stonden de tokens in het terugkeeradres
(`#access_token=…`). De client nam elke zulke link over: ook een onderschepte, en ook een met de tokens van een
ánder account. Onder PKCE komt er een `?code=` terug. Die is alleen in te wisselen met de code-verifier uit de
opslag van de browser die de flow startte.

📏 Gemeten in auth-js 2.112.3 (`GoTrueClient.js`) en in de bron van GoTrue (`internal/api/verify.go`):

- Met `pkce` neemt `_getSessionFromURL` een `#access_token` niet meer over ("Not a valid PKCE flow url").
- Elk mailpad van de app stuurt een `code_challenge` mee: `signUp`, `resend` (signup) en `resetPasswordForEmail`.
  Google (`signInWithOAuth`) doet dat ook. E-mailwijziging en magic link bestaan niet in de app.
- GoTrue bevestigt een aanmelding **vóór** het de code uitgeeft (`verifyGet`). Een aanmeldlink die in een andere
  browser opent, bevestigt het adres dus wel, maar logt niet in.
- `prepPKCERedirectURL` behoudt een bestaande query. Een fout staat onder PKCE in de query **én** in de hash.
- Een terugkeer naar de host van de Site URL is altijd toegestaan (`IsRedirectURLValid`), los van de lijst. Het
  label `?link=aanmelding` heeft dus geen dashboardinstelling nodig.

## Wat de signalen nu lezen

| Signaal | Onder implicit | Onder PKCE |
|---|---|---|
| bevestigd (onboarding) | `#access_token` met `type=signup` | `?code=` met het label `link=aanmelding` uit `aanmeldRedirect()` |
| herstel (`/wachtwoord-nieuw`) | `#…type=recovery` in de link | de gebeurtenis `PASSWORD_RECOVERY` van auth-js, plus een code op het herstelpad bij het laden |
| elders (nieuw) | bestond niet | een `?code=` die geen sessie opleverde |

⚠️ **Het herstel leunt op de gebeurtenis en niet op de URL.** auth-js geeft `PASSWORD_RECOVERY` alleen als de verifier
in déze opslag met `/recovery` is opgeslagen, dus als déze browser het herstel aanvroeg. Kijken of de code ná de
inwisseling uit de adresbalk is verdwenen, gaat mis: auth-js meldt de sessie vóórdat hij de code weghaalt, en de
uitkomst hangt dan af van wanneer React rendert. Een ingelogde gebruiker die `/wachtwoord-nieuw?code=x` met de hand
opent, krijgt daardoor ook geen formulier.

## De gedragswijziging, en de keuze daarin

**Een link uit een mail werkt alleen in de browser waarin je hem aanvroeg.** Vraag je een herstellink aan op je
laptop en open je hem op je telefoon, dan werkt hij niet. Hetzelfde geldt voor de bevestigingsmail na het
aanmelden: in een andere browser of de browser van een mail-app ben je bevestigd, maar niet ingelogd. Op native is
dat altijd zo, want de link opent het web.

Dit raakt wat de gebruiker beloofd krijgt. Het ligt daarom als MC bij Orchestrator B, met deze drie opties:

- **(a) Alleen PKCE, met een eerlijke melding (advies, gebouwd).** `/aanmelden` en `/welkom` zeggen
  `auth.link.elders`, en `/wachtwoord-nieuw` toont `auth.herstel.elders_kop` en `auth.herstel.elders_tekst`, met de
  knop voor een nieuwe link. Er verandert niets aan de Supabase-instellingen.
- (b) Mailsjablonen met `token_hash` en `verifyOtp`. Dan werkt een link overal, maar daarmee gaat de login-CSRF weer
  open: een aanvaller vraagt een herstel aan voor zijn eigen account en stuurt de link door, en de browser van het
  slachtoffer logt via `verifyOtp` in als de aanvaller. Bovendien moet Quinten drie sjablonen in het dashboard
  wijzigen.
- (c) Alleen PKCE voor Google. Dat kan niet: `flowType` geldt per client.

## Twee grenzen van auth-js, gemeten en vastgelegd

📏 `src/modules/auth/pkce-naad.test.ts`, de toets "twee lopende flows":

1. **Alleen de laatst gestarte flow werkt.** Zonder `sb_flow_id` in het terugkeeradres leest de inwisseling de vaste
   sleutel, en die spiegelt de laatste flow. `sb_flow_id` zet auth-js alleen met
   `experimental.appendPkceFlowIdToRedirects`, en dat zetten we met opzet niet aan: het is experimenteel.
2. **Een mislukte inwisseling wist de verifier.** Open je eerst de oude link, dan werkt daarna ook de nieuwe niet
   meer. Dat zit in de `catch` van `_exchangeCodeForSession`.

⚠️ Het tweede heeft een kwade kant (security-review, L2): een geknutselde link `/?code=onzin` wist de verifier van een
lopende flow, en dan werkt de echte link niet meer. Dat is hinder en geen overname. `sb_flow_id` zou het dichten, maar
alleen via de experimentele vlag; die blijft uit tot hij stabiel is.

Het eerste vraagt zeldzaam gedrag, zoals een aanmeldmail en daarna een herstelmail vóór je bevestigt. De uitweg is
dezelfde als bij `elders`: een nieuwe link aanvragen.

## Wat dit níét dicht

**PKCE maakt een eigen schema (`goalbuddies://`) op de terugkeerlijst niet veilig.** Wie de flow start, kiest ook de
verifier (security-review QS8-1097, M1). Datzelfde geldt voor `localhost` en voor `127.0.0.1`, dat GoTrue altijd
doorlaat. De rij van 2026-12-30 in ENGINEER-REVIEW blijft daarom staan.

## Wat de security-review nog vond, en wat ermee gebeurd is

- **M1** (een rode typecheck in een testbestand): gerepareerd.
- **M2** (de aanroep in de echte `SessionProvider` stond niet onder test): `tests/render/sessie-herstel-pkce.test.ts`
  gebruikt de echte provider, client en opslag.
- **M3** (het formulier hing af van de volgorde van de meldingen): de herstelmelding is een kleine store met
  `useHerstelsignaal()` (`useSyncExternalStore`), en geen variabele meer die per render gelezen wordt.
- **L1** (het herstel bleef na uitloggen staan): `SIGNED_OUT` vergeet het.
- **L4** (een `#access_token` uit een mail van vóór de overstap deed stil niets): telt nu als een link die hier niets
  opleverde, en krijgt dezelfde melding.
- **L2, L3, L5 en L6** staan in ENGINEER-REVIEW, met wanneer ze zwaarder worden.

## Hoe het getoetst is

- `src/modules/auth/pkce-naad.test.ts` gebruikt de echte `supabase()`, een echte auth-js en een kleine GoTrue die
  een code aan zijn challenge koppelt. Toetsen: herstel en aanmelden in dezelfde en in een andere browser,
  login-CSRF, Google, `#access_token`, de hand-geopende code en twee lopende flows. De ijking staat in de kop: zes
  mutaties, en bij elke mutatie valt de bedoelde toets om.
- `tests/render/sessie-herstel-pkce.test.ts` gaat van aanvragen tot formulier met de echte `SessionProvider`.
- `tests/render/wachtwoord-nieuw-pkce.test.ts` en `tests/render/linksignaal-qs8-1070.test.ts` renderen de schermen.

**Niet gemeten:** een echte inlogproef op productie. Die doet U na de uitrol; de lijst staat in de PR.
