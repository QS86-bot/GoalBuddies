# Voorstel QS8-995: GoalBuddies gelijk met InfluCoach V132

Fase 1 van QS8-995. Er is niets gebouwd dat landt. De afdrukken staan in deze map (`LEESMIJ.md`), alle knoppen in `KNOPPEN.md`.

## Contrast van de tonen

Het symbool op zijn eigen rondje (16% van de toon over de ondergrond), het laagste van alle 14 paletten. De eis is 3:1.

| toon | bron | op `panel` | op `panelDark` | op `bg` |
| --- | --- | --- | --- | --- |
| merk | `knop` | 4,24 | 3,76 | 3,92 |
| groen | `green` | 4,24 | 3,57 | 3,84 |
| blauw | `blauwRand` uit `pictogramkleuren.ts` | 4,57 | 4,39 | 4,72 |
| oranje | `orange` | 4,02 | 3,39 | 3,64 |
| grijs | `grey` | 3,17 | 3,12 | 3,36 |
| *afgevallen:* `accent` | | 3,20 | **2,84** | **2,96** |

De kleuren van een uiterlijk kennen geen blauw. `blauwRand` bestaat al en is vast per licht en donker.
Oranje betekent hier "wacht op actie", rood is alleen deadline-risico. Rood krijgt dus nooit een rondje.

## Symbool en toon

| waar | onderdeel | symbool (MDI) | toon |
| --- | --- | --- | --- |
| Menu | Vandaag | white-balance-sunny | merk |
| Menu | Doelen | bullseye-arrow | groen |
| Menu | Groep | account-group-outline | blauw |
| Menu | Lijst | format-list-checks | blauw |
| Menu | Profiel | account-circle-outline | merk |
| Menu | Instellingen | cog-outline | grijs |
| Vandaag, Groep | Te beoordelen | clipboard-check-outline | oranje (wacht op jou) |
| Vandaag, Profiel | Zodat de app je kent | comment-question-outline | merk |
| Vandaag | Nog open van eerdere weken | calendar-clock | blauw |
| Vandaag | Je stand | chart-line | merk |
| Vandaag | Wat je tot nu toe gedaan hebt | medal-outline | merk |
| Vandaag | De Dagzet | notebook-outline | blauw |
| Vandaag | Getuigenis | eye-outline | grijs |
| Vandaag | Weekdoelkaart, heldenblok, tellers, weekstrook | geen (vraag 3) | |
| Groep | De Ketting | link-variant | merk |
| Groep | Jouw groep, en elke groep in de lijst | account-group-outline | merk |
| Groep | Wie er meedoen | account-multiple-outline | merk |
| Groep | Het klassement | trophy-outline | merk |
| Groep | Welke held er langskwam | shield-star-outline | blauw |
| Groep | Het gesprek | chat-outline | blauw |
| Groep | Teamdoelen | bullseye-arrow | groen |
| Groep | Een buddy vraagt om meer tijd | calendar-question | oranje (wacht op jou) |
| Groep | Je doel delen met deze groep | share-variant-outline | merk |
| Groep | Groep dempen | bell-off-outline | grijs |
| Groep | Deze groep verlaten | logout | grijs |
| Doel | Gedeeld met | account-group-outline | merk |
| Doel | Ook delen met | account-multiple-plus-outline | merk |
| Doel | Deadline | calendar-clock | blauw |
| Doel | Haalbaarheid | gauge | grijs |
| Doel | Deze datum gaat niet meer lukken | calendar-refresh | blauw |
| Doel | Vastgelopen? Vraag je groep | lifebuoy | merk |
| Doel | Mijlpalen | flag-checkered | groen |
| Doel | Je weekplan, weekdoel toevoegen | calendar-week | blauw |
| Doel | Adempauze | pause-circle-outline | blauw |
| Doel | Afronden, Afgerond | check-circle-outline | groen |
| Doel | Beloning | gift-outline | merk |
| Doel | Straf, weekbelofte | scale-balance | grijs |
| Doel | Archiveren | archive-outline | grijs |
| Doel | Hoofdkaart met de doeltitel | geen: die heeft al het teken van de categorie | |
| Profiel | Meldingen | bell-outline | blauw |
| Profiel | Jouw reeks | fire | merk |
| Profiel | Je statistieken | chart-line | merk |
| Profiel | Je prestaties | medal-outline | merk |
| Profiel | Zo ziet je groep je | eye-outline | blauw |
| Profiel | Organisaties | office-building-outline | grijs |
| Profiel | Uitloggen | logout | grijs |
| Profiel | Naam en foto | geen: daar staat de foto | |

Niet elke rij staat in een afdruk: kaarten die alleen in een bepaalde situatie verschijnen (te beoordelen, haalbaarheid,
hulp vragen, meer tijd, teamdoelen) zijn hier alleen als voorstel beschreven.

## Lege staten

47 plekken gebruiken de gedeelde lege staat. Voorstel, groot rondje van 44:

