# Afdrukken QS8-1026: de hoek van knoppen en uitklaplijsten

## Voorstel (vóór de keuze)

Gemaakt op 23-12-2026 met de echte gedeelde componenten (`Card`, `Field`, `Choice` met drie en met zeven keuzes,
`Button`, `Pictogramknop`, `CategorieMerk`) in Chromium via react-native-web: 390 px, schaal 2. Stijl C is de
kleurvariant `baai`. De symbolen in de pictogramknoppen zijn in dit harnas leeg (de icoonletter wordt daar niet
geladen); de vorm van de knop is wel echt. De proefcode staat niet in de repo.

- `nu`: zoals `main` het vandaag tekent. Blok 4, kaart in een kaart 3, invoerveld en uitklaplijst 3, knop en keuzeknop 2.
- `na`: alles wat rechthoekig is op 4, de hoek van het blok: knop, pictogramknop, keuzeknop, invoerveld, uitklaplijst
  en de kaart in een kaart. De pil (de badge `Fitness`) blijft rond.

Begin bij `voorstel/overzicht-B.png` en `voorstel/overzicht-C.png`. Van links naar rechts: nu donker, na donker, nu licht,
na licht. Boven dicht, onder met de uitklaplijst open.

Het verschil is klein (2 of 3 tegen 4 punten), daarom staan er ook vergrotingen: `voorstel/zoom-<B|C>-<donker|licht>.png`,
links nu en rechts na, viermaal vergroot.

De losse beelden staan in `voorstel/los/` als `<nu|na>-<dicht|open>-<B|C>-<donker|licht>.png`.

## Definitief (na de bouw)

Quinten koos (a)1, (b)1, (c)1 en (d)1. `definitief/definitief-<dicht|open>-<B|C>-<donker|licht>.png` zijn gemaakt met
hetzelfde harnas op de code van deze tak, zonder dat er iets aan de hoeken werd veranderd. 📏 Ze zijn pixel voor
pixel gelijk aan `voorstel/los/na-*.png` en verschillen van `voorstel/los/nu-*.png`, in alle acht.
