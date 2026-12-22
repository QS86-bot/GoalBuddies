# Een uitdaging is een aftelling en één groepstotaal

**Datum:** 22-12-2026 · **Issue:** QS8-935 (EPIC QS8-923, functie 8, variant a) · **Migratie:** 0367

## Wat er is

Een beheerder start in Groepsbeheer een uitdaging van 4 tot 13 weken. Boven de groepspagina staat dan een banner met de
aftelling, de week en de afspraak van de groep. Na afloop staat er één getal: hoeveel weekdoelen de groep in die periode
samen haalde.

⚠️ **Het heet "uitdaging" en niet "seizoen".** `groups.season_cadence` (0112) bestaat al en is iets anders: kalendermaanden
of kwartalen, automatisch, met een bericht in de chat. Twee dingen met één naam zijn niet uit te leggen.

## Wacht op een besluit

⚠️⚠️ **Regels (a): aanname, wacht op besluit Quinten.** De afspraak is vrije tekst van de beheerder, hoogstens 280 tekens,
te zetten bij de start en daarna vast. Eronder staat voor iedereen: *"Dit is een afspraak van jullie groep. De app houdt
niets bij en dwingt niets af. Zet er geen geldbedrag in."* Wat een groep zichzelf belooft raakt grens 1, dus de keuze ligt
bij Quinten. **Deze wijziging landt niet vóór dat antwoord**; kiest Quinten anders, dan wordt ze vóór de merge aangepast.

⚠️ De app kan een geldbedrag in vrije tekst niet herkennen en doet ook niet alsof. De zin is een verzoek en geen grendel;
domeinregel 5 (nooit geld) blijft gehouden doordat de app nergens iets int, bijhoudt of verschuldigd maakt.

## De keuzes

1. **De database is de grens.** `group_challenges` heeft geen grant en vier policies op `false`. Erin gaat het via
   `start_groepsuitdaging()` en `stop_groepsuitdaging()` (alleen een beheerder, met bevestiging en een rij in
   `group_events`), eruit via `groepsuitdaging()`. Een tabelpolicy was hier te weinig: de uitslag nul moet achterblijven,
   en RLS kan geen kolommen beperken.
2. **De klok van de groep, op één plek.** Het scherm rekent de periodestart met `groupPeriod()`; de database toetst hem op
   de huddledag en op `groepsdatum()`, zoals `zet_huddledag()` (0208). Precies twee data komen erdoor: het begin van de
   lopende groepsweek en dat van de volgende.
3. **Verzet een beheerder de huddledag, dan blijven de datums staan.** Ze zijn al aan de groep getoond. De week telt terug
   vanaf het einde, zodat er nooit "week 5 van 4" staat.
4. **De uitslag telt goedgekeurde weekdoelen, veertien dagen na het einde, en staat dan vast.** Eerder tellen mist weken
   die op goedkeuring wachten; doorlopend tellen kan dalen (domeinregel 10). De eerste lezer na die termijn legt hem vast.
5. **Nul wordt niet genoemd.** De banner zegt dan "De uitdaging is afgerond".
6. **Geen tussenstand.** Een getal dat onderweg achterblijft, is een achterstand voor iedereen zichtbaar.
7. **Stoppen kan tot en met de laatste dag, geeft geen uitslag en maakt geen bericht.** Daarna weigert de database, anders
   wist een beheerder de uitslag van zijn groep.
8. **Nooit in een teamgroep of een automatische groep**, zoals het klassement (A57). Een vindbare groep mag wel.

## Aannames

- 4 tot 13 weken; starten alleen in de lopende of de volgende groepsweek; één tegelijk; een geplande is al zichtbaar.
- Een uitslag blijft vier weken boven de groep staan, of tot de volgende uitdaging.
- ⚠️ De uitslag hangt af van wie er lid en gekoppeld is als hij vastgelegd wordt. Wie daarvóór vertrekt of ontkoppelt,
  telt niet mee: ontkoppelen trekt de toestemming in. Leest niemand de groep in die tijd, dan schuift dat moment mee.
- Een slapende groep mag een uitdaging starten; dat maakt hem niet wakker.
- Wie zijn account opzegt, laat de afspraak staan die hij als beheerder typte: een tekst van de groep, zonder afzender. De
  rij in `group_events` verliest de naam (`on delete set null`).

## Wat er getoetst is

`tests/rls/groepsuitdaging.test.ts` (echte JWT's, twee huddledagen, en de naad tussen de klok van het scherm en die van de
database), `tests/render/uitdaging.test.ts` (van knop tot banner), `src/modules/buddies/uitdaging-vorm.test.ts`,
`src/modules/buddies/uitdaging-aftelling.test.ts` en `tests/beloftes/uitdaging-redenen.test.ts`. Elke grendel in de drie
functies is met de hand gebroken: 31 mutaties, elk rood op de bedoelde test. Eén overleefde eerst (de teamtoets in de
lezer): de maker van een team is er geen lid van, dus ving de ledenpoort hem af. De test zet er nu een echt teamlid in.
