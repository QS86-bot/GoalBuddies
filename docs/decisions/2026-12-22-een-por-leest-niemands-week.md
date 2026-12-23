# Een por leest niemands week

**Datum:** 22-12-2026 · **Issue:** QS8-928 · **Migratie:** 0378, gestapeld op 0370 (QS8-925)

## Besluit

Een por is een vast bericht zonder tekst van het ene lid aan het andere. Alleen de ontvanger ziet hem.

| Keuze | Wat | Waarom |
|---|---|---|
| Wie porbaar is | `lid_deelt_met_groep()` uit 0367, zonder eigen regels ernaast | Levende groep, geen organisatie, geen onbekenden, ja van de ontvanger, geen blokkade |
| Waar de knop staat | Bij elk porbaar lid, ook wie al iets deed | Een knop alleen bij wie niets deed vertelt wie dat is |
| Weigeren | Geen ja, blokkade, geen lid en volle ontvanger: alle `nu_niet` | Uitsplitsen verraadt een blokkade of andermans porren |
| Limieten | 1 per paar en 3 per ontvanger per dag van de ontvanger; 5 per gever per dag van de gever, hoogstens 10 per 24 uur | Regel 5; de 24-uursgrens tegen zonewissel |
| Leesbevestiging | Geen; de tabel heeft geen grant | De gever zou anders `gezien_op` lezen |
| Bewaren | Een pg_cron-taak wist elke nacht rijen ouder dan 7 dagen; accountverwijdering neemt alles mee | Opruimen binnen `por()` gaf een deadlock met accountverwijdering, en liet rijen staan van wie nooit meer gepord werd |
| Volle ontvanger | Valt uit `porbare_leden()`, behalve voor wie al porde | Anders is "knop en toch nu_niet" een teller van andermans porren |
| Intrekken | `mijn_porren()` leest het ja opnieuw | Het intrekken geldt ook voor wat al klaarstond |

## Niet porren (besluit Quinten, 22-12-2026)

De ontvanger kan porren uitzetten, los van blokkeren en van het ja. Staat in Instellingen, Privacy.

| Keuze | Waarom |
|---|---|
| Voor iedereen, geen lijst per persoon | De strengste vorm; per persoon is er al blokkeren |
| Eigen tabel `por_uit` zonder clientrechten, twee definer-functies | Een kolom op `profiles` kan een ander lezen |
| `por()` geeft `nu_niet` voor geen ja, blokkade, uit en vol, op één plek ná `al_gepord` en `dagmax` | De gever hoort niet waarom, ook niet op zijn dagmax |
| Niet in `porbare_leden()`, behalve voor wie vandaag al porde | Een knop die altijd weigert is zelf het signaal; een regel die direct na je por verdwijnt ook |
| Klaarstaande porren worden als gezien gemarkeerd | Ze komen niet terug als je weer aanzet |

Die ene uitzondering wijkt af van "`porbare_leden` geeft zo iemand niet terug" (opdracht 22-12): de gever die vandaag al
porde ziet tot de volgende dag "gepord vandaag", zonder werkende knop.

**Besluit Quinten 22-12:** akkoord met die uitzondering. Verdwijnt de regel meteen, dan leest de porder dat als een
reactie op de por. Vanaf de volgende dag verschijnt de knop niet meer.

**Wat overblijft.** Vol is morgen voorbij, uit blijft. Wie een paar dagen kijkt, kan vol dus uitsluiten.

**Wat het verdwijnen prijsgeeft.** Wie porren uitzet, verdwijnt voor iedereen en in elke groep, en blijft weg. Bij een
blokkade verdwijnt iemand alleen voor de blokkeerder en de geblokkeerde; een groepsgenoot ziet de knop nog. Twee
groepsgenoten die vergelijken, kunnen dus afleiden dat iemand porren uitzette (of geen ja gaf), en in het omgekeerde
geval dat het een blokkade is. De schakelaar maakt een blokkade niet zichtbaarder dan hij zonder schakelaar al was.
De schakeltekst zegt de ontvanger dat de knop verdwijnt.

## Wat niet gebouwd is

- **De push.** Een nieuwe uitgaande stroom (grens 1). Komt apart, achter een vlag die `false` geeft, met opt-in en
  alleen bij meldingsrust `direct`. **Gebouwd in QS8-976 (23-12-2026)**, zie
  `docs/decisions/2026-12-23-een-por-belt-hooguit-een-keer-en-zegt-niet-wie.md`.
- **De terugmelding aan de gever** ("die is aan de slag", plus applaus), die het issue wel noemt. Dan wordt het
  uitblijven ervan een signaal over andermans week. Voorgelegd aan Quinten via de orchestrator.

## Aannames

- De gever hoeft zelf geen ja te geven.
- Porren valt onder het ja van tekstversie 1 (QS8-925). Quinten moet dat nog bevestigen.
- De limieten zijn akkoord bevonden door de orchestrator, niet door Quinten.

## Restsignaal

Bij een lid zonder knop weet je niet welke van vier het is: geen ja, een blokkade, niet porren, of vandaag al vol. Maar verdwijnt
iemand voor jou in twee gedeelde groepen tegelijk, of ziet een groepsgenoot de knop wel, dan wijst dat op een
blokkade. Toestemming is per lid en per groep; dit is niet weg te bouwen zonder knoppen die niet werken. Voorgelegd
aan Quinten.
