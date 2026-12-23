# Het weekdoel op het profiel zegt niet hoe het gaat

| | |
|---|---|
| **Status** | Gebouwd 23-12-2026 (QS8-960), migratie 0370. Landt na QS8-955 (0367), QS8-977 (0368) en QS8-925 (0369) |
| **Besluit** | Quinten: V1, V2 en V3 (23-12-2026), DR4 "half" (21-12-2026), h7 (a) en h1 (a) (22-12-2026) |
| **Raakt** | `002-domeinregel7-oppervlakken.md` rij 73 en §7b |

Een groepsgenoot ziet op het profiel de titel, de vloer en het plafond van de lopende week, bij een doel dat aan een
gedeelde groep hangt en van iemand die in díe groep ja zei. Verder niets.

## Keuzes

1. **De functie toont nooit een week die de policy verbergt.** `weekly_goals_select` laat een groepsgenoot geen `missed`,
   `carried`, `cancelled` of `excused` zien. De eerste versie las de status bewust niet, zodat een rij niet verdween
   wanneer een week misging. Dat was fout: de rij verdween al onder RLS, en wie de twee antwoorden naast elkaar legde,
   zag in één keer welke week was opgegeven. Gevonden door de security-review. Nu geldt hetzelfde filter, en voegt de
   functie geen stand toe aan wat al leesbaar was. De prijs is dat een afgesloten week ook op het profiel verdwijnt.
2. **Nul rijen zegt niet waarom, maar alleen binnen deze functie.** Geen ja, geen weekdoel, afgesloten en niets gekoppeld
   geven hetzelfde antwoord, en het scherm zegt dan niets. Wie ook `weekly_goals` leest, kan zien dat iemand geen ja zei
   of hem blokkeerde. Dat volgt uit h7 en toestemming per lid samen; oplossen kan alleen door een van die twee los te laten.
3. **Het ja en de koppeling gelden voor dezelfde groep.** Een ja in groep A opent niets via groep B.
4. **Een RPC en geen policy.** RLS kan geen kolommen beperken, en `lid_deelt_met_groep()` heeft met opzet geen
   client-grant (0369).
5. **Je eigen profiel toont wat je groep ziet.** Zonder ja staat het weekdoel daar dus niet.
6. **Alleen de laatste cyclusstart in het venster van zeven dagen.** Na het verzetten van de startdag vallen er soms
   twee in; dan is alleen de laatste de lopende week. Die week wordt bepaald zonder op de stand te letten.
7. **De poort loopt één keer per groep.** Per koppeling kostte een groot profiel zonder ja ruim een seconde per aanroep.
8. **Laadt het weekdoel niet, dan toont de tab een fout met een herstelknop.** Een lijst zonder weekdoelen zou volledig
   lijken. Eén uitzondering: bestaat de functie nog niet, dan staat het profiel er zoals het was. In de uitrol gaat de
   webclient voor (`docs/DEPLOY.md` §2.5f).

9. **Een gezondheids- of verslavingsdoel staat er pas na bevestiging voor die groep** (V1, Quinten, 23-12-2026). Bevestigd
   bij "beschermd" telt niet meer als de groep daarna open ging, dezelfde regel als `koppelvraag()`.
10. **Een doel zonder antwoord op de gezondheidsvraag staat er ook niet.** Aanname, voorgelegd aan Quinten (V5).

⚠️ **Wat overblijft:** van iemand die ja zei, kan een groepsgenoot via `weekly_goals` een week zien die hier ontbreekt. Dan is
dat doel gevoelig en niet bevestigd, of nog niet beantwoord. Keuze 10 houdt die twee door elkaar; tonen zolang er geen
antwoord is, zou van de ontbrekende week een aanwijzing voor een gezondheidsdoel maken.

## Wat dit niet verandert

`weekly_goals_select` blijft zoals het is (h7). Wat een groepsgenoot daar al kon lezen, kan nog steeds. Deze functie
voegt geen stand toe, maar neemt er ook geen weg.
