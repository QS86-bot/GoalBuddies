# Afspraak, getuige en bevestigen in plaats van straf, inzet en goedkeuren (QS8-1067)

Besluit van Quinten, 24-12-2026, in de expertronde (QS8-1043), bundel T6: K24, K25, K33, K43, K47 en K63 tot en met
K68, allemaal optie A. Gebouwd in QS8-1067. Het besluit gaat alleen over woorden. De database verandert niet.

## Wat besloten is

- **K63 en K64.** (V1 en V2, besluit Quinten 24-12-2026: de kop op het doelscherm blijft NL "Straf" en wordt EN "Agreement"; de weekbelofte houdt haar naam, EN "weekly promise". Alleen de losse woorden straf, inzet en gevolg werden "afspraak".) Een commitment heet voor de gebruiker een **afspraak** met een **getuige** (EN "agreement" en
  "witness"). `due` heet "Nu aan de beurt" (EN "Up now") en een afgehandelde afspraak heet "Done". "Straf" staat
  alleen nog in de kop (`straf.kop`) tot Quinten anders beslist. Dit beantwoordt de open vraag van domeinregel 5
  ("of de woorden straf en `due` mee moeten veranderen"). Dat was een besluit onder grens 1, en dit is dat besluit.
- **K65.** De vraag bij het vastleggen luidt "Leg je deze afspraak vast?" met de knop "Ja, afspraak vastleggen".
- **K66.** Een buddy **bevestigt** een week (EN "confirm"), en het tabblad heet "Bevestigen". Dit is een ander woord
  voor dezelfde autorisatiegrens van domeinregel 3: een groepsgenoot, nooit jezelf, afgedwongen in RLS en met een
  constraint.
- **K25.** De getuigenkaart zegt "{naam} heeft een afspraak met jou als getuige: …" en, zolang de afspraak aan de
  beurt is, "Herinner {naam} er vriendelijk aan." Dat is een uitnodiging en geen handeling: de app stuurt niets en
  dwingt niets af (domeinregel 5). Een afgehandelde afspraak krijgt die zin niet.
- **K67.** Het Engels volgt `docs/stijl/engels.md`, en `src/shared/i18n/stijl-engels-qs8-1067.test.ts` bewaakt
  dat.
- **K24, K33, K43, K47 en K68**: kaart- en schermteksten, zie het issue.

## Wat níet verandert

- Kolommen, statussen en sleutelnamen (`commitments`, `due`, `straf.*`, `goedkeuring.*`, `beoordeling.*`).
- Bestaande systeemberichten. Een bericht bewaart zijn gebeurtenis en geen zin. De zin komt bij het tonen uit de
  catalogus (sinds 0059), dus alleen de weergave verandert.
- Wat een gebruiker als consequentie belooft. De nieuwe woorden zijn zachter. Er komt geen geldwoord en geen
  harde consequentietekst bij.

## Twee afwegingen uit de securityreview

1. **"Zelf bevestigd" werd "telt meteen".** Met K66 betekende "bevestigen" twee dingen: wat een buddy doet, en wat
   er gebeurt in een groep waar goedkeuren uit staat (0387). De onboarding zegt nu "Dat doet een buddy, nooit
   jijzelf", en dat zou de kaart tegenspreken. `goedkeuring.zelf_bevestigd` zegt daarom "{wat}: telt meteen", in
   dezelfde woorden als `goedkeuring.telt_meteen`.
2. **De toestemmingstekst blijft staan.** K47 vroeg om de "komt later"-teksten te herschrijven naar wat nu waar is.
   Voor `toestemming.lijst_inleiding` ("Het komt stap voor stap in de app") ís dat vandaag waar, want QS8-929 is
   niet gebouwd. Ook staat die tekst onder tekstversie 1 (`TOESTEMMING_TEKSTVERSIE`): een andere zin onder hetzelfde
   nummer zou twee beloftes onder één versie opslaan. Het herschrijven hoort daarom bij QS8-929, met een nieuwe
   versie als dat nodig is.
