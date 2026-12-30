# De Google-vlag staat in de deploy en niet in de omgeving

*30-12-2026 · QS8-1098 · vervolg op QS8-25 (PR #1149) en QS8-877*

## Wat er mis was

Productie gaat langs twee paden live: `.github/workflows/deploy-web.yml` en
`npm run deploy` vanuit een eigen map. #1149 zette `EXPO_PUBLIC_OAUTH_GOOGLE: aan`
alleen in de workflow. 📏 In de `.env` van de cloudmap waaruit productie nu
gedeployd wordt, stond de vlag niet (0 regels, gemeten door U op 30-12-2026). Een
export langs dat pad toont de Google-knop dus níet, en niets wordt rood.

## Besluit

De vlag staat op één plek: `VASTE_BOUWWAARDEN` in `scripts/deploy-web.mjs`.
`main()` geeft hem via `bouwOmgeving()` aan `expo export` mee. Beide paden komen
daar langs, want de workflow bouwt niet zelf maar draait `npm run deploy` en
`npm run deploy:droog`. Dat legde `tests/scripts/deploy-bouw.test.ts` al vast.

- **De vaste waarde wint van de omgeving.** Anders bepaalt de `.env` van wie
  deployt of de knop er staat, en zijn er weer twee plekken. De deploy meldt het
  als hij een andere waarde negeert.
- **De workflow zet de vlag niet.** `tests/scripts/deploy-google-vlag.test.ts`
  wordt rood zodra `EXPO_PUBLIC_OAUTH_GOOGLE` in `deploy-web.yml` staat.
- **De app leest de vlag nog steeds uit de omgeving** (`src/modules/auth/oauth-aanbod.ts`).
  Een lokale bouw (`npm run dev`, `npm run build`) volgt dus `.env`, en de knop blijft
  daar uit tot iemand hem aanzet.

## Wat dit vervangt

- **Het beslisdocument van 09-12-2026** (`2026-12-09-het-aanmeldscherm-toont-alleen-een-knop-die-werkt.md`)
  koos *"een omgevingswaarde en geen constante in de code"*. De reden was dat een
  constante een commit vraagt op het moment dat de provider aangaat. Dat bezwaar
  geldt niet meer: Quinten besloot op 30-12-2026 dat QS8-25 live gaat, en deze PR
  landt ná zijn "google aan". Voor de app blijft het een omgevingswaarde; alleen
  de productiedeploy legt hem vast.
- **De twee regels in `deploy-web.yml` die #1149 toevoegt**, en de toets daarop in
  `tests/beloftes/aanmeldscherm-oauth.test.ts` (groep *"de deployworkflow zet de
  Google-vlag zoals de helper hem leest"*). Die horen weg wanneer #1149 en deze PR
  samenkomen. Wie als tweede merget, haalt ze weg; de nieuwe test dwingt dat af.

## Afwegingen

- **Een eigen `.mjs`-constante en geen import van `OAUTH_GOOGLE_VLAG`.** Een script
  kan het TypeScript-bestand niet importeren. De test legt de twee naast elkaar:
  `oauthProviders(VASTE_BOUWWAARDEN.EXPO_PUBLIC_OAUTH_GOOGLE)` moet `['google']`
  geven.
- **`--geen-build` krijgt de vlag niet.** Dat pad gebruikt een bestaande `dist/`.
  De vlag zit niet in de bundelcontrole van QS8-837, want `aan` is geen herkenbare
  waarde om in een bundel terug te zoeken. **Wordt zwaarder als:** iemand
  `--geen-build` gebruikt om echt te deployen, in plaats van om opnieuw te scannen.
- **Gaat de provider uit, dan moet de regel weg**, en is er een nieuwe deploy
  nodig. Dat is een commit, en dat is de prijs van één plek.
