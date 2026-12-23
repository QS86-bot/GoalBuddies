# De voorzet van /doel/plan naar /doel/nieuw

**22-12-2026 (QS8-946).** Besloten onder *Beslisbevoegdheid*.

## Wat er aan de hand was

`app/doel/plan.tsx` stuurde `?titel=&datum=` mee naar `/doel/nieuw`, en dat scherm las ze niet. De gebruiker las op
`/doel/plan` *"Wat je hierboven typte, nemen we mee"* en kwam daarna op een leeg formulier.

## Keuze: vooraf invullen

Het zijn geen restanten: de tekst op het scherm belooft het, en de kop van `plan.tsx` ook. De parameters weghalen had
die belofte dus alleen netter gebroken.

- Schrijver en lezer staan samen in `src/modules/goals/doelvoorzet.ts`, zodat de parameternamen op één plek staan.
- Elk veld wordt apart gevalideerd met Zod. Wat niet klopt wordt een leeg veld, zonder melding; het andere veld blijft.
- Een datum telt alleen als hij bestaat en na vandaag ligt, in de tijdzone van de gebruiker en via `shared/time`.
- Een te lange titel gaat wel mee. Afkappen zou stil tekst weggooien; bij het bewaren volgt de gewone melding.
- Een regelovergang wordt een spatie, want de titel is één regel.
- Wat de gebruiker op het formulier doet wint, ook leegmaken.
- Er wordt niets vanzelf bewaard: een link kan een formulier vullen, geen doel aanmaken.

**Bijwerking die al bestond:** de titel staat in het adres, en dus in de browsergeschiedenis. Dat deed `plan.tsx` al.

## Gemeten

De naadtest `tests/render/plan-geeft-door-aan-nieuw.test.ts` rendert beide echte schermen met het adres ertussen. De
router is daar een mock. Daarom is dezelfde route ook in Chromium gelopen, op de echte webexport met een nagebootste
backend: `Fit & sterk: 100% een halve marathon lopen` komt heel aan, ook na herladen, en een verlopen datum blijft leeg.
Op iOS en Android is het niet gemeten.

IJKING, met de hand, één mutatie tegelijk op een groene basis van 18 tests:

| Gebroken | Rood |
|---|---|
| `nieuw.tsx` leest de parameters niet | naadtest: ingevuld en bewaard; na een herlading |
| `plan.tsx` stuurt niets mee | naadtest: ingevuld en bewaard |
| lezer verwacht een andere naam dan `datum` | dezelfde twee, plus zes in `src/modules/goals/doelvoorzet.test.ts` |
| leeggemaakt veld valt terug op de voorzet | naadtest: wat je wijzigt wint |
| datum als beginwaarde van de state | naadtest: na een herlading |
| geen toekomstgrens | `src/modules/goals/doelvoorzet.test.ts`: gisteren, vandaag |
| titel niet geëncodeerd | naadtest: ingevuld en bewaard; twee in `src/modules/goals/doelvoorzet.test.ts` |
| regelovergang niet vervangen | `src/modules/goals/doelvoorzet.test.ts`: regelovergang |
