# Stijlregel voor het Engels in de app

> Besluit van Quinten, 24-12-2026: keuze K67 A uit de expertronde (QS8-1043), gebouwd in QS8-1067.
> Dit bestand bezit de stijl van `src/shared/i18n/en.ts`. De Nederlandse catalogus (`nl.ts`) blijft de bron;
> het Engels is een vertaling die leest zoals mensen praten, niet een woord-voor-woordkopie.

## De regels

1. **Samentrekkingen, altijd waar een mens ze zou zeggen.** "don't", "can't", "isn't", "you're", "it's",
   "there's", "won't", "couldn't". Niet "do not" of "it is". Uitzondering: een woord dat aan het eind van een
   zin staat ("keep it as it is"), want daar is de samentrekking fout Engels.
2. **Geen geldklank.** De app gebruikt nooit geld (domeinregel 5). Dus nooit "stake", "paid", "pay", "settled",
   "owe", "due" of "penalty fee". Een afspraak is een **agreement**, een afgehandelde afspraak is **Done**, en wat
   nu aan de beurt is, is **Up now** (K63, K64).
3. **Bevestigen is "confirm"**, nooit "approve" of "review" (K66). Een groepsgenoot bevestigt je week; hij
   beoordeelt hem niet. De autorisatiegrens van domeinregel 3 blijft precies waar hij was; alleen het woord is
   zachter.
4. **Vaste woorden voor de begrippen van de app:**

   | Nederlands | Engels |
   |---|---|
   | vloer | minimum |
   | plafond | stretch (als label), stretch goal (in een zin) |
   | Dagzet | Daily Move (zonder "The") |
   | afspraak | agreement |
   | getuige | witness |
   | bevestigen | confirm |
   | weekafsluiting | weekly wrap-up |
   | weekpas | week pass |
   | adempauze | breather |

   ⚠️ Het puntenplafond (de som van de plafondpunten van een doel) is iets anders dan het plafond van een
   weekdoel: dat heet in het Engels **points cap**.
5. **Hoofdletters horen niet in de catalogus.** Een bovenkop staat er in gewone zinsvorm in; het scherm zet hem
   in hoofdletters met `textTransform: 'uppercase'` (K68). Een schermlezer leest dan een woord en spelt geen
   letters.
6. **Kort, actief, de gebruiker als "you".** Eén gedachte per zin. Zeg wat er nu waar is, niet wat er "later
   komt".
7. **Parameters houden hun Nederlandse naam** (`{naam}`, `{tekst}`, `{datum}`): `catalogus.test.ts` eist dat
   beide talen dezelfde parameters dragen.

## Wat dit níet verandert

- De betekenis. Een herformulering mag nooit meer of minder beloven dan de Nederlandse zin. Vooral bij een
  afspraak, de getuige en bevestigen: wat een gebruiker als consequentie hoort, is precies wat in `nl.ts` staat.
- Bestaande systeemberichten in de chat. Die bewaren hun gebeurtenis, niet hun zin; de zin komt bij het tonen uit
  de catalogus. Een nieuwe formulering verandert dus alleen de weergave.

## Hoe het bewaakt wordt

`src/shared/i18n/stijl-engels-qs8-1067.test.ts` wordt rood zodra er in `en.ts` weer een niet-samengetrokken
"do not", een geldwoord of "approve" staat, of een waarde die helemaal uit hoofdletters bestaat.
