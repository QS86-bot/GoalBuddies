# Habit Huddle tegenover GoalBuddies: vergelijking en advies (december 2026)

> Opgesteld 21-12-2026 door een team van vier rollen: productmanager, gedragsontwerper, UX-onderzoeker en
> privacy-jurist. **Alleen openbare bronnen**: habithuddle.com met de landingspagina, `/whats-new` pagina 1
> t/m 10, `/habit-genie`, `/accountability-group-app`, `/group-habit-tracker`, `/habit-tracker-with-friends`,
> `/privacy` en `/tos`, plus zoekresultaten. Er is geen app-code ontleed, niets gedownload of uitgevoerd en
> niet ingelogd.
> **Niet bereikbaar vanuit deze sessie:** apps.apple.com, play.google.com en wip.co (de netwerkinstellingen
> laten deze hosts niet toe). Over de winkelpagina's staat hier dus alleen wat de zoekmachine er zelf over
> teruggaf. Zie §5 en §6.
> Functies staan beschreven in eigen woorden. Er zijn geen namen, teksten, pictogrammen of vormgeving van
> Habit Huddle overgenomen (ToS §7).
>
> **Labels:** **G** = gemeten, met een bron-URL (zie §6). **A** = afgeleid. **O** = onbekend.
> De GoalBuddies-kant is gelezen in de repo op `origin/main` (`53e92e44`): `app/`, `src/schermen`,
> `CLAUDE.md`, `docs/decisions/002-domeinregel7-oppervlakken.md` en de PRD. Die is dus **gelezen in de code
> en niet op een scherm gezien.**
> Voortgebouwd op: `docs/research/habit-huddle-teardown.md` (15-08-2026),
> `docs/research/verbeterplan-goalbuddies-uit-habit-huddle.md` (18-11-2026) en
> de ontleding habit-huddle-app-ontleding. Dat laatste bestand staat alleen op de tak
> `origin/claude/habithuddle-app-ontleding` en heeft de schermafbeeldingen s1–s20.

---

## 1. Samenvatting (10 regels)

1. Habit Huddle groeit snel. Sinds augustus gingen de check-ins van 40,7k naar 69,6k, de actieve groepen van 557 naar 1.052 en de langste keten van 332 naar 846. Er zijn 30 updates in 30 dagen uitgebracht (G).
2. De belangrijkste verschuiving sinds onze teardown: Habit Huddle heeft nu **wekelijkse gewoonten, een frequentie en een einddatum** (G, changelog 15 t/m 18-12). Twee van onze vijf "gaten" (geen deadline, alleen dagritme) worden daarmee kleiner.
3. Andere nieuwe mechanismen: nudges met een "nudge terug"-reeks, XP met acht rangen, meerdere gewoonten per groep, matched/self-led/solo-groepen bij de aanmelding, uitdagingsseizoenen met regels, privégroepen, groep delen met een QR-code en een verhaalafbeelding, en een Twitch-bot (G).
4. **Hun privacymodel is ruimer dan het onze en ook minder precies dan "misses are never on display" doet vermoeden.** De groep ziet wie vandaag heeft ingecheckt en wie op "nudge" staat. Je reeks is zichtbaar, en check-ins zijn volgens hun privacyverklaring "publicly visible to all users" (G).
5. Hun privacyverklaring **noemt de AVG/GDPR niet**. Er staat geen rechtsgrond in, geen termijn of procedure voor verwijderen, geen doorgiftemechanisme en geen datum. Hun ToS stelt de minimumleeftijd op 13 (G). Uit de openbare stukken is dus **niet vast te stellen** dat Habit Huddle aan de Europese regels voldoet.
6. Wat we op "Habit Huddle-niveau" brengen moet daarom op de AVG getoetst worden, niet op Habit Huddle. Wettelijk blijven ten minste staan: privacy by default (art. 25 lid 2), een rechtsgrond (en uitdrukkelijke toestemming bij gezondheidsdoelen, art. 9), het wisrecht, bewaartermijnen, leeftijd 16 in Nederland, en bij teamgroepen een DPIA en het instemmingsrecht van de ondernemingsraad.
7. **Habit Huddle-niveau betekent niet "falen publiek maken".** Zij plaatsen geen bericht over een gemiste dag en hun tellers lopen alleen op. Het verschil zit in impliciete zichtbaarheid: wie (nog) niet heeft ingecheckt, de reeks, notities en foto's.
8. Bestaande beschermde groepen mogen niet stilzwijgend omgezet worden. Dat verandert met terugwerkende kracht wat er over andere leden zichtbaar wordt; dat schrijft domeinregel 7 al voor en de AVG eist het ook (transparantie, art. 5 en 13). Advies: per lid toestemming vragen.
9. De top-10 (§4) begint met lichte groeimechanismen: achteraf laten tellen, een groepsrij "wie is al bezig", een buddy porren, groep delen met QR, en applaus op een voltooiing. Dat zijn S/M-klussen met veel waarde.
10. Veel is niet openbaar te zien. Wat er precies in een nudge staat, wat een ander lid ziet in een groep met meerdere leden, en hoe ze verwijderen en bewaren in de praktijk. Daarvoor staat een testaccount-lijst in §5.

---

## 2. Functietabel Habit Huddle

Kolommen: functie | wat het doet (eigen woorden) | bron | heeft GoalBuddies dit? | waarde | moeite | botst met een GB-regel?

**Nieuw sinds 15-08-2026** gemarkeerd met ✚. Bronnen: L = landingspagina, W*n* = `/whats-new?page=n`,
P = `/privacy`, T = `/tos`, G1 = `/group-habit-tracker`, F = `/habit-tracker-with-friends`,
A = `/accountability-group-app`, HG = `/habit-genie`, ZS = zoekresultaten, O = de ontleding (s-nummers) op de
tak. Alle opgehaald op 21-12-2026, behalve O.

### 2a. Check-in en vergeving

