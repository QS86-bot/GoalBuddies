# Zelf een notitie of foto delen is één rij per ding

| | |
|---|---|
| **Status** | Gebouwd 23-12-2026 (QS8-962, 929-H), migratie 0423. Landt na 0419 (QS8-954), 0370 (QS8-925) en 0367 (QS8-955) |
| **Besluit** | Quinten, 23-12-2026: vraag 1 tot en met 9, alle negen (a) |
| **Raakt** | `002-domeinregel7-oppervlakken.md` rij 93 · domeinregel 4 ("half") en 7 |

## Wat besloten is

1. Je kiest bij het afronden, standaard uit, en je kunt het later aanpassen.
2. Notitie en foto zijn twee schakelaars.
3. Je kiest per groep; geen groep staat vooraf aan.
4. De groep ziet het pas als de week is goedgekeurd.
5. Het staat in een blok op de groepspagina, 7 dagen lang. Daarna sluit ook de database.
6. Een nieuw lid ziet alleen wat na zijn aansluiting zichtbaar werd. Na een nieuw ja is het oude weer zichtbaar.
7. De toestemmingstekst zegt dat je zelf een notitie of foto kunt delen; de tekstversie blijft 1.
8. Zonder ja zie je geen schakelaar, wel één zin over waar je dat aanzet.
9. Bij een gezondheids- of verslavingsdoel mag delen, met een extra zin.
10. **Een gevoelig doel deelt pas met een groep waarvoor het delen bevestigd is** (besluit Quinten 23-12-2026 op
    QS8-962, migratie 0427 in de batch van ronde 2). `zet_weekdeling()` weigert dan met `not_confirmed`, en het scherm
    zegt waar je bevestigt (`delen.niet_bevestigd`; afdrukken in `docs/afdrukken/qs8-962-bevestiging/`).
11. **Wat al gedeeld was, blijft verborgen tot het doel voor die groep bevestigd is** (besluit Quinten 23-12-2026, op
    het voorstel van de batch). Een doel kan gevoelig wórden nadat er al gedeeld is; `zichtbare_delingen()` toetst
    hetzelfde, dus de lijst en de foto sluiten allebei. Bevestigen maakt het weer zichtbaar binnen de zeven dagen.
12. **Een bevestiging bij "beschermd" dekt geen open groep** (V5, 22-12-2026), ook voor het delen: gaat de groep open,
    dan sluit het tot je opnieuw bevestigt. Zelfde regel als `koppelvraag()` in de app.
13. **Een doel zonder antwoord op de gezondheidsvraag mag delen** (besluit Quinten 23-12-2026, op M2 van de
    security-review van de batch). Alleen "ja, gevoelig" vraagt een bevestiging. De profielkaart (0373) houdt zo'n doel
    wel dicht; dat verschil is gekozen.

⚠️ **De tekst van vraag 7 wijkt af van de letter die is voorgelegd.** Die zei "je notities en foto's blijven van jou". Dat
is niet waar, want een beoordelaar leest ze zolang de week op een oordeel wacht. `src/shared/i18n/beloftes.test.ts` weigert
die zin ook. Er staat nu: "Je notities en foto's ziet de groep alleen zolang een week op een oordeel wacht, of als je er
zelf een deelt. Je persoonlijke puntentotaal blijft altijd van jou." Besluit Quinten, 23-12-2026, tweede ronde. De zin
"Ook wie later lid wordt, ziet dit" is er op zijn besluit uit.

## Wat hier gekozen is

1. **Eén rij per (voltooiing, groep, soort), geen vinkjes in een kolom.** Geen rij is niet gedeeld, en intrekken wist. De
   notitie en de foto hebben zo elk een eigen termijn: op dag 5 je foto erbij zetten verlengt je notitie niet.
2. **De rij hangt met een foreign key aan de koppeling.** Ontkoppelen neemt haar mee, zonder trigger.
3. **Eén voorwaarde, `zichtbare_delingen()`**, gelezen door de lijst én door de opslagpolicy. Alleen het vinkje van de foto
   opent het bestand.
4. **De termijn begint als de groep het kan zien:** bij het delen, of bij de goedkeuring als die later komt. Een trigger op
   `weekly_goals.status` zet dat moment. Er zijn meer wegen naar `approved` (een buddy, de automaat van 0267), en een
   trigger ziet ze allemaal. Een ingetrokken en opnieuw gegeven goedkeuring begint geen nieuwe termijn.
5. **Intrekken kent geen voorwaarden.** Aanzetten vraagt een ja, een koppeling en een ingediende week; uitzetten niets.
6. **Geen spoor van het delen.** Het is een keuze over je eigen inhoud, geen verplichting; een spoor zou bewaren wat iemand
   juist wilde weghalen.

7. **Een tik stuurt alleen de schakelaar die je aanraakt**, met de indiening die het scherm toonde. Anders zet een paneel dat
   nog openstaat op een tweede toestel een ingetrokken foto weer aan (security-review M1).

Verlopen rijen worden niet opgeruimd. Alleen de eigenaar kan ze lezen; zie `docs/ENGINEER-REVIEW.md`.

## Wat niet gemeten is

* De opslag is getoetst op de leespolicy van `storage.objects`, in de rol van de kijker. De echte Storage-server van
  Supabase draait lokaal niet; dat een ondertekende URL na 60 seconden dicht is, is een aanname over Supabase.
* `for share` in `zet_weekdeling()` voorkomt dat een gelijktijdige goedkeuring een deling zonder begin achterlaat. Daar is
  geen toets met twee sessies voor.
