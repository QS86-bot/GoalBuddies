# Een onderbalk met pictogrammen, en raakmaat 44 voor de tabs (K01, QS8-1062)

Besluit van Quinten, 24-12-2026. Keuze K01 A, letterlijk: "Onderbalk met eigen pictogram en label (Vandaag, Doelen, Groep, To-do, Ik). Vanaf 900px breed een zijbalk." Met raakmaat 44 voor de tabs, omdat die onder de dagelijkse handelingen vallen.

## Wat er gebouwd is

- Smaller dan 900: een balk onderaan met vijf tabs, elk een pictogram met het label eronder, buiten de ScrollView. De actieve tab heeft een balkje bovenaan, een andere achtergrond, een vet label en `aria-current`.
- Vanaf 900: de bestaande kolom links, met het pictogram naast het label.
- Het vijfde label heet "Ik" (EN: "Me"). Het scherm zelf heet nog "Profiel".
- `Screen` blijft de enige die `insets` leest: hij geeft de onderrand door aan de `Taakbalk` en telt hem dan niet in de inhoud.

## Wat er vervalt

- Het inklapmenu op een telefoon (QS8-728, QS8-795): `menustand.ts`, de ingeklapte kop en de rondjes in het menu (QS8-997) zijn weg.
- De balk bovenaan (QS8-246, en het besluit van 18-11-2026 om ook op een telefoon onder elkaar te stapelen).

## De uitzondering op QS8-909

QS8-909 maakte elk tikvlak `raakminimum()`: 32 op een aanraakscherm, geen minimum met een muis. Voor de tabs geldt nu `RAAKMAAT_TAB = 44` (`shared/theme/tokens.ts`), ongeacht de wijzer. Alleen de `Taakbalk` gebruikt die constante; `tests/beloftes/geen-eigen-44.test.ts` bewaakt dat. Alle andere knoppen blijven op `raakminimum()`.

## De pictogrammen

Vijf eigen lijntekeningen als SVG-paden in `shared/ui/navpictogrammen.ts`, getekend door `NavPictogram` met `react-native-svg`: zon, doelwit, twee mensen, lijst met vinkjes, persoon. Ze staan niet in `pictogrammen.ts` omdat die meerkleurig zijn met een vaste betekenis per tekening, en een tab juist met zijn label mee moet kleuren. Geen nieuwe dependency, geen emoji, en niet de MaterialCommunityIcons-glyphs: het besluit vraagt om eigen pictogrammen.

## Niet gemeten

Hoe de balk er op een echt toestel uitziet (veegbalk, toetsenbord in de chat, grote systeemletter op 320 breed) is niet gemeten; jsdom kent geen layout.