| Functie | Wat het doet | Bron | GoalBuddies? | Waarde | Moeite | Botst? |
|---|---|---|---|---|---|---|
| Vloer en plafond | Twee niveaus per gewoonte. Allebei tellen volledig mee voor de reeks | L (G) | **Ja**, domeinregel 8, `FloorCeiling`. Verschil: bij ons levert de vloer +1 en het plafond +2 | — | — | DR8/DR10: bij hen geen puntverschil (A, ze hebben geen score die daalt) |
| Flexibele check-in | Op een slechte dag inchecken op de vloer | L (G); volgens de FAQ betaald (G) | Ja, de vloer | — | — | Nee |
| Nachtuil-check-in | Tot 08:00 telt gisteren nog | L (G), betaald | **Nee** voor de Dagzet/dagreeks (`app/overzicht.tsx` wacht op QS8-253). Voor de week: het **achteraf-venster van de weekpas** bestaat (rij 65 in 002) | Hoog: "vergeten te loggen" is het goedkoopste verlies | S/M | Correctheidsregel 7 (via `shared/time`) |
| ✚ "Tel het voor gisteren" bij weekgewoonten | Een check-in na middernacht telt voor de vorige dag | W1, 18-12 (G) | Nee | Hoog (zelfde reden) | S | Regel 7 / `shared/time` |
| Foto bij check-in | Bewijs. Sinds 19-10 tot 4 foto's, achteraf te bewerken | L, W6 (G) | **Ja**, een foto als bewijs bij een voltooiing (rij 33) | Midden | S (bewerken, meerdere) | Nee |
| Notitie bij check-in, met @-vermelding | Vrije tekst bij de check-in, vrienden taggen | W1 08-12, W7 15-09 (G) | Deels: notitie bij een voltooiing en een chat. @-vermelding: **O** in de code | Midden | S | DR7: een notitie is voor de groep leesbaar |
| Streak freeze | Een gemiste dag verbruikt een freeze. Je verdient er 1 per 30 check-indagen, maximaal 5. Vanaf reeks 7 gaat hij automatisch | L; O s16/s17 (G) | **Ja**, de weekpas (DR10: beschermt de reeks, niet het punt) + achteraf-venster | — | — | Nee |
| ✚ Zelf een gemiste dag redden met een freeze | Handmatig achteraf | W8, 07-09 (G) | Ja, het achteraf-venster (rij 65) | — | — | Nee |
| ✚ Freeze per gewoonte | Eén freeze redt één overgeslagen gewoonte, de rest blijft staan | W3, 14-11 (G) | **O**: of de weekpas per doel of per week werkt, is hier niet nagekeken | Midden | S | Nee |
| ✚ Freezedagen op de kalender | Een geredde dag krijgt een eigen markering. De statistiek telt alleen echte check-ins | W5, 20-10 (G) | **O** voor de weekkalender in `src/schermen/statistiek` | Midden | S | DR7: alleen op je eigen kalender |
| Vakantiemodus | Tot 14 dagen pauze, reeks wacht, je blijft op het klassement staan | L; W10 10-08 (G) | **Ja**, de adempauze (0 punten). Wat de groep ziet: niets (rij 21) | — | — | Nee |
| Pauze per groep en dempen | Pauze los van weggaan. Dempen houdt directe steun door | O s14 (G) | **Ja**, dempen (rij 56) en de adempauze | — | — | Nee |
| ✚ Avondherinnering "sluit je dag af" | Optionele herinnering 's avonds | W9, 20-08 (G) | **Deels**: een avondherinnering staat in `src/modules/notifications/regels.ts` (A: werking niet nagekeken) | Midden | S | Nee |
| ✚ Geen "red je reeks"-melding op een vrije dag | Bij een weekgewoonte geen alarm als er niets op het spel staat | W1, 16-12 (G) | O | Midden: minder valse paniek | S | Nee |

### 2b. Groep en sociaal

