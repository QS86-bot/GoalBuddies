# Het weekdoel op het profiel zegt niet hoe het gaat

| | |
|---|---|
| **Status** | Gebouwd 23-12-2026 (QS8-960), migratie 0373. Landt na QS8-955 (0367), QS8-977 (0368) en QS8-925 (0370) |
| **Besluit** | Quinten: V1 t/m V7 (23-12-2026), DR4 "half" (21-12-2026), h7 (a) en h1 (a) (22-12-2026) |
| **Raakt** | `002-domeinregel7-oppervlakken.md` rij 73 en §7b |

Een groepsgenoot ziet op het profiel de titel, de vloer en het plafond van de lopende week, bij een doel dat aan een
gedeelde groep hangt en van iemand die in díe groep ja zei. Verder niets.

## Keuzes

1. **De functie toont nooit een week die de policy verbergt.** `weekly_goals_select` laat een groepsgenoot geen `missed`,
   `carried`, `cancelled` of `excused` zien. De eerste versie las de status bewust niet, zodat een rij niet verdween
   wanneer een week misging. Dat was fout: de rij verdween al onder RLS, en wie de twee antwoorden naast elkaar legde,
   zag in één keer welke week was opgegeven. Gevonden door de security-review. Nu geldt hetzelfde filter, en voegt de
   functie geen stand toe aan wat al leesbaar was. De prijs is dat een afgesloten week ook op het profiel verdwijnt.
   ⚠️ **Eén benoemde uitzondering, besluit Quinten 23-12-2026 (optie (c), reactie op QS8-960).** Sinds 0420 (QS8-969)
   verbergt de policy een week op `todo` in een beschermde groep, ook bij een ja. Het profiel toont die lopende week bij
   een ja toch, per doel. De toestemmingstekst belooft dat per lid al ("of je deze week al iets hebt afgevinkt of
   ingediend, of nog niet"); het verschil is de korrel. Zonder ja geen `todo`, en na de sluiting niets wat 0420
   verbergt. Gevonden door de batch van ronde 2; rij 94 in 002.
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

9. **Wacht één gezondheids- of verslavingsdoel op een bevestiging, dan verdwijnen de weken van dat lid in al zijn groepen**
   (V1, V6 en V7, Quinten, 23-12-2026). Eerst verdween alleen dat doel, daarna alleen die groep. Beide wezen het doel aan:
   met één doel in de groep is "alles" dat doel, en wie twee groepen deelt kan het uitrekenen. Twee keer gevonden door de
   security-review.
10. **Een doel zonder antwoord op de gezondheidsvraag telt hetzelfde** (V5, Quinten, 23-12-2026). De prijs: het profiel blijft
    leeg tot iemand de vraag beantwoordde voor al zijn lopende doelen in groepen waar hij ja zei.
11. **Een eerdere bevestiging blijft op het profiel gelden als een beheerder de groep open zet** (V7). Het profiel toont in een
    open groep hetzelfde als in een beschermde, nooit een gemiste week. #977 vraagt het lid wel opnieuw. Ook archiveren
    en vindbaar maken halen de stop er niet af, hoewel ze het ja wissen: het laatste eigen antwoord uit
    `groep_toestemming_events` telt, tot het lid het zelf terugneemt. Een knop van een ander mag het antwoord niet uitlokken.
12. **Een afgesloten week verdwijnt ook hier** (V4, Quinten, 23-12-2026), zie keuze 1.

⚠️ **Wat overblijft:** wordt het wachtende doel bevestigd, ontkoppeld, afgerond of gestopt, of wordt het lid uit die groep
gezet, dan komen de weken op dat moment terug. Wie dat ziet gebeuren, kan een verband vermoeden, en
na uitzetten het doel aanwijzen als er maar één alleen in die groep hing. Een doel dat gestopt is laten
tegenhouden zou de weken voorgoed verbergen.

## Wat dit niet verandert

`weekly_goals_select` blijft zoals het is (h7). Wat een groepsgenoot daar al kon lezen, kan nog steeds. Deze functie
voegt geen stand toe, maar neemt er ook geen weg.
