# De nachtuilvraag: gisteren telt tot 08:00

**Datum:** 21-12-2026 (gebouwd 22-12-2026)
**Issue:** QS8-930, functie 1 van QS8-923, variant (c). Sluit de nachtuilmarge van QS8-253 af.
**Status:** gebouwd, geen migratie.
**Besluit Quinten 22-12:** afdrukken akkoord (`docs/afdrukken/qs8-930/`).

## Wat er gebouwd is

Open je de app vóór 08:00 in je eigen tijdzone en heb je gisteren nog niets
afgevinkt, dan toont Vandaag de kaart **"Heb je gisteren nog iets gedaan?"**.
Per ritme-weekdoel staat er een knop die gisteren afvinkt. Valt gisteren in de
vorige week (net na het weekeinde), dan noemt de kaart ook de weekdoelen zonder
ritme die nog openstaan, met de verwijzing naar hun eigen kaart om ze af te ronden.
Staan er alleen zulke weekdoelen, dan is de kop **"Heb je vorige week nog iets
gedaan?"**.

- `nachtuilVenster(klok, nu)` in `src/shared/time/nachtuil.ts` levert gisteren,
  de cyclus van gisteren en of dat de vorige cyclus is. Vanaf 08:00 geeft hij `null`.
- `nachtuilVraag()` in `src/schermen/vandaag/nachtuil-vorm.ts` beslist wat de
  kaart toont.
- `NachtuilKaart` in `src/schermen/vandaag/NachtuilKaart.tsx` staat op Vandaag
  onder de meldingen.
- `useNachtuilWeg()` in `src/shared/ui/voorkeuren.ts` onthoudt een "Nee" per
  gebruiker, voor die ene gisteren, op het apparaat.

## Waarom er geen migratie nodig is (gemeten)

1. **Gisteren afvinken kon al.** `afvinking_binnen_de_cyclus()` staat alleen in
   0140 en toetst alleen of `local_date` binnen de zeven dagen van het weekdoel
   valt. Hij kijkt niet naar "nu". 📏 `tests/rls/nachtuil.test.ts` vinkt gisteren
   af op het weekdoel van gisterens week, in twee tijdzones en met twee
   weekstarts, en wordt rood als die grens één dag krapper staat.
2. **De vorige week is om 08:00 nog open.** De rollover sluit een week pas na
   `GRACE_HOURS` (12 uur) na de wissel, via `closableUserCycle()`. Om 08:00 lokaal
   zit je daar altijd binnen, ook op een nacht met een zomertijdwissel.
   📏 `src/shared/time/nachtuil.test.ts` legt voor elk uur van 0 tot 8, twee weken
   lang, in twee zones en met twee weekstarts vast dat de week van gisteren de
   afsluitbare week is.
3. **Een weekdoel zonder ritme rond je af zoals altijd.** De kaart dient zelf
   niets in. Hij verwijst naar de bestaande kaart, die in de coulance de vorige
   week al toont (QS8-51).

## De grenzen die niet versoepeld zijn

- **Geen tweede pad naar punten.** De knop is `vinkDagAf()`, dezelfde route als
  de dagknop op de weekdoelkaart. Er wordt geen punt geboekt en geen voltooiing
  geschreven; punten ontstaan bij afronden en goedkeuren (domeinregel 10).
  📏 De RLS-toets eindigt met een lege `points_ledger` na het afvinken.
- **Append-only blijft staan.** Er wordt niets overschreven; een afvinking is een
  nieuwe rij (domeinregel 6).
- **De weekpas blijft de weekpas.** Een gemiste week die de rollover al sloot,
  red je met het achteraf-venster van de weekpas (rij 65). Die beschermt de reeks
  en niet het punt. De nachtuilvraag komt vóór de rollover en raakt de weekpas niet.
- **Tijd alleen via `shared/time`** (correctheidsregel 7). De kaart rekent geen
  dag of week zelf uit.
- **Privé** (domeinregel 7, rij 69 in `docs/decisions/002-domeinregel7-oppervlakken.md`).
  Alleen de eigenaar ziet de kaart. Er komt geen bericht, geen melding en geen
  realtime bij. AVG: er komt geen nieuw gegeven bij; de "Nee" blijft op het apparaat.

## Aannames

1. **"Tot 08:00" is de wandklok**, niet acht uur na middernacht. Op een nacht met
   een zomertijdwissel duurt het venster daardoor zeven of negen echte uren.
2. **Een ritme-weekdoel dat zijn plafond al haalde, komt niet in de vraag.** Een
   extra dag verandert het niveau niet.
3. **"Niets afgevinkt" betekent: bij geen enkel weekdoel.** Een Dagzet telt niet
   mee; die is aanwezigheid zonder gevolg (domeinregel 9).
4. **Na een afvinking in de kaart blijft de kaart staan** tot "Klaar", zodat je
   meer doelen kunt afvinken. Anders verdween hij na de eerste tik.
5. **Een fout bij het ophalen van gisterens afvinkingen** levert in
   `fetchAfgevinktOp()` een lege verzameling op, en dan kan de vraag ten onrechte
   verschijnen. Dat is onschadelijk: een tweede afvinking op dezelfde dag geeft
   `23505` en telt als gelukt.
6. **Een "Nee" geldt per apparaat.** Over toestellen heen is een kolom en dus een
   eigen besluit.

7. **"Tot 08:00" is een grens van het scherm, niet van de database.** Het venster
   wordt uitgerekend als Vandaag tekent; wie het scherm na 08:00 open laat staan,
   ziet de kaart nog. De database stond gisteren afvinken altijd al toe, dus dat is
   geen nieuw pad (security-review L4).

## Security-review

Akkoord, geen kritieke of middelzware bevindingen. Twee lage zijn weggezet in
`docs/ENGINEER-REVIEW.md` met hun voorwaarde: de afvinkgrens kent geen "nu"
(bestaand sinds 0140, eigen issue QS8-944, niet door deze feature erger), en het
"Nee" blijft op het apparaat staan na uitloggen.

## Wat er bewust níet in zit

- **De dagreeks en de dagpas** uit QS8-253. Die bestaan niet; zie
  `docs/decisions/2026-09-04-de-dagreeks.md`. De nachtuilmarge is hier een
  eigenschap van de vraag en van de afvinkgrens, niet van een reeks.
- **Een melding.** De vraag verschijnt alleen als je de app opent.

## Een bestaande fout die deze feature zichtbaar maakt

In de coulance laadt Vandaag de weekdoelen van de vorige week
(`useWeek()` in `src/schermen/vandaag/useVandaag.ts`), maar de afvinkingen van de
huidige week (`useKaartdata()`), en `KaartenLijst` in `delen.tsx` geeft
`v.cyclus.startDate` mee als `cyclusStart`. Een ritme-kaart van vorige week toont
op maandagochtend daardoor te weinig dagen, ook nadat je gisteren via deze vraag
afvinkte. De afvinking zelf landt goed. Dat is QS8-942 en is hier niet
meegenomen, omdat het een ander issue is (één branch per issue).

## Voor de engineer-review

De nachtuilmarge rust op twee bestaande feiten: de trigger in 0140 kijkt niet naar
"nu", en de rollover wacht 12 uur. Zakt `GRACE_HOURS` onder 9, dan vraagt de app op
de ochtend van de weekwissel naar een week die al dicht is. De toets *de coulance is
ruimer dan het venster* is daar de grendel op.