| Functie | Wat het doet | Bron | GoalBuddies? | Waarde | Moeite | Botst? |
|---|---|---|---|---|---|---|
| Groep ("huddle") met eigen reeks per lid | Kleine groep, iedereen een eigen gewoonte | L, A (G) | **Ja**, buddy-groepen met onafhankelijke doelen (DR4) | — | — | — |
| ✚ Meerdere gewoonten per groep | Elke met een eigen reeks; elke telt mee voor de keten | W3, 04-11 (G) | **Ja**: een doel kan in meerdere groepen staan (rij 24), en een groep heeft doelen van iedereen | — | — | — |
| Gezamenlijke keten | Eén schakel per lid dat die dag incheckt. Sinds 04-12 begint hij bij 2 als het tweede lid incheckt | L, W2 (G) | **Ja**, De Ketting (rij 13), alleen oplopend, per periode | — | — | — |
| **"Wie heeft vandaag ingecheckt"** | De groep ziet een telling ("4 vandaag") en per lid een status "gedaan" of "porren" | G1, F (G) | **Nee**: bij ons ziet de groep geen per-lid-stand van deze week, alleen wat ingediend/goedgekeurd is (rij 3/4) | Hoog: dit is hun sociale trekkracht | M | **DR7**: "nog niet" van een ander = afleidbare achterstand |
| Reeks zichtbaar voor de groep | "Een reeks die je groep kan zien" | A, F (G) | **Ja** (A15, rij 2), zonder `best_streak` | — | — | Bij hen: een reset is zichtbaar (A) |
| Applaus en reacties per check-in | Juichen of reageren op een check-in. Sinds 31-10 gebundeld tot één melding per dag | L, W4 (G) | **Deels**: emoji-reacties op een chatbericht (A24) en op de weekafsluiting. Een "applaus" op een voltooiing zelf: O | Hoog | S/M | Nee |
| ✚ Groepsberichten in threads | De hele groep post en reageert in threads | W8 31-08, W1 18-12 (G) | **Ja**, groepschat (rij 8). Threads: O | Laag | M | Nee |
| ✚ Nudges ("porren") | Een vriend een duwtje geven. Sinds 18-11 krijg je een melding als hij daarna incheckt, en kun je dan juichen | A, W3 (G); de inhoud van de melding: **O** | **Nee** als handeling tussen leden. GB heeft wel een **eigen** herinnering (`nudge-besluit.ts`, systeem → jezelf) | Hoog | M | **DR7** (een nudge zegt "jij hebt nog niet") + spam (onwrikbare regel 5) |
| ✚ Wave terug / nudge-reeks | Over en weer zwaaien bouwt een dagelijkse reeks met één vriend. De nudge-reeks is alleen voor jezelf zichtbaar | W6 27-09, W7 25-09 (G) | Nee | Midden | M | DR9-achtig: een reeks per paar is een nieuw oppervlak |
| Dagelijks wedstrijdverslag / ochtendupdate | Automatische stand en herinnering; sinds 04-09 alleen als er nieuws is | L, W5, W8 (G) | **Deels**: weekafsluiting en seizoensrecap (rij 10, 14) | Midden | M | DR7: een verslag met "wie nog niet" botst |
| ✚ Dagelijkse botsamenvatting niet meer in de feed | Ze haalden een automatisch dagbericht uit de groepsfeed | W1, 11-12 (G) | n.v.t. | Les: te veel automatische berichten werkt tegen | — | — |
| Seizoenen | Maandstand, samenvatting om 08:00 groepstijd, winnaars getagd. De cadans is instelbaar | L; teardown §2.5 (G) | **Ja**, seizoensrecap met drie groepstotalen, nooit per persoon (rij 14) | — | — | DR7: winnaars taggen = ranglijst per persoon |
| ✚ Uitdagingsseizoenen | De groepsleider zet een start, finish en regels | W8, 04-09 (G) | Nee | Midden-hoog: geeft een groep een eindpunt; past bij doelen met een deadline | M/L | Nee, mits alleen optellend |
| Klassement | Groepen en leden gerangschikt op de keten; sinds 20-11 alleen actieve groepen | L, W3 (G) | **Ja**, klassement per groep met schakelaar (A57, rij 28/62/63), nooit voor team/automatisch | — | — | DR10 |
| Inactief lid | Wie stopt, wordt automatisch inactief en blokkeert de groep niet; behoudt zijn voortgang | L (G) | O | Midden | S/M | DR7: "inactief" voor anderen = afleidbaar gemis |
| Slapende groep | Na 30 dagen stil: één afscheid, daarna stilte; één check-in wekt hem | teardown; W5 26-10 (G) | **Ja** (`groepdetail.slaapt`, `alleenSlapendeGroepen` in `nudge-besluit.ts`) | — | — | — |
| Reeks blijft bij vertrek | Je reeks gaat mee als je een groep verlaat | L (G) | O | Laag | — | — |
| ✚ Aanmelden met matched / self-led / solo | Na je eerste gewoonte kies je: bij anderen, zelf leiden of alleen | W7 16-09, W9 27-08 (G) | **Ja**: een automatisch gevormde groep van onbekenden (rij 51), buddy zoeken (`app/mensen/zoek.tsx`, `app/groep/ontdek.tsx`) | — | — | DR7 (onbekenden = beschermd) |
| Publieke groepen, wereldfeed, Discover | Bladeren en meedoen. Sinds 08-12 elke dag een nieuwe mix | L, W1 (G) | **Deels**: een zoeklijst van groepen met beperkte velden (rij 29/38). **Geen** wereldfeed | Midden | L | **DR7 + PRD**: geen publieke groepen |
| Publiek consistentiepercentage per groep | Groepsgemiddelde, aan iedere bezoeker | O s20 (G) | Nee | Laag | S | **DR7** |
| ✚ Privégroep | Alleen leden zien check-ins, notities en foto's; de leider keurt toe | W2 04-12, L FAQ (G); volgens de FAQ betaald (G) | **Ja**: dat is bij ons de standaard voor elke groep | — | — | — |
| Exclusieve groep | Zichtbaar, maar meedoen alleen na goedkeuring | L (G) | **Ja**: aanvragen beoordelen (rij 39) | — | — | — |
| ✚ Gesponsorde groepen | Een betaler ("Champion") maakt een groep pro voor alle leden; banner en kroon | W3 05-11, W7 14-09, W2 04-12 (G) | Nee | Laag (commercieel) | L | **DR5/grens 1** (geld) |
| ✚ Uitnodigcode bij elke groep, ook exclusieve | Code naast het ledenaantal | W4, 26-10 (G) | **Ja**, uitnodigingscode (`app/uitnodiging/[code].tsx`) | — | — | — |
| ✚ Groep delen: verhaalafbeelding, QR, link | Vanuit het menu, plus de downloadlink van de app | W1, 20-12 (G) | **Deels**: link en code. QR/afbeelding: **nee** (geen treffers in `app/`) | Hoog (groei) | S/M | DR7: de afbeelding mag geen per-lid-stand tonen |
| Links openen zonder account | Je ziet de echte groep vóór je aanmeldt, en na de aanmelding zit je er al in | teardown, W3 05-11 (G) | **Ja**, uitnodigingspagina zonder account (rij 7) | — | — | — |
| Linkvoorbeelden als kaart | Groepslinks in berichten tonen een kaart | W8, 14-09 (G) | O | Laag | S | Nee |
| Discord-, Twitch-bot (Telegram komt) | De groep draait in Discord of een streamchat; check-ins synchroniseren | L, W2 04-12, W6 09-10 (G) | Nee | Laag (doelgroep zit er niet, teardown §5) | L | DR7: een dagbord "wie heeft ingecheckt" in Discord |

### 2c. Gewoonte maken, AI en bibliotheek

