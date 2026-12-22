# Gebruiksvoorwaarden: open punten voor de jurist en voor Quinten

**Datum:** 22-12-2026 · **Issue:** QS8-968. Dit zijn vragen en waarnemingen, geen juridisch advies. De concepten staan
in `docs/juridisch/gebruiksvoorwaarden-concept-nl.md` en `docs/juridisch/terms-of-use-draft-en.md`. Voor organisaties
staat er al een lijst in `docs/research/vragen-voor-de-jurist-organisaties-en-teamdoelen.md`.

## Moet er zijn voordat de tekst live kan

1. **Er is geen privacyverklaring.** Grondslagen, verwerkers (Supabase in `eu-west-3`, Hostinger, Sentry, Anthropic,
   Google bij inloggen, pushdiensten zoals Expo), bewaartermijnen en rechten van betrokkenen horen daarin.
2. Wie de aanbieder is (naam, adres, contact, KvK).
3. Hoe akkoord gegeven en bewaard wordt. De app heeft nu geen akkoordstap en geen link; dat is een aparte stap.

## Juridische vragen

4. **Leeftijd.** Is alleen verklaren, zonder controle, genoeg voor 16 jaar? Wat met iemand die jonger blijkt?
5. **Gezondheidsgegevens (art. 9).** Vandaag kan zo'n gegeven zonder aparte toestemming in een doel, naar de AI-dienst
   en naar een groep (QS8-955 en QS8-965 zijn nog niet gebouwd). Mag de app in die staat live met echte gebruikers? Is
   de gekozen vorm (expliciete bevestiging per groep, ook voor teamgroepen en onbekenden) uitdrukkelijke toestemming?
6. **AI-verwerking.** Grondslag, verwerkersovereenkomst met Anthropic, doorgifte buiten de EU, bewaartermijn daar en
   gebruik voor training. Niets daarvan is hier nagegaan.
7. **Open groepen en klassement** werken met terugwerkende kracht op wat leden zien. Is bericht vooraf plus
   ontkoppelen genoeg?
8. **Nieuwe groep op Habit Huddle-niveau** als standaard (besluit h2): juridisch risico staat in
   `docs/decisions/2026-12-21-habit-huddle-niveau.md`.
9. **Straffen en beloftes.** Is "vrijblijvend, niet afdwingbaar" zo juridisch juist, ook in een werkrelatie?
10. **Na verwijderen** blijven berichten en goedkeuringen zonder naam staan. Is dat verenigbaar met het wisrecht als de
    tekst zelf persoonsgegevens bevat?
11. **Aansprakelijkheid, toepasselijk recht, klachten en wijzigingsprocedure** (artikelen 12 tot 14) en de eisen uit
    het consumentenrecht.
12. **Moderatie.** Meldplicht en klachtenafhandeling (onder meer de Digital Services Act). Een beheerder kan zijn
    eigen melding afhandelen (besluit QS8-939).

## Feiten die eerst nagemeten of geregeld moeten worden

13. **Profielfoto na verwijderen.** Gemeten op 22-12-2026: het bestand bleef staan. De fix is QS8-970 (PR #968). De
    passage in artikel 10 mag mee zodra die is uitgerold en op productie is nageteld.
14. **Back-up wissen na 30 dagen** is een handmatige procesregel (`docs/DEPLOY.md`), geen techniek. De app belooft het
    al (`profiel.backup_termijn`). Wordt dat nagekomen, en hoe zit het met back-ups bij Supabase zelf?
15. **Sentry**: wat er precies meegaat (onder meer een groeps-id), is niet nagelezen.
16. De tekst beschrijft de code op `main` van 22-12-2026, gelezen en niet nagespeeld op productie.

## Passages die wachten op bouw

* Toestemming per lid (QS8-925).
* De gezondheids- of verslavingsvraag, en de volgorde vóór de AI-stap (QS8-955, QS8-965). Besluit: antwoord ja betekent
  geen AI-aanroep zonder uitdrukkelijke toestemming.
* Verdere verruimingen van 21-12 (Dagzet standaard zichtbaar, XP en rang zichtbaar, porren, pauze). Ze staan bewust niet
  in de tekst; bij de bouw ervan moet artikel 6 mee.
