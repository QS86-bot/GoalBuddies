# De afspraak van een uitdaging is apart te melden — QS8-948

Vervolg op bevinding M1 uit de security-review van QS8-935: een beheerder schrijft vrije tekst die elk lid ziet,
`meld()` kende alleen een persoon en een chatbericht, en de banner noemde geen schrijver.

## Besluiten van Quinten, 23-12-2026

1. De banner zegt "Geschreven door {naam}", alleen als er een afspraak is.
2. Bij accountverwijdering van de schrijver gaat de tekst mee; datums en uitslag blijven. Na alleen de groep verlaten
   blijven tekst en naam staan.
3. "Afspraak melden" onder de afspraak, voor elk lid behalve de schrijver; het formulier klapt open in de banner.
4. Eigen uitlegtekst: "naar een andere beheerder", en anders bij ons. De bestaande tekst klopte niet, want de gemelde
   is zelf beheerder.
5. De melding bewaart een kopie van de afspraak.
6. Dezelfde vijf redenen. Na een melding verandert er niets voor de anderen.

## Hoe het gebouwd is (migratie 0398)

- `group_challenges.started_by`, gevuld door een trigger, zodat `start_groepsuitdaging()` niet gekopieerd hoefde.
- Een aparte `meld_uitdaging()`: de client geeft alleen de uitdaging die hij zag; schrijver en tekst leest de database.
- `reports.soort` (`lid` of `uitdaging`), zodat de beoordelaar "De gemelde afspraak" leest.
- Het wissen hangt aan `profiles` (`before delete`) en niet aan `verwijder_mijn_account()`, dus elke route raakt hem.

## Aannames en randen

- De bevestigingszin na het versturen en "Deze afspraak staat er niet meer." zijn afgeleid van de goedgekeurde tekst en
  van de bestaande zin voor een verdwenen bericht; Quinten heeft ze niet apart gezien.
- Een beheerder die niet de schrijver is maar de enige andere, beoordeelt de melding. Is de schrijver de
  platformbeheerder en de enige beheerder, dan komt de melding bij niemand aan. Dat gold al voor elke melding (0297).

## Als de melder de enige andere beheerder is

Besluit Quinten, 23-12-2026: zo'n melding gaat ook naar de platformbeheerder. Zonder dat las alleen de melder hem,
terwijl het scherm "gaat naar een andere beheerder" zegt.

Aanname in de uitwerking: de route geldt alleen voor een melding over een afspraak, en alleen als er naast de schrijver
en de melder geen andere actieve beheerder is. Met een derde beheerder kijkt de platformbeheerder niet mee (de les van
0297, K2). Meldingen over een lid of een bericht houden hun twee routes; daar bestaat hetzelfde gat en dat blijft staan.

Daarbij horen twee teksten (besluit Quinten, dezelfde dag): onder de knop "Is er niemand anders die hem kan
beoordelen, dan komt hij bij ons terecht", en bij de platformbeheerder, alleen bij een melding over een afspraak,
"Niemand anders in de groep kan deze melding beoordelen".