| Functie | Wat het doet | Bron | GoalBuddies? | Waarde | Moeite | Botst? |
|---|---|---|---|---|---|---|
| Habit Genie | Een paar vragen (wat telt nu, hoeveel tijd echt, wat stopt je meestal) → **vijf** gewoonten (sinds 25-11, eerder drie), elk met vloer en plafond. Gratis, "ongeveer twee minuten" | HG, W2, W3 (G). Of een account nodig is: O (de knop gaat naar `/app/start`). Volgens de ontleding vóór de aanmeldmuur (G, O §7) | **Ja**, AI-doelopsplitsing + vragenlijst met held (`src/schermen/vragenlijst`), doelcoach. Niet vóór aanmelden (besluit C) | — | — | Onwrikbare regel 5/6 (AI-kosten) |
| AI-aanbieder | Prompts gaan naar AI-aanbieders, "voor Pro-gebruikers" | P (G) | Ja, AI-laag | — | — | — |
| Habit Stacks (kant-en-klare sets) | Sets zoals bewegen, 75 dagen, ochtendroutine. Met één tik te starten | L, W2 (G) | **Nee**: geen sjabloonbibliotheek gevonden | Midden-hoog (koude start) | M | Nee |
| Bonusgewoonten | Extra gewoonten bovenop je hoofdgewoonte, elk met vloer of plafond | L, W4 (G) | Deels: meerdere weekdoelen per doel | Laag | — | — |
| Bibliotheek en gewoontepagina's om te kopiëren | Gewoonten van anderen bekijken en kopiëren | L (G) | Nee | Midden (SEO + koude start) | M/L | **DR4/DR7** als het doelen van echte leden zijn; sjablonen zonder persoon botsen niet |
| ✚ Gewoontepagina met frequentie, "deze week gedaan" en einddatum | De gewoonte draagt een ritme en een eind | W1, 18-12 (G) | **Ja, sterker**: doelen met een deadline, mijlpalen, weekdoelen | — | — | — |
| ✚ Eén bewerkpagina: frequentie, einddatum, groep, verplaatsen, pauzeren, stoppen | | W1, 15-12 (G) | Deels: `app/doel/bewerk/[id].tsx` (A: inhoud niet nagekeken) | Midden | S/M | Nee |
| Doel- en identiteitsvraag | "Wat wil ik bereiken" en "wie wil ik worden" als kop van de gewoonte | teardown §2.7; W10 (G) | **Deels**: "hoe wil je je voelen" (rij 60, privé) en de held | Midden | S | Nee, mits privé |
| ✚ Gratis tools zonder account (± 28) | Calculators, trackers, werkblad "Plan 2027" met een herinnering na 90 dagen | L, W1 09-12, W8 02-09 (G) | Nee | Midden (SEO, bovenkant van de trechter) | S per tool | Onwrikbare regel 5/6 als er AI in zit |
| Ondertekende belofte (7/14/30/90 dagen) | Met de vinger tekenen in de aanmelding | O §7 (G) | **Ja, zwaarder**: weekbelofte en commitments (DR5/DR11) | — | — | — |

### 2d. Beloning, statistiek, profiel en commercie

| Functie | Wat het doet | Bron | GoalBuddies? | Waarde | Moeite | Botst? |
|---|---|---|---|---|---|---|
| ✚ XP en acht rangen | Check-ins en juichen leveren XP op, met beloningen per rang. Een rang-omhoog wordt in Discord met naam getoond | W6 27-09, 07-10 (G) | **Deels**: XP alleen voor de eigenaar, alleen oplopend (QS8-734, rij 55). Rangen: **O** | Midden | S/M | **DR10**: XP nooit voor een groepslid |
| Prestaties | Mijlpalen voor reeksen, aantallen, sociaal, tijdstip, een geheime freeze-prestatie; zeldzaamheid; delen | O s6–s10 (G) | **Ja**: het Prestatiescherm en het delen van een prestatie in één groep (rij 53) | — | — | DR7: geen prestatie op een gebruikte weekpas |
| Statistiek | 30/90/365/altijd, kalender, ritme (deel van de dag), sociaal ("wie juichte het meest"). ✚ per gewoonte (05-11). ✚ Overview, Rhythm, Social (25-09). Lange periode betaald | L, W3, W7 (G) | **Ja**: `app/statistiek.tsx` met periode-, tijdstip- en weekkalendervorm | — | — | — |
| ✚ Deelstatistiek per groep | Groepspagina met deelnamecijfers over periodes, sorteren en delen | W9, 22-08 (G) | **Nee** | Laag | M | **DR7**: deelname per lid = gemis afleidbaar |
| Publiek profiel | Reeks, beste reeks, aantal dagen, groepen, freezes, tabs | O s4 (G); "Profiles: public track record" L (G) | **Deels**: het profiel van een groepsgenoot (rij 58), beperkt | — | — | **DR7**: `best_streak` bewust weg |
| Style Studio | Thema's, confetti, ringen, flair, koppen; ✚ sets, ✚ passen, ✚ lichte modus. Meest betaald | L, W2, W7 (G) | **Deels**: zeven uiterlijken (QS8-723), eigenaar-only (rij 54). Geen betaalde cosmetica | Laag | — | DR5/grens 1 bij betaling |
| ✚ Nieuwe indeling in vier tabbladen (Vandaag, Check-ins, Ontdek, Ik) | 25-11 | W2 (G) | GB: vijf tabs (Vandaag, Doelen, Groep, Lijst, Profiel) | Midden (UX) | M | Geen; wel ToS §7 als je hun vormgeving kopieert |
| ✚ "Vandaag" over alle groepen | Elke gewoonte uit alle groepen, met hoeveel er nog over zijn, en per vriend de gedane gewoonte | W5 26-10, W4 31-10 (G) | **Ja** voor je eigen doelen (`src/schermen/vandaag`). "Per vriend wat hij deed": nee | Hoog | M | DR7 voor het vriendendeel |
| ✚ Teller op het app-pictogram | Openstaande check-ins + ongelezen | W8, 13-09 (G) | O | Midden | S | Nee |
| ✚ Meldingen beperken | Max. 1 check-in-push per dag; applaus en waves gebundeld; e-mail overslaan als push werkt | W3 20-11, W4, W2 (G) | **Deels**: stiltetijden (`src/shared/time/stilte.ts`) en nudge-poorten. Een daglimiet per groep: O | Midden | S | Nee |
| ✚ Haptiek bij XP | Trilling per XP-winst | W6, 04-10 (G) | O | Laag | S | Nee |
| Abonnementen | Builder/Champion. In augustus $5 en $9 per maand; nu geen prijs op de landingspagina | teardown; L (G: geen prijs) | Nee | — | — | **DR5** (nooit geld) en grens 1 |
| Openbaar changelog met ideeënformulier | 30 updates in 30 dagen, 16 pagina's | W1 (G) | Nee (wel intern) | Midden (vertrouwen, marketing) | S | Nee |

