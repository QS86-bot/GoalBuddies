# Gebruiksvoorwaarden en privacyverklaring: open punten voor de jurist en voor Quinten

**Datum:** 22-12-2026 · **Issues:** QS8-968 (voorwaarden) en QS8-973 (privacyverklaring, onderaan). Dit zijn vragen en waarnemingen, geen juridisch advies. De concepten staan
in `docs/juridisch/gebruiksvoorwaarden-concept-nl.md` en `docs/juridisch/terms-of-use-draft-en.md`. Voor organisaties
staat er al een lijst in `docs/research/vragen-voor-de-jurist-organisaties-en-teamdoelen.md`.

## Moet er zijn voordat de tekst live kan

1. **De privacyverklaring is er alleen als concept** (QS8-973, zie het tweede deel van dit document). Grondslagen, verwerkers (Supabase in `eu-west-3`, Hostinger, Sentry, Anthropic,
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

---

# Deel 2: de privacyverklaring (QS8-973)

De concepten staan in `docs/juridisch/privacyverklaring-concept-nl.md` en `docs/juridisch/privacy-policy-draft-en.md`,
de bewijzen in `docs/juridisch/privacyverklaring-onderbouwing.md`. De nummers hieronder beginnen met P.

## Moet geregeld zijn voordat de tekst live kan

* **P1. Vandaag gaat een doel zonder gezondheidsvraag naar de AI-dienst.** De vraag vóór een plan staat op `main`
  (QS8-965) maar niet op productie. Voor mijlpalen en weekstappen is ze gebouwd maar niet gemerged (QS8-974, PR #973).
* **P2. Een groepsgenoot kan nu met één verzoek aan de database elke notitie en bewijsfoto lezen** bij een doel dat met
  die groep gekoppeld is. In een beschermde groep gaat dat om weken die niet gemist zijn. De reparatie (QS8-954, PR #958) is niet
  gemerged. Artikel 6 van de conceptvoorwaarden zei dat anderen in een beschermde groep "niet je notities bij je week"
  zien. **Die zin klopte op productie niet.** Er staat nu, op besluit van Quinten (22-12-2026), dat de leden van je groep je
  notities en foto's alleen zien zolang die week op goedkeuring wacht. Dat is wat de reparatie doet; tot de uitrol staat er
  een aantekening bij dat het nog niet live is.
* **P3. De profielfoto** blijft staan na het verwijderen van een account (QS8-970). De tellers gaan mee vanaf de uitrol van
  QS8-988. De tekst in de app (`profiel.verwijder_uitleg`) noemt de profielfoto niet.
  **Weekafsluitingen:** sinds de uitrol van migratie 0408 op 23-12-2026 (QS8-987) verdwijnen ze bij het verwijderen van een
  account, met alle reacties eronder, ook die van anderen, en met de reacties die de vertrekker bij anderen schreef. De app
  zegt dat vóór de knop. **Vraag aan de jurist:** mag de app tekst van anderen wissen omdat de schrijver van de
  weekafsluiting zijn account verwijdert? Quinten koos daarvoor omdat "wat zat tegen" over gezondheid kan gaan; een reactie
  eronder kan daar letterlijk uit citeren.
* **P4. Verwerkersovereenkomsten.** Niet nagegaan of ze er zijn met Supabase, Hostinger, Sentry en Anthropic.
* **P5. Wie de aanbieder is** en een e-mailadres dat gelezen wordt: verzoeken lopen met de hand, binnen een maand
  (besluit Quinten, 22-12-2026).

## Juridische vragen

* **P6. Grondslagen.** De tabel in sectie 4 is een voorstel. Kloppen ze? Is voor het gerechtvaardigd belang een
  uitgeschreven afweging nodig?
* **P7. Gezondheid (art. 9).** Zo'n gegeven kan in elk vrij tekstveld staan, ook in chat, notities, foto's en
  weekafsluitingen. De vraag komt alleen vóór de AI en, later, bij het koppelen aan een groep. Is dat genoeg? Andere
  routes staan in QS8-982.
* **P8. "Zeg ik liever niet" telt als nee** en is een bewuste keuze van Quinten tegen het advies in. Is dat houdbaar?
* **P26. Bij "nee" en "zeg ik liever niet" noemt het scherm Anthropic niet.** De Doelcoach en de weekdoelen (QS8-974, PR
  #973, nog niet gemerged) sturen dan de doeltekst en de ingevulde antwoorden na een tik naar Anthropic. Alleen bij "ja"
  zegt het scherm wie de ontvanger is. De Doelcoach zegt bovendien: "Je antwoorden zijn alleen voor jou en de Doelcoach."
  Quinten laat dat zo tot de jurist geantwoord heeft (22-12-2026). Is de privacyverklaring hier genoeg, of moet de
  ontvanger ook op het scherm staan? Is die zin over de Doelcoach misleidend?
* **P9. De bevestiging verdwijnt bij ontkoppelen.** Daardoor is achteraf niet aan te tonen dat iemand toestemming gaf.
  Moet er een bewijs blijven, en hoe lang? Hetzelfde geldt voor een ingesproken to-do (QS8-902): tekst en toestemming
  worden samen gewist zodra de voorstellen klaar zijn.
* **P10. Het antwoord op de gezondheidsvraag wordt bewaard bij de AI-aanvraag.** Dat antwoord is zelf een
  gezondheidsgegeven, en de toestemmingstekst in de app noemt dat niet. Die tekst zegt ook dat gegevens bewaard blijven
  tot je je account verwijdert; na QS8-971 klopt dat niet meer.
* **P11. DPIA en ondernemingsraad voor teamgroepen.** Tot de jurist antwoordt, blijft een gezondheidsdoel in een
  teamgroep dicht (QS8-977). Is ook voor de rest van de app een DPIA nodig?
* **P12. Organisaties.** Wie is verwerkingsverantwoordelijke: wij, de organisatie of samen? Is toestemming in een
  werkrelatie vrij gegeven?
* **P13. Wat blijft na verwijderen.** Chatberichten, goedkeuringen met toelichting en het groepslogboek blijven zonder
  naam staan. Is dat genoeg voor het wisrecht als de tekst zelf naar iemand verwijst?
* **P14. Gegevens van anderen.** Gebruikers kunnen over derden schrijven, bijvoorbeeld een partner of een collega. Wat
  moeten we daarover zeggen?
* **P15. Onder 16 jaar.** De tekst zegt alleen "16 of ouder, de app controleert dit niet". Wat moet er gebeuren als blijkt
  dat iemand jonger is?
* **P16. Uitnodigingspagina.** Iedereen met de code ziet zonder account voornamen van leden. Is dat evenredig?
* **P17. Geautomatiseerde besluitvorming (art. 22).** Gaat het om de straf die vanzelf ingaat of om automatisch gevormde
  groepen?
* **P18. Pushdiensten en de spraakdienst van de browser.** Zijn dat ontvangers, verwerkers of zelfstandige
  verantwoordelijken? Is de melding vóór het eerste gebruik van inspreken een geldige toestemming?
* **P19. Opslag op het apparaat.** Valt alles in sectie 11 onder "strikt noodzakelijk" in de Telecommunicatiewet?
* **P20. Wijzigingen** worden vooraf gemeld in de app of per e-mail. Daar is geen functie voor; het is handwerk. Is dat
  genoeg bij een nieuwe verwerker of een nieuw doel?
* **P21. Kosten van de AI zonder persoon.** Is een rij met bedrag, model en tijden na het verwijderen echt anoniem?

## Feiten die eerst nagemeten of geregeld moeten worden

* **P22. Bewaartermijnen bij verwerkers.** In de tekst staan bewust geen getallen. Gelezen op openbare pagina's op
  22-12-2026, niet nagegaan voor onze accounts:
  * Anthropic noemt op de ene pagina 30 dagen met uitzonderingen en formuleert het op een andere pagina anders. Het zegt
    niet te trainen op zakelijke gegevens zonder toestemming, en een verwerkersovereenkomst met modelcontractbepalingen
    hoort bij de zakelijke voorwaarden.
  * Supabase zegt zelf dat logs, back-ups, servercode en onderaannemers buiten de gekozen regio kunnen vallen. Een
    termijn voor logs op het gratis plan is niet gevonden.
  * Sentry heeft een EU-regio in Frankfurt; verwerking vanuit de VS is niet uitgesloten. Alleen een vervallen
    overeenkomst noemt 90 dagen. Wat er met IP-adressen gebeurt, is niet gevonden.
  * Hostinger heeft een verwerkersovereenkomst met een lijst onderaannemers. Een termijn voor toegangslogs is niet
    gevonden.
* **P23. Back-ups.** Wissen na 30 dagen is een handmatige procesregel. Bij de uitrol van 22-12 is een "logisch afschrift"
  gemaakt; waar dat ligt en of het onder de 30 dagen valt, is onbekend. Wie een back-up terugzet, haalt ook verwijderde
  accounts terug, en er is geen lijst van verwijderde accounts.
* **P24. Niet gemeten:** wie de inlogmails verstuurt, of de servercode ook aan Sentry meldt, en welke logs Supabase en
  Hostinger bijhouden.
* **P25. Bewijsfoto's en AI-teksten hebben geen eigen bewaartermijn.** De AI-teksten krijgen die met QS8-971. Voor
  bewijsfoto's is er geen besluit.
* **P27. Een proefplan van iemand zonder account.** De doelzin kan over gezondheid gaan. Is de toestemming met een eigen
  knop genoeg, terwijl we niet vastleggen dat ze gegeven is? En moet het scherm de kopie in de back-up (30 dagen) noemen
  naast de zeven dagen? (QS8-952)

## Passages die wachten op bouw of uitrol

QS8-965 (gemerged, niet live), QS8-952 (migratie 0396, niet live), het vormen van groepen uit de wachtrij (gemerged, de Edge Function staat niet op
productie), QS8-954, QS8-955, QS8-970, QS8-971, QS8-974, QS8-977, QS8-987 en QS8-988.
