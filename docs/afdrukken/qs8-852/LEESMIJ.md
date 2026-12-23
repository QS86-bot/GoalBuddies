# Afdrukken van "Buddy's zoeken" met genoeg wachtenden — QS8-852

Gemaakt op 06-12-2026 van tak `quintenstrijdonk/qs8-852-buddys-zoeken-zegt-je-groep-wordt`. Breedte 390 en 1280 px, schaal 2, Chromium, licht en donker, Nederlands en Engels.

| bestand | toestand |
|---|---|
| `390-light-nl.png`, `390-dark-nl.png`, `1280-light-nl.png`, `1280-dark-nl.png` | wachtend met `nogNodig = 0`, Nederlands |
| `390-light-en.png`, `390-dark-en.png`, `1280-light-en.png`, `1280-dark-en.png` | idem, Engels |

Gerenderd met het echte scherm `app/doel/samen.tsx` via react-native-web, op de manier van `tests/browser/bundel.ts`. De router, het profiel en vier ophaalfuncties van `@/modules/buddies` zijn nagemaakt: geen groepen, en een zoekopdracht op `wachtend` met `nogNodig = 0` tot 18-12-2026. De taakbalk toont "Groep" omdat de nagemaakte router dat pad teruggeeft. De harnas zelf is niet gecommit: het zijn afdrukken voor een review en geen test. Wat ze tonen, staat onder test in `tests/beloftes/buddyzoek-genoeg.test.ts`.