### 2e. Wat GoalBuddies heeft en Habit Huddle (openbaar) niet

Peer-goedkeuring als autorisatiegrens (DR3), commitment devices met straf/beloning (DR5/DR11), de weekbelofte,
een instelbare persoonlijke weekstart die tellingen stuurt (DR1; bij hen stuurt hij alleen de kalender, sinds
30-08 ook maandag, W9), deadline verschuiven met akkoord van een buddy (A7), Risico-radar en hulpvraag,
weekafsluiting met vragen, mijlpalen en AI-roadmap, teamdoelen en organisaties, De Lijst met gedeelde taken,
de Dagzet en de helden. **Let op:** de gaten 1 en 5 uit onze teardown (geen deadline, alleen dagritme) worden
kleiner door hun weekgewoonten met einddatum (W1, 15 t/m 18-12, G). Sinds wanneer weekgewoonten bestaan: **O**
(pagina 11–16 niet gelezen).

---

## 3. Privacy- en zichtbaarheidsmodel

### 3a. Wat Habit Huddle een ander laat zien

| Gegeven | Wat een groepslid ziet | Wat een niet-lid of iedereen ziet | Instelbaar? | Label en bron |
|---|---|---|---|---|
| Check-in van vandaag | Ja, met een telling "X vandaag" | Check-ins zijn "publicly visible to all users" | Ja, in een **privégroep** alleen voor leden (sinds 04-12; volgens de FAQ betaald) | G: P, G1, W2, L |
| **Wie (nog) niet heeft ingecheckt** | Ja: per lid "gedaan" of "porren" | O | O | G: G1, F (marketingvoorbeeld). Wat dat in de app precies toont: **O** |
| Een gemiste dag als bericht | Nee: "misses are never on display" | Nee | — | G: L (eigen bewering). Of het in de app klopt: O |
| Huidige reeks | Ja | "may be publicly displayed" | O | G: P, A |
| Verbroken reeks | Niet als bericht. **Afleidbaar** uit een zichtbare reeks die terugvalt | idem | O | A |
| Beste reeks | Op het profiel | Op het publieke profiel | O | G: O s4 |
| Notities en foto's | Ja | Ja in niet-privégroepen (A: "checkins, notes and photos" alleen voor leden **pas** bij privé) | Privégroep | G: W2 04-12; A |
| Kalender van aanwezige dagen | "Je groep ziet het met je" | O | O | G: G1 |
| Tijdstip van inchecken | Een tijdstip-prestatie (vóór 07:00, na 23:00) is deelbaar; een ritmekaart staat in je eigen statistiek | O | O | G: O s5–s10; of anderen tijden zien: **O** |
| Klassement en punten | Per groep op de keten; XP en rang (rang-omhoog met naam in Discord) | Klassementen "may be publicly displayed"; Hall of Fame | O | G: P, W6, L |
| Deelname per lid | Groepspagina met deelnamecijfers, sorteren en delen | O | O | G: W9 22-08 |
| Consistentie van de groep | — | Percentage per groep aan iedere bezoeker | Nee | G: O s20 |
| Inactief lid | Automatisch inactief | O | Nee | G: L |
| Nudge-reeks | Alleen voor jezelf | — | — | G: W7 25-09 |
| Profiel (naam, gebruikersnaam, avatar) | Ja | Ja, voor andere gebruikers | O | G: P |

### 3b. Wat hun privacyverklaring en voorwaarden zeggen (G, P en T, 21-12-2026)

- **AVG/GDPR:** wordt niet genoemd, en er staat **geen rechtsgrond**. Rechten "hangen af van je locatie":
  inzage, rectificatie, overdraagbaarheid, bezwaar en beperking. Verzoeken gaan naar een e-mailadres. Het
  recht op **wissen staat niet in de lijst**.
- **Bewaren:** account- en habitdata tot je het account verwijdert; betaaldata zolang de wet het vraagt;
  supportberichten 2 jaar; geanonimiseerde analytics onbeperkt.
- **Verwijderen:** volgens de ToS zelf te doen in de accountinstellingen. Er staat geen termijn en geen
  procedure.
- **Verwerkers:** Stripe, Google Firebase (push en analytics), AI-aanbieders (habitprompts voor Pro), en
  ongenoemde hosting.
- **Doorgifte:** "naar andere landen" met "passende waarborgen", zonder dat er een mechanisme genoemd wordt.
- **Leeftijd:** de ToS zegt 13 jaar; de privacyverklaring zegt niets over kinderen.
- **Geen datum** op beide documenten. Geen rechtspersoon in de ToS; de zoekresultaten noemen NAVETZ INC als
  uitgever (ZS, niet zelf gezien).
- **Gebruikerscontent:** een wereldwijde, kosteloze licentie aan Habit Huddle (T).

**Oordeel van de privacy-jurist (A, geen juridisch advies):** uit deze openbare stukken blijkt **niet** dat
Habit Huddle aan de AVG voldoet. Het ontbreken van een rechtsgrond, van het wisrecht en van een
doorgiftemechanisme zijn bij een Europese toezichthouder gebruikelijke punten van kritiek. Dat zij iets doen,
maakt het voor ons dus niet toegestaan. "Habit Huddle-niveau" is een **productniveau**. De wettelijke vloer is
de AVG, en die wordt door onze eigen jurist bepaald (zie `docs/research/vragen-voor-de-jurist-organisaties-en-teamdoelen.md`).

