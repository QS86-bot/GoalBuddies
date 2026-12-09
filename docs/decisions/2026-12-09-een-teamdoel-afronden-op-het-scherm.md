# Een teamdoel afronden op het scherm: wat de kaart weet en wat niet

**Datum:** 09-12-2026 · **Issue:** QS8-878 · **Migratie:** 0349 (voorlopig nummer) · **Besluit:** Quinten, V15 t/m V18, telkens A

## Aanleiding

`vraag_teamdoel_afronding()` en `keur_teamdoel_goed()` (0326, QS8-662) stonden op productie zonder aanroeper. Een
teamdoel kon daardoor nooit af, en de teambonus van domeinregel 10 was onbereikbaar (inventaris B32 op QS8-650).
Quinten koos op 09-12 voor eerst een mock-up en dan bouwen. De afdrukken van de mock-up en van het eindresultaat
staan in `docs/afdrukken/qs8-878/`.

## De meting die een migratie nodig maakte

📏 Op productie gelezen (09-12-2026): de kolomgrant op `team_goals` voor `authenticated` bevat de vier kolommen
`afronding_*` niet. Dat is met opzet zo (0326): wie afrondde is een persoon, en rij 46 belooft een afronding zonder
persoon. Het scherm kon dus niet weten of er een aanvraag openstaat, en ook niet of het je eigen aanvraag is.

## De vier besluiten

| | Vraag | Gekozen (A) | Afgewezen |
|---|---|---|---|
| V15 | Hoe weet het scherm de stand? | `teamdoel_afrondstand(id)`: alleen `gevraagd` en `door_mij`, nooit wie of wanneer | tijdstempel in de kolomgrant; geen leespad |
| V16 | Wat zegt het scherm over de bonus? | vooraf één algemene regel; na het afronden niets | daarbij "Jij kreeg 2 punten"; nergens |
| V17 | Een bevestiging bij goedkeuren? | ja: de goedkeuring is definitief en geeft het hele team punten | nee |
| V18 | Een signaal aan teamgenoten? | niet in dit issue; eigen vervolgissue | een systeembericht zonder persoon |

## Keuzes die ik zelf maakte (Beslisbevoegdheid)

- **Geen tijdstip in de leesfunctie.** Een tijdstip plus de chat wijst een persoon aan. Dat is precies de omweg die
  de kolomgrant dichthoudt.
- **Dezelfde lezing als de RPC's.** Een aanvraag van een verwijderd account telt niet, en een teamdoel dat niet
  `active` is heeft geen openstaande aanvraag. Anders toont de kaart een knop waar de RPC `niet_gevraagd` op zegt.
- **Nul rijen voor wie geen lid is**, gelijk aan een verzonnen id. Daardoor is de functie geen orakel op het bestaan
  van een teamdoel. Dezelfde poort (`is_group_member()`) als de twee RPC's, dus een organisatiebeheerder die geen lid
  is leest niets (besluit 36).
- **De melding van een weigering staat boven de kaart, niet in de knop.** Na een weigering herlaadt de kaart. Een
  melding in de knop verdween dan, en na `eigen_afronding` toont de herladen kaart `wachten` met de reden erbij.
- **Nul rijen is `buiten`, niet `geen`** (securityreview, Laag 1, gemeten). Het teamdoel lees je via
  `mag_groep_lezen()`, die een gearchiveerde groep doorlaat. De stand en de RPC's lopen via `is_group_member()`, die
  dat niet doet. Zonder dit onderscheid kreeg een lid van een gearchiveerde teamgroep een knop die de server weigert.
  Een lid van een levende groep krijgt altijd precies één rij, dus de vorm van V15 blijft staan.
- **Een eigen kaart op het bestaande scherm**, `src/schermen/teamdoel/AfrondKaart.tsx`, en geen nieuwe route.
  Intrekken of afwijzen kan niet: daar is geen RPC voor, en dat valt buiten dit issue.
- **Een typebrug** (`teamafronding.tijdelijk.ts`) tot 0349 is uitgerold. Daarna draai je `npm run types:db` en haal
  je de brug weg; `tests/beloftes/typebrug-register.ts` wordt rood zodra de typen de functie kennen.

## Wat getoetst is

- `tests/rls/teamafronding.test.ts`: de naad van het scherm (`afrondweergave()` en de modulefuncties) via de
  leesfunctie en de RPC's tot `points_ledger`. Vier mutaties zijn met de hand gebroken; welke test welke mutatie
  vangt, staat in de kop van dat bestand.
- `src/modules/organisaties/teamafronding.test.ts` en `src/schermen/teamdoel/afrondweergave.test.ts`: elke reden en
  elke toestand.

## Uit de securityreview

Akkoord, zonder Kritiek, Hoog of Middel. Er waren vier Laag-punten:

1. Twee poorten voor lezen en voor de stand. **Opgelost** met `buiten` (zie hierboven), en getoetst.
2. Het omslagmoment is te pollen. Staat als dossierrij in `docs/ENGINEER-REVIEW.md` (QS8-885).
3. Er was geen test voor een oud-lid en een gearchiveerde groep. **Toegevoegd**.
4. De zin over de bonus beloofde meer dan de server in randgevallen geeft: een ontkoppeld aandeel, of iemand die de
   organisatie verliet. Dat is wat een mens beloofd wordt (grens 1). **Quinten koos op 09-12-2026 optie A:** "Wie bij
   de afronding een gekoppeld aandeel heeft, krijgt eenmalig 2 punten, hoogstens één keer per kwartaal."


## Wat niet besloten is

- Een signaal dat er een aanvraag wacht (V18): een vervolgissue.
- Een aanvraag intrekken: QS8-884 (besloten: ja). Afwijzen: besloten nee.
