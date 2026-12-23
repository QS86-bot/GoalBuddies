# Afdrukken QS8-977

Een gezondheids- of verslavingsdoel delen, in uiterlijk B, licht en donker, op 390 en 1280 breed, dubbele pixeldichtheid.

- `1-later-ja-*`: het doelscherm na een later "ja" op een doel dat al in groepen staat.
- `2-bevestigen-*`: na *Delen met Vrienden* op een gevoelig doel, niets voorgeselecteerd. Het team is dicht.
- `3-eerst-antwoorden-*`: een doel zonder antwoord op *Wie gaat dit met je meemaken?*
- `4-groepsscherm-*`: hetzelfde doel gekozen vanaf het groepsscherm.
- `5-teamaandeel-*`: een teamaandeel nemen en "ja" kiezen.
- `6-uitnodigingskaart-*`: de kaart voor wie ingelogd is en geen lid: namen wel, doeltitels nooit (V8). De groep
  deelt een doel. Een ingelogde bezoeker treedt normaal vanzelf toe; hier is die ene aanroep met opzet laten mislukken,
  zodat de kaart blijft staan.

**Wat dit is:** de webexport van deze branch in Chromium, tegen de lokale database met migratie 0368 en echte tokens. In
dezelfde run is de hele weg doorlopen: kiezen, vastleggen, en de koppeling staat in de database.

**Wat dit niet is:** aanmelden loopt niet via Supabase Auth. Elke afdruk is een uitsnede van 1100 punten hoog. iOS en Android
zijn niet gemeten.