### 3c. Per regel: onze regel, wat Habit Huddle-niveau betekent, wat de AVG laat staan

| Regel | Onze regel nu | Habit Huddle-niveau concreet | Wat wettelijk (AVG) toch moet blijven | Gevolg voor bestaande beschermde groepen |
|---|---|---|---|---|
| **DR3** peer-goedkeuring | Alleen een groepsgenoot keurt goed, nooit jezelf, in RLS + constraint | Habit Huddle heeft **geen** goedkeuring: zelf inchecken telt (teardown §3). Op HH-niveau: een voltooiing telt meteen, en goedkeuren wordt optioneel of verdwijnt | Niets: dit is een productkeuze, geen privacyregel. **Maar** als goedkeuring blijft bestaan, moet de autorisatiegrens blijven (art. 32 beveiliging; anders keurt een vreemde je goed) | Geen privacygevolg. Wel: punten, reeks en straf leunen op `approved`; wordt dat optioneel, dan verandert wat een straf laat vervallen (**grens 1**, Quinten) |
| **DR4** onafhankelijke doelen, zichtbaarheid via RLS | Een groepslid ziet alleen wat de groepsinstellingen toestaan; geen titels in systeemberichten | De groep ziet je doel, je vloer en plafond, je check-ins/voltooiingen, notities en foto's. Publieke groepen: iedereen | **Privacy by default (art. 25 lid 2):** standaard niet zichtbaar voor een "onbepaald aantal personen" zonder actie van de gebruiker, dus **nooit standaard publiek**. Binnen een gekozen groep mag het. **Gezondheids- of verslavingsdoelen** (afvallen, stoppen met drinken) zijn bijzondere persoonsgegevens (art. 9): uitdrukkelijke toestemming nodig om ze te delen. **De afdwinging in de database blijft** (art. 32): RLS is de beveiligingsmaatregel, niet de regel | Wat er in een beschermde groep nu verborgen is, wordt zichtbaar. Dat is nieuwe verwerking van bestaande gegevens voor andere ontvangers, dus **informeren en toestemming** (art. 5 lid 1a, 13) |
| **DR5** commitment devices | Expliciet bevestigd, auditeerbaar, nooit stil, nooit geld | Habit Huddle heeft alleen een getekende belofte **zonder** gevolg. Er is geen HH-niveau om naar te versoepelen | Expliciet bevestigen is ook consumentenrecht (geen verrassingen). **Nooit geld** is ons besluit (QS8-86), geen wet | Geen |
| **DR7** falen nooit publiek | Alleen positieve signalen; 3 routes via de gebruiker; open/beschermd per groep (A41); zes oppervlakken altijd dicht | De groep ziet **wie vandaag/deze week al iets gedaan heeft en wie niet** ("porren"), de reeks (dus ook een reset), de eigen kalender, de deelname per lid, en een nudge naar wie nog niet heeft ingecheckt. **Geen** bericht "X heeft gefaald" en **geen** tellers die dalen. Concreet voor GB: `weekly_goals` met `missed` voor groepsgenoten leesbaar in open groepen, een rij "nog bezig / gedaan" per lid, `best_streak` terug op het profiel, de groep zien dat iemand inactief is | **Realtime `REPLICA IDENTITY FULL` blijft verboden.** Dat lekt naar **niet-leden**: een beveiligingslek (art. 32), geen niveaukeuze. **Teamgroepen blijven streng:** een werkgever die gemiste weken van werknemers ziet, is een personeelsvolgsysteem: een **DPIA** (art. 35), instemming van de **ondernemingsraad** (WOR art. 27 lid 1 sub l), en toestemming van een werknemer is zelden vrij (EDPB-richtsnoeren). **Groepen van onbekenden:** standaard beschermd (art. 25 lid 2). **Accountverwijdering** blijft alles meenemen wat de wet eist (art. 17) | **Niet stilzwijgend omzetten** (A41 en de AVG). Drie opties; zie de vraag hieronder. Advies: (b) |
| **DR9** Dagzet standaard privé, geen punten | Privé; delen kan per regel | Habit Huddle-check-ins zijn de dagregel, en ze zijn publiek of in de groep zichtbaar; ze leveren XP op | De standaard **mag niet publiek** (art. 25 lid 2). "Standaard zichtbaar voor de groep" kan, mits de gebruiker bij het aanmaken van de groep of bij de eerste Dagzet duidelijk wordt geïnformeerd. Een dagboekregel kan gezondheidsinformatie bevatten (art. 9) | Bestaande Dagzetten blijven privé. Alleen nieuwe regels volgen de nieuwe standaard (terugwerkende kracht = nieuwe toestemming) |
| **DR10** puntenmodel en puntenprivacy | `points_ledger` eigenaar-only; klassement per groep via schakelaar (A57); XP eigenaar-only; geen daling zichtbaar | Habit Huddle toont het klassement in de groep en mogelijk publiek, en XP/rang met naam. **Hun tellers dalen niet** (keten en XP lopen alleen op). Concreet voor GB: XP en rang voor groepsleden zichtbaar, klassement standaard aan, maar **het puntentotaal met −1 is géén HH-niveau**: Habit Huddle toont nergens een score die daalt | Geen specifieke wettelijke eis buiten transparantie. Bestaande al verdiende punten van een groep worden zichtbaar bij aanzetten: dat staat al in de bevestiging van `zet_groepsklassement()` (A57) | Bij beschermde groepen staat het klassement uit tot een beheerder het aanzet (A57). Op HH-niveau zou het overal aan gaan: dat geeft met terugwerkende kracht de punten van ieder lid prijs, dus **per lid toestemming** of alleen punten vanaf de omzetting |
| **DR11** straf alleen bij een verstreken deadline; leesrecht pas bij `due` | | Habit Huddle heeft geen straf. Geen HH-niveau | — | Geen |
| Weekpas en adempauze onzichtbaar (rij 19/21) | De groep ziet niets | Habit Huddle: een vakantie houdt je op het klassement; freezedagen op de eigen kalender; een geheime freeze-prestatie (of anderen die zien: O) | — | Op HH-niveau mag een groep zien dat iemand pauzeert. Dat is een nieuw oppervlak → informeren |

