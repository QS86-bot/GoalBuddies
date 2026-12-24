# QS8-1066: groep en vieren uit de expertronde (T5)

Gemaakt op 24-12-2026. Per bestand links vóór (`main` @ `3a19091a`, met T6 erin), rechts na (deze tak), met een grijze
streep ertussen. Breedte 390, schaal 2, Chromium, venster 1500 hoog. Uiterlijk B en C-baai, donker en licht. Beide kanten
zijn de echte webexport met een nagebootste Supabase erachter; de groep en de mensen zijn verzonnen. De klok staat op
woensdag 23-12-2026 11:00 in Amsterdam. De plaatjes zijn tot 256 kleuren teruggebracht, dus meet er geen kleur op na.

Het script staat ernaast: `docs/afdrukken/qs8-1066/maak-afdrukken.mjs <export> <uitmap> [scherm]`. Links en rechts zijn met
hetzelfde script en dezelfde gegevens gemaakt.

⚠️ Gemaakt vóór de merge van T1 (QS8-1062, #1100) in deze tak. Die geeft Vandaag drie zones, dus `vandaag-*` ziet er na die
merge anders uit. Wat K08 en K40 eraan toevoegen (de weekviering, de antwoordknoppen onder een por) verandert daar niet door.

## Wat er te zien is

| Bestand | Keuze | Wat er verandert |
|---|---|---|
| `vandaag-*` | K08 | De weekviering staat één keer per eigen week, op de eerste kaart, en de titel wisselt ("Die staat."). Links staat hij twee keer. |
| `vandaag-*` | K40 | Onder een por staan "Ik ga ervoor" en "Bedankt", met "Alleen Robin ziet je antwoord." De gever krijgt een kaart "Robin gaat ervoor." met "Gezien". |
| `groep-*` | K34 | Het groepsscherm begint met een blok "Nu": chat, weekafsluiting en wat er nu op je wacht (hier een verzoek om meer tijd). |
| `groep-geen-toegang-*` | K42 | "Je hebt geen toegang tot deze groep" in plaats van "Deze groep is er niet, of niet voor jou". |
| `groep-nieuw-*` | K37, K38 | De huddledag is ingeklapt en staat op je eigen week-start, met "Wijzigen". De bovenkop is "Nieuwe groep" (in hoofdletters op het scherm). Bij de groepsgrootte staat de tekst van E4. |
| `instellingen-privacy-*` | K41 | De schakelaar heet "Porren van groepsgenoten" en staat aan zolang porren mag. Links heette hij "Niet porren". |
| `instellingen-privacy-overzicht-*` | K09 | Een nieuwe kaart "Wat elke groep van je ziet", per groep met de samenvatting en de link "Wat ziet de groep precies?". Links staat de kaart er niet; daar scrollt het script naar "Niet porren". |
| `uitnodiging-*` | K10 | "Doe mee met Hardloopclub" en één zin over wat de groep ziet; de rest staat achter de link. |
| `uitnodiging-details-*` | K09, K10 | Na een tik op de link: de lijsten "Deze groep ziet" en "Deze groep ziet nooit". Links bestaat de link niet, en is het scherm ongewijzigd. |
| `aanmelden-*` | K10 | Aanmelden met een bewaarde uitnodiging: "Nog één stap en je zit in Hardloopclub." in plaats van de algemene welkomstzin. |

## Wat er niet op staat

- **De viering van een mijlpaal of een afgerond doel** (K08). Die komt alleen bij het afvinken, dus pas na een handeling.
  `tests/render/viering-mijlpaal-qs8-1066.test.ts` toetst haar, met twee week-starts.
- **Wat de gever ziet als je "Bedankt" kiest.** Hetzelfde kaartje met "zegt bedankt voor je por.", getoetst in
  `tests/render/porren.test.ts`.
