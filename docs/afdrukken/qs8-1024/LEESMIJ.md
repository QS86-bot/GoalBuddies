# Afdrukken QS8-1024: knoppen in één blok

Gemaakt op 23-12-2026 op een webexport van `main` (`eb71322`), met een tijdelijk proefscherm op `/proefplan` dat zes
echte blokken naspeelt met de echte componenten (`Field`, `Button`, `Pictogramknop`, `Regel`, `Bevestiging`). 390 px,
schaal 2, Chromium als telefoon (aanraakscherm, dus knoppen van 44 px). Stijl C is de kleurvariant `baai`. De gegevens
zijn verzonnen. De proefcode staat niet in de repo.

Begin bij `overzicht-B.png` en `overzicht-C.png`. Van links naar rechts, boven donker en onder licht:

1. `nu`: zoals het vandaag op `main` staat.
2. `rij`: één rij, links uitgelijnd, gelijke hoogte en vaste tussenruimte. De microfoon staat vooraan in de rij van
   opslaan. Een pijl aan de rand gaat uit in plaats van weg.
3. `rechts`: dezelfde rij, maar rechts uitgelijnd. De teller staat rechts boven de rij.
4. `gelijk`: twee knoppen met tekst naast elkaar op gelijke breedte. Symboolknoppen houden hun vaste vierkante maat.

De blokken, van boven naar beneden:

1. Lijst, tekst wijzigen (`app/(tabs)/lijst.tsx`, `Hernoemen`): microfoon en opslaan.
2. Doel, beloning (`app/doel/[id].tsx`): microfoon en opslaan.
3. Mijlpalen (`app/doel/[id].tsx`, `Mijlpalen`): aanpassen en schuiven.
4. Lijst, een taak (`app/(tabs)/lijst.tsx`, `Regelknoppen`): aanpassen en schuiven.
5. Doelcoach (`app/doel/coach/[id].tsx`): een tekstknop met een symboolknop.
6. Bevestiging (`src/shared/ui/Bevestiging.tsx`).

De losse beelden staan in `varianten/` als `<variant>-<B|C>-<donker|licht>.png`.

## Definitief (na het besluit: MC 1a, 2a, 3a)

Quinten koos `rij`: één rij, links, 8 px, op het midden, met de microfoon vooraan; een pijl aan de rand gaat uit en
blijft grijs staan; en één gedeelde `Knoppenrij` voor alles. De beelden in `definitief/` zijn gemaakt op een webexport
van de branch, met dezelfde opstelling als hierboven (390 px, schaal 2, aanraakscherm, C = `baai`). Het proefscherm
gebruikt nu de echte `Field` met `knoppen` en `onderschrift` en de echte `Knoppenrij`. De hoekradius is die van `main`;
QS8-1026 wijzigt hem apart.

Begin bij `definitief/overzicht.png`: B donker, B licht, C donker, C licht. De losse beelden zijn
`definitief/<B|C>-<donker|licht>.png`.

⚠️ Een waarneming en geen besluit: bij een mijlpaal passen op 390 px vijf symboolknoppen en "Verwijderen" niet op één
regel, dus "Verwijderen" slaat om naar de tweede regel. Dat is het omslaan van MC 1a. Op 320 px is het niet bekeken.
