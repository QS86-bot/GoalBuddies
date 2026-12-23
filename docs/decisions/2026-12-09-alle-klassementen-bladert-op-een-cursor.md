# Alle klassementen bladert op een cursor, en de cursor is je eigen lidmaatschapsdatum

**Datum:** 09-12-2026 · **Issue:** QS8-869 · **Migratie:** 0358 (hernummerd van 0349 op 13-12-2026)

## Wat er mis was

`mijn_klassementen(p_limit, p_offset)` (0338) bladerde met een offset in groepen. `useBladerlijst` belooft dat een rij die tussen
twee bladzijden verdwijnt niets verschuift, en met een offset klopt dat niet.

📏 Gemeten op de lokale stack met 0338 als laatste definitie: vijf groepen, twee per bladzijde. Bladzijde één gaf groep 0 en 1. De
kijker verliet groep 0 (`verlaat_groep`). Bladzijde twee op offset 2 gaf groep 3 en 4, **en groep 2 werd stil overgeslagen.** Een
beheerder die tussendoor het klassement uitzet, geeft hetzelfde.

## Wat het nu is

`mijn_klassementen(p_limit, p_na_at, p_na_id)`, dezelfde vorm als de cursors van 0121 en 0125. De volgorde (`joined_at asc, g.id asc`)
is ongewijzigd. De oude handtekening gaat weg: anders bestond de rangschikking drie keer en bleef de fout bereikbaar.

## De keuze: een kolom `cursor_at`

Een cursor op een waarde moet die waarde aan de client kunnen teruggeven. Na het verlaten van een groep is de rij in `group_members`
weg (`verlaat_groep` verwijdert hem), dus de server kan de datum niet zelf terugzoeken uit alleen een `group_id`.

`cursor_at` is de **eigen** `joined_at` van de kijker in die groep (uit de rij met `m.user_id = auth.uid()`), voor elke rij van die
groep gelijk. Dat lijkt te botsen met de grendel "geen delta en geen datum" van A54/A57 (domeinregel 10). Het botst niet, om drie redenen:

1. De grendel bestaat om **een verloop per lid** onmogelijk te maken (`2026-08-31-ritme-klassement-en-kleur.md` §2). `cursor_at` zegt
   niets over punten en niets over een ander lid.
2. Domeinregel 7, vraag 2: `group_members_select` (0003) laat elk lid al de rijen van zijn groep lezen, met `joined_at`. Er komt niets
   bij wat niet al met één verzoek leesbaar was.
3. Vraag 1: er valt geen gemiste week uit af te leiden; de datum staat los van `points_ledger`.

`tests/beloftes/klassementpoort.test.ts` legt vast dat `cursor_at` de **enige** tijdkolom in de uitvoer is en uit de eigen rij komt.
Een ledendatum (`lm.joined_at`) of een datum uit `points_ledger` in de uitvoer maakt hem rood.

### Overwogen en niet gekozen

- **De offset houden met een betere uitleg** (de tweede uitweg in het issue). Laat de fout staan, en die is gemeten.
- **Een lijst van al getoonde groepen meesturen** (`p_gezien uuid[]`). Geen datum in de uitvoer, en ook een groep waarvan het klassement
  tussendoor áán gaat komt dan mee. Maar het verzoek groeit met elke bladzijde, en het is een vorm die nergens anders in dit project
  bestaat. Wil iemand de letter van "geen datum" strikter, dan is dit het alternatief.

## Wat de cursor niet doet

- Een groep waarvan het klassement tussen twee bladzijden **aan** gaat en die vóór de cursor ligt, verschijnt pas na herladen. Dat is
  geen overslaan van wat er was, en het scherm herlaadt bij terugkomen.
- Er staat geen "meer"-teller naast: een volle bladzijde heeft een volgende, dus bij precies tien groepen geeft "Meer laden" één keer
  een lege bladzijde.

## De client

De cursor is tekst (`<group_id>|<cursor_at>`) en gaat nooit door een `Date`: Postgres heeft microseconden en `Date` milliseconden.
Een onleesbare cursor begint vooraan (herhalen, nooit overslaan). Tot de uitrol van 0358 liep de aanroep via een tijdelijke typebrug (`klassementen.tijdelijk.ts`), onder de wekker van
`tests/beloftes/typebrug-register.ts`. Na prompt E (22-12-2026, register 0366) kennen de gegenereerde typen `cursor_at` zelf en is de brug weg (QS8-853).