**Vraag voor de product owner (multiple choice):** hoe gaan we om met de beschermde groepen die al bestaan
als de regels naar Habit Huddle-niveau gaan?
- (a) Bestaande groepen blijven beschermd; alleen nieuwe groepen krijgen de nieuwe standaard.
- **(b) Elk lid krijgt één keer de vraag "ja, laat mijn groep ook zien wat ik nog niet gedaan heb". Wie niet antwoordt, blijft beschermd. — advies**, omdat het zonder terugwerkende kracht werkt, per persoon is, en past bij A41 en de AVG.
- (c) Alle groepen gaan om, met een melding vooraf en een opt-out van 14 dagen. Dat is snel, maar juridisch het zwakst (stilzwijgen is geen toestemming) en het raakt het vertrouwen.

---

## 4. Top-10 advies, gerangschikt op waarde ÷ moeite

| # | Functie | Waarom | Visuele keuze voor de PO (wordt een aanvinkbaar voorbeeld) | Risico |
|---|---|---|---|---|
| 1 | **Achteraf laten tellen** ("telt voor gisteren / vorige week", tot 08:00 lokale tijd) voor de Dagzet en voor een weekdoel net na het weekeinde | Het goedkoopste verlies bij Habit Huddle-gebruikers is vergeten loggen; ze bouwden het twee keer (nachtuil, 18-12). Voltooit QS8-253 (nachtuil-marge) | Waar de knop staat: (a) een balk boven Vandaag, (b) een regel op de weekdoelkaart, (c) een vraag bij openen van de app | `shared/time` (regel 7); twee weekstarts testen; samenloop met het achteraf-venster van de weekpas |
| 2 | **Groepsrij "wie is deze week al bezig"**: alleen positief (gedaan / ingediend) | Hun sterkste sociale trek ("4 vandaag"). Met DR7 strikt = alleen wie wél iets deed. Op HH-niveau ook "nog niet" | (a) alleen avatars van wie iets deed, (b) avatars van iedereen met gedaan/nog niet, (c) alleen een telling "3 van 5" | **DR7**: (b) en (c) maken achterstand afleidbaar. Database-afdwinging en `security-reviewer`. Nooit in een teamgroep |
| 3 | **Een buddy porren** met een melding "ze is net bezig geweest" als terugkoppeling, rate-limited | Groepsdruk zonder "streak cop"; Habit Huddle verfijnde het drie keer (25-09, 27-09, 18-11) | Hoe de por eruitziet: (a) knop bij de avatar, (b) knop in de groepsrij van #2, (c) alleen vanuit de chat | DR7 (een por zegt "jij nog niet"); spam (onwrikbare regel 5: limiet per dag); nieuwe meldingsstroom. Inhoud bij Habit Huddle: **O** |
| 4 | **Groep delen met QR-code en verhaalafbeelding** | Groei: delen buiten de app; ze bouwden het op 20-12 | (a) staande kaart met groepsnaam + QR, (b) liggende linkkaart, (c) alleen QR | De afbeelding mag geen per-lid-stand tonen (DR7); geen namen van leden op een publiek beeld (art. 25) |
| 5 | **Applaus op een voltooiing of goedkeuring**, gebundeld tot één melding per dag | Positief signaal waar DR7 geen moeite mee heeft; past bij peer-goedkeuring | (a) één applausknop, (b) een kleine reeks vaste reacties (A24-lijst), (c) applaus + korte reactie | Laag; let op de emoji-regel (alleen de vaste reactielijst) |
| 6 | **Meldingsrust**: max. één groepspush per groep per dag, applaus en porren gebundeld | Habit Huddle snoeide hun meldingen in november; minder afhakers | (a) samenvatting 's avonds, (b) direct, maar max. 1, (c) gebruiker kiest | Laag; raakt `stilte.ts` en `shared/time` |
| 7 | **Sjablonenbibliotheek** (kant-en-klare doelen met vloer en plafond, met één tik te starten) | Lost de koude start op en is SEO-oppervlak; Habit Stacks | (a) raster van kaarten per thema, (b) lijst met zoekbalk, (c) alleen in de onboarding | Zonder echte leden (DR4/DR7). Eigen teksten (ToS §7). Geen AI-call per bezoek |
| 8 | **Uitdagingsseizoen door de groepsleider** (start, finish, regels) | Geeft een groep een eindpunt; past bij onze doelen met een deadline | (a) banner boven de groep met een aftelling, (b) een kaart in het groepsoverzicht, (c) een eigen tab | DR7: einduitslag alleen als groepstotaal of als optellend klassement; DR1 (`currentGroupPeriod`) |
| 9 | **Beschermde week zichtbaar op je eigen kalender** (een eigen markering voor een weekpas/adempauze; statistiek telt alleen echte weken) | Eerlijke eigen voortgang, geen schaamte | (a) eigen pictogram, (b) gearceerde tegel, (c) kleurtint uit de tokens | Alleen eigenaar; geen kleur buiten de tokens |
| 10 | **Gratis tools op de website zonder account** (bv. "doel naar weekplan", "vloer en plafond bedenken") | Bovenkant van de trechter; zij hebben er ± 28 | (a) één tool op de landingspagina, (b) een aparte toolspagina, (c) een tool die eindigt in "maak een account" | AI-kosten (regels 5/6): geen AI zonder account of met een limiet per apparaat (besluit C); Hostinger-hosting |

**Niet in de top-10, wel overwogen:** XP-rangen zichtbaar voor de groep (pas na een besluit over DR10, zie
§3c), een publieke Discover (botst met de PRD), Discord/Twitch (doelgroep), gesponsorde groepen (DR5),
deelstatistiek per lid (DR7) en hun tabindeling (ToS §7, en de huisstijl is al besloten in QS8-722).

