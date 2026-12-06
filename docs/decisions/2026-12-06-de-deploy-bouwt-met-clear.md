# De deploy bouwt met `--clear`, en de bundel moet de omgeving van de run dragen — QS8-837

**Datum:** 06-12-2026 · **Issue:** QS8-837 · **Gevonden door:** B4, bij QS8-833

## De meting

📏 Gemeten op 06-12-2026, expo-router 57.0.13, `main` `e06d7259`. In een eigen worktree is
telkens één ding veranderd. Daarna is gezocht of een herkenbare waarde in
`_expo/static/js` van de export stond.

| wijziging | zonder `--clear` | met `--clear` |
|---|---|---|
| `version` in `app.json` (gelezen via `Constants.expoConfig`) | oude bundel (0×), 1 s | nieuw (1×), 25 s |
| `EXPO_PUBLIC_APP_URL` | oude bundel (0×), 3 s | nieuw (1×), 25 s |
| een tekst in `src/shared/i18n/nl.ts` | nieuw (1×), 3 s | — |

Wat dit erger maakt:

- **De oude waarde blijft hangen.** Na een `--clear`-bouw met `EXPO_PUBLIC_APP_URL=https://metingb.example`
  droeg de volgende gewone bouw, met het goede adres, nog steeds `metingb.example`.
- **De cache is van de machine en niet van de map.** Een bouw met
  `EXPO_PUBLIC_SUPABASE_URL=https://echtproject.supabase.co` zonder `--clear` droeg
  `https://nepproject.supabase.co`. Die waarde kwam uit een bouw een uur eerder, in een
  andere werkmap. Met `--clear` droeg dezelfde bouw het goede adres.
- **De workflow had precies deze vorm.** In `.github/workflows/deploy-web.yml` bouwt de
  droge run met `https://droog.invalid`, en de echte deploy bouwt daarna in dezelfde job.
  `rm -rf dist` leegt de Metro-cache niet. Of een echte workflow-deploy ooit zo is
  uitgerold, is niet nagegaan.

## De keuze

1. **`--clear` in de aanroep** (`BOUW_ARGUMENTEN`). Dit is de goedkoopste vorm. Een
   bundelhash vergelijken vraagt een verse bouw om mee te vergelijken, en dat ís `--clear`.
   De prijs is ~25 s per deploy.
2. **Een tweede grendel erbij: `eisDatDeBundelDeOmgevingDraagt()`.** Na de bouw moet de
   JavaScript van de bundel de waarden van `EXPO_PUBLIC_SUPABASE_URL` en
   `EXPO_PUBLIC_SUPABASE_ANON_KEY` van deze run letterlijk bevatten. Dat kost een paar
   milliseconden. De grendel vangt een weggehaalde `--clear` op, en ook `--geen-build`
   met een oude `dist/`.
   - Alleen deze twee waarden, omdat ze in `src/lib/env.ts` geen standaard hebben.
     `EXPO_PUBLIC_APP_URL` valt terug op het productieadres. Dat adres staat dus altijd
     in de bundel, en dan bewijst de toets niets.
   - Een gewijzigd `app.json` vangt deze grendel niet. Dat doet alleen `--clear`.

## Onder test

`tests/scripts/deploy-bouw.test.ts`, met één mutatie per grendel (M1–M5 in de kop):

- `--clear` staat in de aanroep;
- `main()` gebruikt die aanroep en geen eigen aanroep;
- de bundeltoets staat na de bouw en vóór de geheimenscan;
- de workflow bouwt niet zelf;
- de toets herkent een bundel uit een andere bouw.

`deploy-workflow.test.ts` bleef bij elke mutatie groen.

## Wat niet gemeten is

- Een echte deploy, lokaal of via de workflow, met deze wijziging.
- Of de cache op een verse GitHub-runner al gevuld kan zijn. De workflow deelt hem tussen
  de droge en de echte stap, en dat volstaat als reden.
