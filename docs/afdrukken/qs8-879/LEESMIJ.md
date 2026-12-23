# Afdrukken van de ledenlijst met benoemen en terugtreden — QS8-879

Gemaakt op 09-12-2026 van tak `quintenstrijdonk/qs8-879-een-organisatiebeheerder-benoemen`. Elke toestand op 390 en 1280 px, licht en donker, Chromium, schaal 2, met een vast lettertype. Ze zijn teruggebracht tot 128 kleuren om de repo klein te houden. De mock-up met toestand 1 tot en met 6 is op 09-12-2026 goedgekeurd door Quinten, die bij alle vier de vragen A koos.

| bestand | toestand |
|---|---|
| `1-beheerder-ledenlijst-*` | Je bent beheerder. Er staat een knop met drie puntjes bij jezelf en bij elk gewoon lid. Bij Iris, ook een beheerder, staat er geen. |
| `2-beheerder-menu-bij-lid-*` | Je tikt bij Daan op de knop. Het menu toont *Beheerder maken* en *Uitzetten*. |
| `3-benoemen-bevestiging-*` | De bevestiging. Die zegt wat Daan daarna kan, dat jij het niet kunt terugdraaien, en dat een beheerder niets meer ziet dan een lid. |
| `4-terugtreden-bevestiging-*` | Je tikt op je eigen rij en kiest *Terugtreden als beheerder*. Je ziet de bevestiging. |
| `5-terugtreden-geweigerd-laatste-beheerder-*` | Je bent de enige beheerder. De server antwoordt `laatste_beheerder`, en de app noemt de uitweg. |
| `6-lid-ledenlijst-*` | Je bent lid. Je ziet dezelfde namen en rollen, maar geen enkele knop, geen code en geen *Team aanmaken*. |
| `7-verlaten-geweigerd-laatste-beheerder-*` | V3: de zin bij *Organisatie verlaten* noemt nu dezelfde uitweg. |
| `8-account-verwijderen-waarschuwing-*` | V4: de waarschuwing bij accountverwijdering verwijst naar *Beheerder maken*. |

Gerenderd met de echte componenten: `app/organisatie/[id].tsx` en `AccountVerwijderen` uit `src/schermen/instellingen/AccountPaneel.tsx`. Dat ging via react-native-web, op de manier van `tests/browser/bundel.ts`. Alleen de Supabase-client is nagemaakt; `api.ts` en de catalogus zijn de echte. Het harnas zelf is niet gecommit, want het levert afdrukken voor een review en geen test. Wat de afdrukken tonen, staat onder test in `tests/render/organisatiebeheer-naad.test.ts` en `tests/render/organisatie-ledenlijst.test.ts`. Op een echt toestel is het niet bekeken.