---

## 5. Vaststellen met een testaccount (de product owner, gratis account tenzij anders vermeld)

1. Wat een **ander lid** in een groep met ≥ 2 leden van jou ziet als je vandaag **niet** hebt ingecheckt (status, kleur, tekst, "porren"-knop).
2. De **nudge**: wie mag hem sturen, wat de ontvanger leest, en of die melding zegt dat je nog niet hebt ingecheckt. (Volgens Quinten op 18-11 alleen met een betaald account te zien; **grens 1** als er een betaald account voor nodig is.)
3. Of een **verbroken reeks** voor anderen zichtbaar is (terugval naar 0 in de feed, op het profiel of op het klassement) en of `beste reeks` publiek staat.
4. Of **notities en foto's** in een **niet-privé**groep zichtbaar zijn voor niet-leden of in de wereldfeed.
5. Wat de **deelnamestatistiek per groep** (22-08) per lid toont, en of anderen jouw **tijdstip** van inchecken zien.
6. Of een groepsgenoot ziet dat je een **freeze of vakantie** gebruikt (kalender, feed, prestatie).
7. Hoe **inactief** zichtbaar is voor anderen.
8. De **weekgewoonte**: hoe frequentie, "deze week gedaan" en de einddatum werken, en wat er gebeurt bij het einde.
9. **Uitdagingsseizoenen**: wat de leider instelt, en hoe de einduitslag en de winnaars getoond worden.
10. **Account verwijderen**: waar het zit, wat er direct weg is, of check-ins in groepen blijven staan, of er een bevestigingsmail komt en hoe lang het duurt. En een **inzage- of wisverzoek** per e-mail: reactietijd en inhoud.
11. De **cookiebanner en toestemming** bij de eerste bezoek (EU), en de locatie- en tijdzonevraag.
12. Of de **Habit Genie** zonder account een plan maakt (wat de AI-kosten van een anonieme bezoeker betekent).
13. **Prijzen** van de betaalde niveaus (niet op de landingspagina). Alleen bekijken, niet afsluiten (grens 1).
14. De **App Store- en Google Play-pagina's**: beschrijving, privacylabel ("data linked to you", data safety, "kan verwijdering aanvragen"), versiegeschiedenis en reviews. Die waren vanuit deze sessie niet bereikbaar. Zelf in een browser openen kan; er is geen account voor nodig.

---

## 6. Bronnen (opgehaald 21-12-2026, tenzij anders vermeld)

| Code | URL | Opgehaald |
|---|---|---|
| L | https://habithuddle.com/ (functies, FAQ, live cijfers: 69.562 check-ins, 1.052 actieve groepen, langste keten 846) | 21-12-2026 |
| W1 | https://habithuddle.com/whats-new (5 t/m 20-12-2026; "30 updates in de laatste 30 dagen", 16 pagina's) | 21-12-2026 |
| W2 | https://habithuddle.com/whats-new?page=2 (25-11 t/m 05-12) | 21-12-2026 |
| W3 | https://habithuddle.com/whats-new?page=3 (04-11 t/m 20-11) | 21-12-2026 |
| W4 | https://habithuddle.com/whats-new?page=4 (26-10 t/m 04-11) | 21-12-2026 |
| W5 | https://habithuddle.com/whats-new?page=5 (19-10 t/m 26-10) | 21-12-2026 |
| W6 | https://habithuddle.com/whats-new?page=6 (27-09 t/m 19-10) | 21-12-2026 |
| W7 | https://habithuddle.com/whats-new?page=7 (14-09 t/m 25-09) | 21-12-2026 |
| W8 | https://habithuddle.com/whats-new?page=8 (31-08 t/m 14-09) | 21-12-2026 |
| W9 | https://habithuddle.com/whats-new?page=9 (18-08 t/m 30-08) | 21-12-2026 |
| W10 | https://habithuddle.com/whats-new?page=10 (10-08 t/m 18-08) | 21-12-2026 |
| HG | https://habithuddle.com/habit-genie | 21-12-2026 |
| A | https://habithuddle.com/accountability-group-app | 21-12-2026 |
| G1 | https://habithuddle.com/group-habit-tracker | 21-12-2026 |
| F | https://habithuddle.com/habit-tracker-with-friends | 21-12-2026 |
| P | https://habithuddle.com/privacy (geen versiedatum) | 21-12-2026 |
| T | https://habithuddle.com/tos (geen versiedatum) | 21-12-2026 |
| ZS | WebSearch-resultaten over apps.apple.com/app/id6754891107 (5,0 uit **2** beoordelingen, "Free · In-App Purchases", uitgever NAVETZ INC), alternativeto.net/software/habit-huddle (geen reviews), discordbotlist.com/bots/habit-huddle, een wip.co-bericht van een gebruiker. **Samenvatting van de zoekmachine; de pagina's zelf niet geopend** | 21-12-2026 |
| — | apps.apple.com, play.google.com, wip.co: **niet bereikbaar** (netwerkinstelling van de sessie) | 21-12-2026 |
| — | Product Hunt en Reddit: **niets gevonden** over Habit Huddle in de zoekresultaten | 21-12-2026 |
| O | De ontleding habit-huddle-app-ontleding op `origin/claude/habithuddle-app-ontleding` (s1–s20 van 16 en 18-11-2026; ToS/privacy 10-11-2026) | op die tak, niet op `main` |
| — | `docs/research/habit-huddle-teardown.md` (15-08-2026), `docs/research/verbeterplan-goalbuddies-uit-habit-huddle.md` (18-11-2026) | in de repo |

**Niet gelezen:** `/whats-new` pagina 11–16 (vóór 10-08-2026, valt onder de oude teardown), `/blog`,
`/statistics`, `/founder`, `/discord`, `/twitch`, `/app/stacks`. AVG-artikelen worden genoemd vanuit
algemene kennis en zijn hier **niet** tegen een bron gecontroleerd; laat ze toetsen door een jurist.
