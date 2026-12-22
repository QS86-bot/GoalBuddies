# Een scherm is van het account dat het laadde

**Datum:** 22-12-2026 · **Issue:** QS8-961 · **Status:** gebouwd

## Wat er misging

Logt B in op een apparaat waar A nog open stond, dan zag B gegevens van A. Gemeten op de webexport met een
nagebootste server:

| Waar | Wat B zag | Hoe lang |
| -- | -- | -- |
| Profiel | de naam van A | tot het profiel van B binnen was |
| Beoordelen | de wachtrij van A: buddy, doel en weekdoel | tot je weggaat |
| Groep | de groepsnamen van A | tot je weggaat |

Mislukte het profiel van B, dan rekende Vandaag door met de tijdzone en de weekstart van A.

Bij Beoordelen en Groep gebeurt dit als het tabblad het uitlogbericht mist. Supabase leest de opslag opnieuw zodra een
tabblad weer in beeld komt, en meldt dan alleen dat B er is. Dat missen is nagebootst; hoe vaak het echt gebeurt, is niet
gemeten.

## Besluit

- **`PerAccount` hangt als `screenLayout` op de twee navigators** (`app/_layout.tsx` en `app/(tabs)/_layout.tsx`). Elk scherm
  dat onder A geladen is, begint opnieuw zodra het user-id dat van B is, in dezelfde render. De effecten van het oude scherm
  worden opgeruimd, dus een laat antwoord van A landt nergens.
- **`ProfielProvider` geeft alleen een profiel met het id van de huidige gebruiker.** Laden en fout horen ook bij één
  gebruiker. Een opslag van A die na de wissel terugkomt, telt niet meer.
- **De toets is het user-id en niet het uitlogbericht.**

## Wat is afgewogen

- **Per scherm `userId` in de `deps`.** Afgewezen: Groep had lege `deps` en niemand had dat gezien. Het volgende scherm
  vergeet het weer. Bovendien blijven de oude rijen dan staan tot de nieuwe er zijn.
- **De hele navigator opnieuw beginnen.** Afgewezen: dan verdwijnt ook de route, en begint elk scherm opnieuw bij de
  eerste keer inloggen.
- **De pagina herladen.** Werkt alleen op web.

Inloggen vanuit niets en een vernieuwde sessie van hetzelfde account laten het scherm staan. Er gaat dus geen invoer verloren
bij een tokenvernieuwing.

## Wat dit niet dekt

De security-review vond geen nieuw lek, wel vijf dingen die al bestonden. Ze staan in `docs/ENGINEER-REVIEW.md` onder QS8-961:

- **Een uitnodiging die A opende, kan B lid maken van een groep.** De zwaarste: dit vraagt een eigen besluit.
- Na uitloggen blijven de tabbladen van A onzichtbaar gemount tot iemand anders inlogt.
- De berichtencache, het uiterlijk en de taal kennen geen account.
- Een schrijfactie in meer stappen kan over de wissel heen lopen.
- Een doeltitel kan in de geschiedenis van de browser staan.

## Hoe het bewaakt wordt

`tests/browser/accountwissel.test.ts` op de echte export, `src/modules/auth/accountwissel.test.ts` per render. Met de hand gebroken:

- geen omhulsel op de stapel → Beoordelen en het late antwoord op de wachtrij rood;
- geen omhulsel op de tabbladen → alleen Groep rood;
- het profiel zonder toets op het id → de naam van A en Vandaag met een mislukt profiel rood;
- een laat profiel niet weggooien → alleen dat geval rood;
- een opslag zonder toets, een fout zonder eigenaar en laden zonder eigenaar → elk zijn eigen eenheidstoets rood.

`tests/beloftes/elke-navigator-begint-opnieuw-per-account.test.ts` wordt rood bij een nieuwe navigator zonder `PerAccount`.
