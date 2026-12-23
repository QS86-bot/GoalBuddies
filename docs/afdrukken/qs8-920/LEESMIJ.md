# Afdrukken van de uitleg achter de i — QS8-920 (PR #935)

Gemaakt op 23-12-2026. Per bestand links vóór (`main` @ `3583c084`), rechts na (deze tak met die `main` erin). Breedte 390,
schaal 2, Chromium; uiterlijk B en C-baai, donker en licht. Schermen: `vandaag`, `doel`, `uitleg-open` (doeldetail met de i
van Adempauze opengeklapt; links hetzelfde scherm vóór), `profiel`, `groep`, `groepnieuw`, `statistiek`, `doelnieuw`.

De echte webexport met een nagebootste Supabase erachter; alle mensen, doelen en groepen zijn verzonnen. Het venster is
uitgerekt tot hoogstens 3000 px. De plaatjes zijn tot 256 kleuren teruggebracht, dus meet er geen kleur op na. Het
afdrukscript is niet gecommit. 1280 breed (het issue noemt die), iOS en Android zijn niet afgedrukt.

## Ook geraakt, niet afgedrukt

Aanmelden, onboarding/profiel, overzicht, mensen en profiel van een ander, doel bewerken, coach, weekdoelen, plan, samen,
groep deelnemen, weekafsluiting, groepsbeheer (formulier en link), de panelen onder Instellingen (meldingen, privacy,
voorkeuren, installeren), Uiterlijk, de vragenlijst, de beginschermbanner, de kalender, de weekpas-achteraf en het weekplanblok.

## Om zelf te beoordelen

- **De Ketting:** "2 schakels deze week" is een stand en geen uitleg, en staat nu achter de i. Dat volgt het besluit van 16-12
  (`kettingLabel` achter de i), maar `vragenlijst.uren_per_week` bleef om die reden juist zichtbaar.
- **Vandaag en statistiek:** waar geen kop is, staat de i los op een eigen regel.
- **Statistiek:** `statistiek.legenda_pauze` kwam na het besluit op `main` en blijft zichtbaar; de legenda ernaast zit achter de i.
- **Kaarten met alleen een kop en een i** (Jouw reeks, Afronden): de kaart is verder leeg.
- **Niet omgezet:** uitlegteksten die na 16-12 nieuw op `main` kwamen (onder meer proefplan, sjablonen, nachtuil). Die staan op
  geen lijst.
