# Afdrukken van het meldingenpaneel — QS8-117 (PR #854)

Gemaakt op 06-12-2026 van tak `quintenstrijdonk/qs8-117-114-ios-krijgt-geen-push-zonder` @ `8124d52a`. Breedte 390 px, schaal 2, Chromium, donker en licht.

| bestand | toestand |
|---|---|
| `dark-met-abonnement.png`, `light-met-abonnement.png` | toestemming en een abonnement → "aan", knop *Meldingen uitzetten* |
| `dark-zonder-abonnement.png`, `light-zonder-abonnement.png` | toestemming zonder abonnement → "uit", knop *Meldingen aanzetten* (nieuw, `standMetAbonnement()`) |
| `dark-werpt.png`, `light-werpt.png` | `requestPermission()` gooit een fout, na een klik → "Aanzetten lukte niet. Probeer het zo nog eens." (nieuw) |

Gerenderd met het echte `Meldingen`-component (`src/schermen/instellingen/MeldingenPaneel.tsx`) via react-native-web, op de manier van `tests/browser/bundel.ts`. `Notification`, `PushManager` en `navigator.serviceWorker` zijn per toestand nagemaakt. De harnas zelf is niet gecommit: het zijn afdrukken voor een review en geen test. Wat ze tonen, staat onder test in `src/modules/notifications/webpush-registratie.test.ts`.