| soort | plekken | symbool | toon |
| --- | --- | --- | --- |
| Lege lijst van een scherm | doelen, weekdoelen op Vandaag, teamdoelen, plan | bullseye-arrow | groen |
| | De Lijst, beoordelen | format-list-checks, clipboard-check-outline | blauw |
| | groepen, ontdek, leden, buddy's zoeken, mensen zoeken | account-group-outline | blauw |
| | meldingen, statistiek, klassementen, prestaties, overzicht | bell-outline, chart-line, trophy-outline, medal-outline, view-dashboard-outline | merk |
| Bestaat niet of geen toegang | doel, groep, organisatie, teamdoel, uitnodiging, profiel, pagina niet gevonden | help-circle-outline | grijs |
| Leeg stuk binnen een kaart | teams, code, spoor, demping, mijlpalen, weekplan | geen groot rondje: de kaart heeft er al een | |

Bij het bouwen komt er één gedeelde component; de losse grijze zinnen ("nog geen badge") blijven een zin.

## Meerkeuzevragen (het advies staat steeds op A)

1. **Tonen.** Welke kleuren krijgen de rondjes?
   A. Merk, groen, blauw en grijs; oranje alleen als er iets op jou wacht. Blauw is een bestaande waarde, maar niet per uiterlijk.
   B. Zonder blauw: alleen kleuren uit het uiterlijk zelf.
   C. Zoals InfluCoach, dus oranje ook als versiering (prestaties, lijst).
2. **Tabel hierboven.** A. Akkoord. B. Akkoord met wijzigingen (noem de rij). C. Eerst een andere set zien.
3. **Weekdoelkaart, tellers en heldenblok op Vandaag.**
   A. Geen rondje: de weekdoelkaart heeft al een grote vinkcirkel, en de held heeft zijn eigen symbool.
   B. Wel een rondje bij de weekdoelkaart. C. Overal.
4. **Kaarten op Profiel.** Het besluit noemt Vandaag, Groep en Doel. A. Profiel ook. B. Profiel niet.
5. **Kaarten Straf, weekbelofte, Archiveren, Groep verlaten.** A. Een grijs rondje. B. Geen rondje.
6. **De ring.**
   A. 48 pixels, op alle vier de plekken van de balk (Doel, Doelen, Groep, profiel van een buddy), met "2 van 3 mijlpalen" ernaast.
   B. Alleen op Doel en Doelen; de balk blijft bij Groep en buddyprofiel. C. Overal, zonder de tekst ernaast.
   De groep ziet hiermee niets nieuws: het zijn dezelfde aantallen als nu.
7. **"Afronden" van een weekdoel** staat niet op de lijst met uitzonderingen. In de afdruk is het alleen een vinkje.
   A. Tekst blijft: het is de belangrijkste handeling, en ernaast staat al een vinkcirkel. B. Alleen het vinkje.
   Opslaan, versturen, toevoegen, annuleren, vorige, volgende en meer laden worden in beide gevallen een symbool.
8. **39 knoppen zonder herkenbaar symbool** (zoals "Weekpas inzetten", "Nu even niet", "Waarom?"; "vraag" in `KNOPPEN.md`).
   A. Tekst blijft. B. Toch een symbool; dan komt er een tweede tabel.
   In de afdrukken zijn "Vragen beantwoorden" en "Liever zelf invullen" wel al een symbool.
9. **Delen met een groep of persoon (5 knoppen).** In QS8-912 koos je symbool plus "Delen met {groep}".
   A. Zo laten: het is een toestemming, en de naam moet zichtbaar zijn. B. Alleen het deelsymbool.
10. **Losse symboolknoppen.** Op Doel staan nu twee gelijke plussen los onder elkaar (mijlpaal en weekdoel).
    A. Elke losse knop gaat in de kop van zijn kaart of naast de paginatitel (tandwiel bij Groep, plus bij Doelen).
    B. Laten staan zoals in de afdruk. C. Losse knoppen houden hun tekst.
11. **Verwijderen.** A. Prullenbak met het woord ernaast, rood omlijnd (zoals in de afdruk). B. Alleen het woord.
12. **Lege staten.** A. Zoals de tabel hierboven. B. Ook een groot rondje bij een leeg stuk binnen een kaart.
13. **"Minder beweging".** Die instelling bestaat niet in GoalBuddies; de app volgt alleen het toestel.
    A. Het toestel volgen, zoals nu. B. Ook een eigen schakelaar bij Uiterlijk (apart issue, met een migratie).
14. **Schuifknop.** Het bolletje haalt nu in donker 2,32:1 op het groen. A. Kleur van het paneel: minstens 5,28:1. B. Kleur laten.
    De schuifknop staat vandaag op één plek (klassement). De knoppenparen "Aan" en "Uit" in Instellingen blijven zoals ze zijn.
15. **Menu.** Met rondjes van 30 wordt een regel 50 pixels hoog in plaats van 39.
    A. Zo doen, op telefoon en op een breed scherm. B. Kleinere rondjes (24) om de hoogte te houden.

De zachte opkomst (0,28 s) is op een afdruk niet te zien en zit niet in het prototype.

## Voorstel voor de verdeling in issues

1. Rondje en toonrollen, met de kaarttitels. 2. Menu. 3. Lege staten. 4. Ring. 5. Knoppen, met de bronscan op de uitzonderingen.
6. Schuifknop. 7. Zachte opkomst. Nummer 2 en 3 wachten op 1; de rest kan los.
