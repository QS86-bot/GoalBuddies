# Een uitdaging is een aftelling en één groepstotaal

**Datum:** 22-12-2026 · **Issue:** QS8-935 (EPIC QS8-923, functie 8, variant a) · **Migratie:** 0367

## Wat er is

Een beheerder start in Groepsbeheer een uitdaging van 4 tot 13 weken. Boven de groepspagina staat dan een banner met de
aftelling, de week en de afspraak van de groep. Na afloop staat er één getal: hoeveel weekdoelen de groep in die periode
samen haalde.

⚠️ **Het heet "uitdaging" en niet "seizoen".** `groups.season_cadence` (0112) bestaat al en is iets anders: kalendermaanden
of kwartalen, automatisch, met een bericht in de chat. Twee dingen met één naam zijn niet uit te leggen.

## Besluit Quinten 22-12

Genomen via de keuzepagina en doorgegeven door Orchestrator B: de regels (a), de uitslag (a), en akkoord op de afdrukken in
`docs/afdrukken/qs8-935/`. Alle drie zoals gebouwd.

**Regels (a): vrije tekst.** De afspraak is vrije tekst van de beheerder, hoogstens 280 tekens,
te zetten bij de start en daarna vast. Eronder staat voor iedereen: *"Dit is een afspraak van jullie groep. De app houdt
niets bij en dwingt niets af. Zet er geen geldbedrag in."* Wat een groep zichzelf belooft raakt grens 1, dus die
keuze was aan Quinten.

**Uitslag (a): een getal vanaf 1, en anders "afgerond" zonder getal.** Het strengere alternatief, alleen een getal bij
drie of meer bijdragers, is voorgelegd en niet gekozen.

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
   die op goedkeuring wachten; doorlopend tellen kan dalen (domeinregel 10). De eerste lezer na die termijn legt hem vast. Een week telt
   alleen als het doel uiterlijk op haar laatste dag aan de groep hing: wie na afloop lid wordt en een oud doel koppelt,
   verandert de uitslag niet. Daarom een eigen telling en niet `seizoensrecap_cijfers()`.
5. **Nul wordt niet genoemd.** De banner zegt dan "De uitdaging is afgerond".
6. **Geen tussenstand.** Een getal dat onderweg achterblijft, is een achterstand voor iedereen zichtbaar.
7. **Stoppen kan tot en met de laatste dag, geeft geen uitslag en maakt geen bericht.** Daarna weigert de database, anders
   wist een beheerder de uitslag van zijn groep. Stoppen verwijdert de rij, met de afspraak.
   **De afspraak blijft niet langer staan dan hij getoond wordt.** Hij is vrije tekst en kan over een persoon gaan. De
   dagelijkse taak `dagjob-uitdagingen` (`pg_cron`, 03:20 UTC) wist hem na de laatste dag, en 42 dagen na het einde de
   hele rij. De lezer wist hem ook, als tweede net. Alleen dat was te weinig: een groep die niemand opent,
   hield zijn tekst dan. ⚠️ Een groep die tijdens een uitdaging gearchiveerd wordt, houdt de tekst tot het geplande einde
   (hoogstens veertien weken) en toont hem niet: heropenen kan, en dan loopt de uitdaging door.
8. **Nooit in een teamgroep of een automatische groep**, zoals het klassement (A57). Een vindbare groep mag wel.

9. **Het regelbesluit van 21-12-2026 (QS8-923) verandert hier niets.** Dat opent benoemde oppervlakken per lid; deze
   uitdaging staat er niet bij en blijft een groepstotaal zonder namen, zonder toestemmingsvraag.

## Aannames

- 4 tot 13 weken; starten alleen in de lopende of de volgende groepsweek; één tegelijk; een geplande is al zichtbaar.
- Een uitslag blijft vier weken boven de groep staan, of tot de volgende uitdaging. De database geeft hem daarna ook niet
  meer terug.
- ⚠️⚠️ **Restrisico, aanvaard (besluit Quinten 22-12): "afgerond" zonder getal is te lezen als nul.** Wie weet dat er anders een getal staat,
  weet dat niemand iets haalde, en in een groep van twee dus ook de ander niet. Wegzwijgen (zoals de seizoensrecap) lekt
  hetzelfde, want de groep zag de uitdaging lopen. Strenger kan: alleen een getal bij drie of meer bijdragers. Dan ziet
  een groep van twee nooit een getal en zegt het ontbreken niets. Een lid kan goedgekeurde weken van gekoppelde doelen
  vandaag al per doel lezen (`weekly_goals_select`), dus dit opent geen nieuw gegeven.
- ⚠️ De uitslag hangt af van wie er lid en gekoppeld is als hij vastgelegd wordt. Wie daarvóór vertrekt of ontkoppelt,
  telt niet mee: ontkoppelen trekt de toestemming in. Opnieuw
  koppelen haalt de eerdere weken niet terug. Wie daarna vertrekt of zijn account opzegt, blijft in het getal
  zitten tot het na zes weken verdwijnt; het noemt niemand. Leest niemand de groep in die tijd, dan schuift dat moment mee.
- Een slapende groep mag een uitdaging starten; dat maakt hem niet wakker.
- Wie zijn account opzegt, laat de afspraak staan die hij als beheerder typte: een tekst van de groep, zonder afzender. De
  rij in `group_events` verliest de naam (`on delete set null`).

## Wat er getoetst is

`tests/rls/groepsuitdaging.test.ts` (echte JWT's, twee huddledagen, en de naad tussen de klok van het scherm en die van de
database), `tests/render/uitdaging.test.ts` (van knop tot banner), `src/modules/buddies/uitdaging-vorm.test.ts`,
`src/modules/buddies/uitdaging-aftelling.test.ts` en `tests/beloftes/uitdaging-redenen.test.ts`. Elke grendel in de vier
functies is met de hand gebroken: 47 mutaties, elk rood op de bedoelde test. Eén overleefde eerst (de teamtoets in de
lezer): de maker van een team is er geen lid van, dus ving de ledenpoort hem af. De test zet er nu een echt teamlid in.

## Wat de security-review vond

Geen gat in de autorisatie. Verwerkt: de bewaarde afspraak (punt 7), instroom na afloop in de uitslag (punt 4), het
venster van 42 dagen in de database, en een afspraak die als niets rendert of uit regeleinden bestaat. Niet verwerkt en in
`docs/ENGINEER-REVIEW.md` gezet: de afspraak is niet los te melden (QS8-948), stoppen maakt geen bericht, en `group_events` bewaart
wie startte en stopte. De nul staat hierboven als restrisico.
