# Afdrukken van het bericht bij een veranderde goedkeuringsregel — QS8-1048

Gemaakt op 23-12-2026 van tak `quintenstrijdonk/qs8-1048-een-groep-die-na-het-indienen`, met nog niet gecommitte wijzigingen in de werkmap. Er is één toestand, op 390 en 1280 px, licht en donker. Gemaakt in Chromium, schaal 2, en teruggebracht tot 128 kleuren. Er is geen mock-up.

| bestand | toestand | wat er gerenderd is |
|---|---|---|
| `1-regel-veranderd-{390,1280}-{licht,donker}.png` | De groepschat met het systeembericht `approval_rule_changed` van Sanne, tussen twee gewone berichten. | **niet het hele groepsscherm**: de echte `ChatRegel` en de echte `systeemberichtTekst()` in een `Screen` |
| `1-regel-veranderd-390-licht-en.png` | Hetzelfde in het Engels. | idem |

**Hoe het gemaakt is.** Via react-native-web, op de manier van `tests/browser/bundel.ts`. Nagemaakt zijn alleen:
- de router;
- de veilige zone (`react-native-safe-area-context`);
- de pictogrammen en `react-native-svg`.

`ChatRegel`, `Screen`, `systeemberichtTekst()`, het thema (het standaarduiterlijk B) en de catalogus zijn de echte. De gewone berichten, de namen en de groepsnaam zijn verzonnen invoer. Er is geen Supabase-client of sessie aan te pas gekomen. De pictogrammen zijn een lege stub, dus de terugknop en de rondjes in het menu zijn leeg. Het applaus dat op het echte scherm onder een systeembericht kan staan, is niet meegerenderd. Het harnas zelf is niet gecommit: het levert afdrukken voor een review en geen test.

De tekst staat onder test in `src/modules/buddies/systeemberichten.test.ts` (noemt de persoon, geen regel en geen getal; niet de zin woord voor woord). Dat de database het bericht plaatst, staat in `tests/rls/quorum-belofte.test.ts`. Op een echt toestel is het niet bekeken.
