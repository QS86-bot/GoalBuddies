# Afdrukken van het adempauzeformulier — QS8-849

Gemaakt op 06-12-2026 van tak `quintenstrijdonk/qs8-849-adempauze-achteraf-instellen-opent` @ `bc03f040`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker. De klok staat op maandag 07-12-2026 (Europe/Amsterdam, week-start maandag); de gemiste week is die van 30-11-2026.

| bestand | toestand |
|---|---|
| `voor-*.png` | zonder week in de route (zoals op `main`): het doel geopend, op *Adempauze inplannen* gedrukt. Twee lege velden met de datum van **vandaag** als voorbeeld. |
| `na-*.png` | via *Adempauze achteraf instellen* (`/doel/g-1?adempauze=2026-11-30`): het formulier staat open en is ingevuld op de gemiste week; de afronding zegt *Dit wordt de week van 30-11-2026.* Er is nog niets ingepland. |
| `na-*-scherm.png` | hetzelfde, als eerste scherm na het openen: het formulier staat direct onder de kop van het doel. |

Gerenderd met het echte doelscherm (`app/doel/[id].tsx`) via react-native-web, op de manier van `tests/browser/bundel.ts`. Alleen de netwerkgrens (`@/lib/supabase`), de sessie, `expo-router` en de pictogrammen zijn nagemaakt. De harnas zelf is niet gecommit: het zijn afdrukken voor een review en geen test. Wat ze tonen, staat onder test in `tests/render/adempauze-achteraf.test.ts`.
