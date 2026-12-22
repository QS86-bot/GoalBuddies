# Knoppen-inventaris QS8-995

Alle 338 knoppen in `app/` en `src/` (`Button` en `Pictogramknop`), geteld op 22-12-2026.
Advies: **175** alleen symbool (waarvan 62 al een `Pictogramknop` zijn, een deel nog met tekst ernaast),
**119** tekst blijft, **44** vraag.

⚠️ Het advies is met een woordenlijst gemaakt op de zichtbare tekst en daarna per groep doorgelezen, niet per knop in zijn
scherm bekeken. "Vraag" is meerkeuzevraag 7, 8 of 9 uit `VOORSTEL.md`. Keuzeknoppen (`Choice`) staan er niet in: die houden tekst.

| plek | tekst | nu | advies | reden |
| --- | --- | --- | --- | --- |
| app/(tabs)/doelen.tsx:146 | Nieuw doel | plus | alleen symbool | is al een symboolknop |
| app/(tabs)/doelen.tsx:154 | Kies een kant-en-klaar doel | magnify | alleen symbool | is al een symboolknop |
| app/(tabs)/doelen.tsx:169 | Liever zelf invullen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/(tabs)/doelen.tsx:205 | Meer doelen laden | Button | alleen symbool | geen uitzondering |
| app/(tabs)/groep.tsx:144 | Groep aanmaken | plus | alleen symbool | is al een symboolknop |
| app/(tabs)/groep.tsx:152 | Ik heb een uitnodiging | Button | tekst blijft | ergens aan beginnen met anderen |
| app/(tabs)/groep.tsx:155 | Een groep vinden om mee te doen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/(tabs)/groep.tsx:165 | Iemand zoeken op naam | magnify | alleen symbool | is al een symboolknop |
| app/(tabs)/lijst.tsx:185 | Toevoegen | plus | alleen symbool | is al een symboolknop |
| app/(tabs)/lijst.tsx:254 | Meer laden | Button | alleen symbool | geen uitzondering |
| app/(tabs)/lijst.tsx:451 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/(tabs)/lijst.tsx:454 | Opslaan | Button | alleen symbool | geen uitzondering |
| app/(tabs)/lijst.tsx:593 | Niet meer delen | Button | tekst blijft | stoppen |
| app/(tabs)/lijst.tsx:617 | Delen | share-variant-outline | alleen symbool | is al een symboolknop |
| app/(tabs)/lijst.tsx:657 | Delen | share-variant-outline | alleen symbool | is al een symboolknop |
| app/(tabs)/lijst.tsx:696 | Zet "{titel}" hoger in de lijst | arrow-up | alleen symbool | is al een symboolknop |
| app/(tabs)/lijst.tsx:702 | Zet "{titel}" lager in de lijst | arrow-down | alleen symbool | is al een symboolknop |
| app/(tabs)/lijst.tsx:708 | Tekst van "{titel}" wijzigen | pencil-outline | alleen symbool | is al een symboolknop |
| app/(tabs)/lijst.tsx:709 | "{titel}" verwijderen | trash-can-outline | tekst blijft | verwijderen |
| app/(tabs)/profiel.tsx:168 | Uitloggen | Button | tekst blijft | stoppen |
| app/(tabs)/profiel.tsx:220 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| app/(tabs)/profiel.tsx:233 | Organisatie aanmaken | Button | alleen symbool | geen uitzondering |
| app/(tabs)/profiel.tsx:237 | Lid worden met een code | Button | tekst blijft | ergens aan beginnen met anderen |
| app/(tabs)/profiel.tsx:254 | Bekijk je profiel | Button | alleen symbool | geen uitzondering |
| app/(tabs)/profiel.tsx:268 | Prestaties bekijken | trophy-outline | alleen symbool | is al een symboolknop |
| app/(tabs)/profiel.tsx:280 | Statistieken bekijken | chart-line | alleen symbool | is al een symboolknop |
| app/(tabs)/profiel.tsx:336 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| app/(tabs)/profiel.tsx:348 | Meldingen bekijken | bell-outline | alleen symbool | is al een symboolknop |
| app/aanmelden.tsx:117 | Account maken | Button | tekst blijft | toestemming of account |
| app/aanmelden.tsx:121 | Ik heb al een account | Button | tekst blijft | toestemming of account |
| app/aanmelden.tsx:134 | Probeer eerst zonder account | Button | tekst blijft | toestemming of account |
| app/aanmelden.tsx:146 | (data) | Button | tekst blijft | toestemming of account |
| app/aanmelden.tsx:190 | Code onthouden | Button | tekst blijft | toestemming of account |
| app/beoordelen.tsx:156 | Lijst verversen | refresh | alleen symbool | is al een symboolknop |
| app/beoordelen.tsx:191 | Vorige | Button | alleen symbool | geen uitzondering |
| app/beoordelen.tsx:203 | Meer laden | Button | alleen symbool | geen uitzondering |
| app/beoordelen.tsx:213 | Terug | Button | alleen symbool | geen uitzondering |
| app/beoordelen.tsx:271 | Terugdraaien | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/beoordelen.tsx:274 | Klopt zo | Button | tekst blijft | goedkeuren of oordelen |
| app/beoordelen.tsx:422 | Vraag versturen | Button | alleen symbool | geen uitzondering |
| app/beoordelen.tsx:430 | Toch niet | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/beoordelen.tsx:441 | Goedkeuren | Button | tekst blijft | goedkeuren of oordelen |
| app/beoordelen.tsx:446 | Vertel me meer | Button | tekst blijft | goedkeuren of oordelen |
| app/doel/[id].tsx:309 | Doel bewerken | pencil-outline | alleen symbool | is al een symboolknop |
| app/doel/[id].tsx:468 | Klaar, naar mijn overzicht | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:618 | Verzoek intrekken | Button | tekst blijft | stoppen |
| app/doel/[id].tsx:660 | Vraag om te verzetten | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:753 | Verzoek versturen | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:761 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:838 | Vastleggen | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:917 | Niet meer delen met deze groep | Button | tekst blijft | stoppen |
| app/doel/[id].tsx:953 | Delen met {naam} | Button | vraag | delen is een toestemming; staat niet op de lijst van Quinten (MC 9) |
| app/doel/[id].tsx:1029 | Ja, afwikkelen | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1032 | Terug | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1077 | Deze persoon aanwijzen | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1084 | Ik heb hem nagekomen | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1210 | Ja, leg dit vast | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1213 | Terug | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1379 | Naar je groepen | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1442 | Ja, leg dit vast | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1445 | Terug | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1505 | Verder | Button | tekst blijft | straf of belofte |
| app/doel/[id].tsx:1597 | Dit doel is af | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/[id].tsx:1647 | Terughalen | Button | tekst blijft | archiveren of zichtbaarheid |
| app/doel/[id].tsx:1830 | Vraag om hulp | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/[id].tsx:1844 | Nu even niet | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/[id].tsx:1886 | Versturen | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:1894 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:1931 | Verbergen | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:1935 | Waarom? | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/[id].tsx:2019 | Toon het spoor | chevron-down | tekst blijft | straf of belofte |
| app/doel/[id].tsx:2054 | Verberg het spoor | chevron-up | tekst blijft | straf of belofte |
| app/doel/[id].tsx:2232 | Toch niet gehaald | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:2236 | Gehaald | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:2253 | Weekstappen | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:2263 | {titel} omhoog | arrow-up | alleen symbool | is al een symboolknop |
| app/doel/[id].tsx:2271 | {titel} omlaag | arrow-down | alleen symbool | is al een symboolknop |
| app/doel/[id].tsx:2285 | Mijlpaal {titel} bewerken | pencil-outline | alleen symbool | is al een symboolknop |
| app/doel/[id].tsx:2294 | {titel} verwijderen | trash-can-outline | tekst blijft | verwijderen |
| app/doel/[id].tsx:2389 | Toevoegen | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:2397 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:2412 | Mijlpaal toevoegen | plus | alleen symbool | is al een symboolknop |
| app/doel/[id].tsx:2508 | Bewaren | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:2516 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:2587 | Bewaren | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:2595 | Laat maar | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/doel/[id].tsx:2875 | Weekdoel toevoegen | plus | alleen symbool | is al een symboolknop |
| app/doel/[id].tsx:2997 | Toevoegen | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:3005 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:3189 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:3251 | Inplannen | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:3262 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:3276 | Adempauze inplannen | Button | alleen symbool | geen uitzondering |
| app/doel/[id].tsx:3506 | Per ongeluk aangemaakt? Weggooien | Button | tekst blijft | verwijderen |
| app/doel/bewerk/[id].tsx:86 | Terug zonder bewaren | Button | alleen symbool | geen uitzondering |
| app/doel/bewerk/[id].tsx:192 | Wijzigingen bewaren | Button | alleen symbool | geen uitzondering |
| app/doel/coach/[id].tsx:250 | Klaar, naar mijn overzicht | Button | alleen symbool | geen uitzondering |
| app/doel/coach/[id].tsx:354 | Bewaard | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/coach/[id].tsx:571 | Ik doe het liever zelf | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/coach/[id].tsx:594 | Zelf mijlpalen toevoegen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/coach/[id].tsx:597 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| app/doel/coach/[id].tsx:640 | Alle {aantal} overnemen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/coach/[id].tsx:652 | Opnieuw proberen | Button | alleen symbool | geen uitzondering |
| app/doel/coach/[id].tsx:663 | Toch niet | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/doel/coach/[id].tsx:689 | Genereer mijlpalen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/nieuw.tsx:223 | Doel aanmaken | Button | alleen symbool | geen uitzondering |
| app/doel/nieuw.tsx:226 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/doel/plan.tsx:246 | Ik doe het liever zelf | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/plan.tsx:260 | Zelf invullen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/plan.tsx:267 | Maak mijn plan | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/plan.tsx:277 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/doel/plan.tsx:360 | Zo is het goed | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/doel/plan.tsx:363 | Ik wil iets anders | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/samen.tsx:178 | Nu even niet | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/samen.tsx:309 | Nieuwe groep maken | Button | alleen symbool | geen uitzondering |
| app/doel/samen.tsx:345 | Klaar | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/doel/samen.tsx:367 | Uitnodigingslink delen | Deelknop | tekst blijft | ergens aan beginnen met anderen |
| app/doel/samen.tsx:403 | Delen met {naam} | Button | vraag | delen is een toestemming; staat niet op de lijst van Quinten (MC 9) |
| app/doel/samen.tsx:578 | Naar de groep | Button | alleen symbool | geen uitzondering |
| app/doel/samen.tsx:592 | Stop met zoeken | Button | tekst blijft | stoppen |
| app/doel/samen.tsx:646 | Zoek opnieuw | Button | alleen symbool | geen uitzondering |
| app/doel/samen.tsx:753 | Alle groepen bekijken | Button | alleen symbool | geen uitzondering |
| app/doel/sjablonen.tsx:112 | Start het doel {titel} | play | alleen symbool | is al een symboolknop |
| app/doel/sjablonen.tsx:132 | Laat de Doelcoach een plan maken | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/sjablonen.tsx:135 | Liever zelf invullen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/weekdoelen/[id].tsx:116 | Terug naar het doel | Button | alleen symbool | geen uitzondering |
| app/doel/weekdoelen/[id].tsx:121 | Klaar, naar mijn overzicht | Button | alleen symbool | geen uitzondering |
| app/doel/weekdoelen/[id].tsx:366 | Ik doe het liever zelf | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/weekdoelen/[id].tsx:389 | Zelf een weekdoel maken | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/doel/weekdoelen/[id].tsx:392 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| app/doel/weekdoelen/[id].tsx:435 | Zet het hele plan klaar | Button | alleen symbool | geen uitzondering |
| app/doel/weekdoelen/[id].tsx:458 | Voeg toe als weekdoel | Button | alleen symbool | geen uitzondering |
| app/doel/weekdoelen/[id].tsx:473 | Opnieuw proberen | Button | alleen symbool | geen uitzondering |
| app/doel/weekdoelen/[id].tsx:483 | Klaar | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/doel/weekdoelen/[id].tsx:494 | Genereer weekstappen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/groep/[id].tsx:234 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| app/groep/[id].tsx:292 | Alle leden | account-multiple-outline | alleen symbool | is al een symboolknop |
| app/groep/[id].tsx:343 | De weekafsluiting | Button | alleen symbool | geen uitzondering |
| app/groep/[id].tsx:350 | Groepschat | chat-outline | alleen symbool | is al een symboolknop |
| app/groep/[id].tsx:378 | Groep beheren | cog-outline | alleen symbool | is al een symboolknop |
| app/groep/[id].tsx:395 | Naar mijn groepen | Button | alleen symbool | geen uitzondering |
| app/groep/[id].tsx:509 | Groep verlaten | Button | tekst blijft | uit een groep gaan / leden |
| app/groep/[id].tsx:694 | Versturen | Button | alleen symbool | geen uitzondering |
| app/groep/[id].tsx:701 | Toch niet | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/groep/[id].tsx:715 | Akkoord | Button | tekst blijft | goedkeuren of oordelen |
| app/groep/[id].tsx:722 | Liever niet | Button | tekst blijft | goedkeuren of oordelen |
| app/groep/[id].tsx:797 | Niet meer delen met deze groep | Button | tekst blijft | stoppen |
| app/groep/[id].tsx:904 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| app/groep/[id].tsx:924 | Nieuw doel | Button | alleen symbool | geen uitzondering |
| app/groep/[id].tsx:962 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| app/groep/[id].tsx:1013 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| app/groep/[id].tsx:1229 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| app/groep/[id].tsx:1238 | Teamdoelen | Button | alleen symbool | geen uitzondering |
| app/groep/beheer/[id].tsx:93 | Terug naar de groep | Button | alleen symbool | geen uitzondering |
| app/groep/chat/[id].tsx:405 | Ouder laden | Button | alleen symbool | geen uitzondering |
| app/groep/chat/[id].tsx:478 | Terug naar de groep | Button | alleen symbool | geen uitzondering |
| app/groep/chat/[id].tsx:555 | Versturen | send | alleen symbool | is al een symboolknop |
| app/groep/chat/[id].tsx:599 | Foto toevoegen | image-plus | alleen symbool | is al een symboolknop |
| app/groep/chat/[id].tsx:606 | Document toevoegen | paperclip | alleen symbool | is al een symboolknop |
| app/groep/chat/[id].tsx:642 | Foto weghalen | close | alleen symbool | is al een symboolknop |
| app/groep/deelnemen.tsx:80 | Deelnemen aan deze groep | Button | tekst blijft | ergens aan beginnen met anderen |
| app/groep/deelnemen.tsx:90 | Terug | Button | alleen symbool | geen uitzondering |
| app/groep/leden/[id].tsx:248 | Bekijk je profiel | Button | alleen symbool | geen uitzondering |
| app/groep/leden/[id].tsx:291 | Deze persoon melden | Button | tekst blijft | goedkeuren of oordelen |
| app/groep/leden/[id].tsx:294 | Deze persoon blokkeren | Button | tekst blijft | uit een groep gaan / leden |
| app/groep/leden/[id].tsx:298 | Uit de groep zetten | Button | tekst blijft | uit een groep gaan / leden |
| app/groep/nieuw.tsx:163 | Groep aanmaken | Button | alleen symbool | geen uitzondering |
| app/groep/nieuw.tsx:166 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/groep/ontdek.tsx:210 | Meer groepen | Button | alleen symbool | geen uitzondering |
| app/groep/ontdek.tsx:220 | Zelf een groep beginnen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/groep/teamdoelen/[id].tsx:44 | Teamdoel aanmaken | Button | alleen symbool | geen uitzondering |
| app/groep/teamdoelen/[id].tsx:66 | Meer teamdoelen tonen | Button | alleen symbool | geen uitzondering |
| app/groep/teamdoelen/[id].tsx:87 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| app/groep/weekafsluiting/[id].tsx:238 | Meer reacties laden | Button | alleen symbool | geen uitzondering |
| app/groep/weekafsluiting/[id].tsx:264 | Toch weg, zonder delen | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/groep/weekafsluiting/[id].tsx:269 | Terug naar de groep | Button | alleen symbool | geen uitzondering |
| app/groep/weekafsluiting/[id].tsx:434 | Ja, terugnemen | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/groep/weekafsluiting/[id].tsx:437 | Toch niet | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/groep/weekafsluiting/[id].tsx:444 | Bijwerken | Button | alleen symbool | geen uitzondering |
| app/groep/weekafsluiting/[id].tsx:447 | Terugnemen | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/groep/weekafsluiting/[id].tsx:488 | Overnemen uit mijn Dagzetten | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/groep/weekafsluiting/[id].tsx:498 | Delen met mijn groep | Button | vraag | delen is een toestemming; staat niet op de lijst van Quinten (MC 9) |
| app/groep/weekafsluiting/[id].tsx:503 | Toch niet bijwerken | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/groep/weekafsluiting/[id].tsx:640 | Weghalen | Button | tekst blijft | verwijderen |
| app/groep/weekafsluiting/[id].tsx:656 | Reactie versturen | Button | alleen symbool | geen uitzondering |
| app/meldingen.tsx:164 | Vorige | Button | alleen symbool | geen uitzondering |
| app/meldingen.tsx:166 | Meer laden | Button | alleen symbool | geen uitzondering |
| app/meldingen.tsx:312 | Ik heb actie ondernomen | Button | tekst blijft | goedkeuren of oordelen |
| app/meldingen.tsx:320 | Hier hoeft niets te gebeuren | Button | tekst blijft | goedkeuren of oordelen |
| app/mensen/[id].tsx:117 | Openen | Button | alleen symbool | geen uitzondering |
| app/mensen/zoek.tsx:97 | Meer laden | Button | alleen symbool | geen uitzondering |
| app/mensen/zoek.tsx:130 | Mensen zoeken | Button | alleen symbool | geen uitzondering |
| app/onboarding/profiel.tsx:264 | Klaar | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/onboarding/uitleg.tsx:127 | Aan de slag | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/onboarding/uitleg.tsx:137 | Terug | Button | alleen symbool | geen uitzondering |
| app/onboarding/uitleg.tsx:142 | Overslaan | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/organisatie/[id].tsx:139 | Meer laden | Button | alleen symbool | geen uitzondering |
| app/organisatie/[id].tsx:301 | (data) | MeerKnop | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| app/organisatie/[id].tsx:341 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| app/organisatie/[id].tsx:450 | Team aanmaken | Button | alleen symbool | geen uitzondering |
| app/organisatie/[id].tsx:478 | Aanmaken | Button | alleen symbool | geen uitzondering |
| app/organisatie/[id].tsx:490 | Annuleren | Button | alleen symbool | geen uitzondering |
| app/organisatie/[id].tsx:609 | Nieuwe code maken | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/organisatie/[id].tsx:613 | Code intrekken | Button | tekst blijft | stoppen |
| app/organisatie/[id].tsx:644 | Deze organisatie archiveren | Button | tekst blijft | archiveren of zichtbaarheid |
| app/organisatie/[id].tsx:686 | Organisatie verlaten | Button | tekst blijft | uit een groep gaan / leden |
| app/organisatie/deelnemen.tsx:60 | Lid worden | Button | tekst blijft | ergens aan beginnen met anderen |
| app/organisatie/nieuw.tsx:56 | Organisatie aanmaken | Button | alleen symbool | geen uitzondering |
| app/overzicht.tsx:171 | Naar je groepen | Button | alleen symbool | geen uitzondering |
| app/teamdoel/[id].tsx:173 | Neem een aandeel | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/teamdoel/[id].tsx:180 | Naar jouw aandeel | Button | vraag | geen herkenbaar symbool (MC 8) |
| app/teamdoel/nieuw.tsx:109 | Teamdoel opslaan | Button | alleen symbool | geen uitzondering |
| app/uitnodiging/[code].tsx:292 | Naar de groep | Button | alleen symbool | geen uitzondering |
| app/uitnodiging/[code].tsx:311 | Deelnemen aan deze groep | Button | tekst blijft | ergens aan beginnen met anderen |
| app/uitnodiging/[code].tsx:314 | Niet nu | Button | alleen symbool | geen uitzondering |
| app/uitnodiging/[code].tsx:328 | Inloggen of account maken | Button | tekst blijft | toestemming of account |
| app/uitnodiging/[code].tsx:342 | Toch even rondkijken | Button | tekst blijft | bevestigen (ja/nee-paar) |
| app/uitnodiging/[code].tsx:381 | Naar de groep | Button | alleen symbool | geen uitzondering |
| src/schermen/belofte/BelofteBevestigen.tsx:61 | Ja, ik beloof dit voor deze week | Button | tekst blijft | straf of belofte |
| src/schermen/belofte/BelofteBevestigen.tsx:64 | Terug | Button | tekst blijft | straf of belofte |
| src/schermen/belofte/BelofteFormulier.tsx:56 | Verder | Button | tekst blijft | straf of belofte |
| src/schermen/belofte/BelofteIngang.tsx:54 | Een weekbelofte doen | Button | tekst blijft | straf of belofte |
| src/schermen/belofte/Belofteverwijzing.tsx:55 | Naar de weekbelofte | Button | tekst blijft | straf of belofte |
| src/schermen/belofte/Belofteverwijzing.tsx:58 | Niet nu | Button | tekst blijft | straf of belofte |
| src/schermen/belofte/BestaandeBelofte.tsx:111 | Intrekken | Button | tekst blijft | straf of belofte |
| src/schermen/belofte/BestaandeBelofte.tsx:124 | Bekijk de uitslag | Button | tekst blijft | straf of belofte |
| src/schermen/belofte/BestaandeBelofte.tsx:135 | Ja, trek mijn belofte in | Button | tekst blijft | straf of belofte |
| src/schermen/belofte/BestaandeBelofte.tsx:138 | Nee, laat haar staan | Button | tekst blijft | straf of belofte |
| src/schermen/doel/AiToestemming.tsx:37 | Ja, maak mijn plan met AI | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/schermen/doel/AiToestemming.tsx:40 | Nee, ik vul het zelf in | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/schermen/groep/DempGroep.tsx:64 | Demping opheffen | Button | vraag | geen herkenbaar symbool (MC 8) |
| src/schermen/groep/KlassementUitnodiging.tsx:74 | Zet het klassement aan | Button | tekst blijft | archiveren of zichtbaarheid |
| src/schermen/groep/KlassementUitnodiging.tsx:84 | Niet meer tonen | Button | alleen symbool | geen uitzondering |
| src/schermen/groep/OntdekKaart.tsx:66 | Haal hem uit de zoeklijst | Button | tekst blijft | archiveren of zichtbaarheid |
| src/schermen/groepbeheer/BeheerFormulier.tsx:170 | Opslaan | Button | alleen symbool | geen uitzondering |
| src/schermen/groepbeheer/LinkKaart.tsx:27 | Deel de uitnodiging | Deelknop | tekst blijft | ergens aan beginnen met anderen |
| src/schermen/groepbeheer/LinkKaart.tsx:66 | Nieuwe link maken | Button | vraag | geen herkenbaar symbool (MC 8) |
| src/schermen/groepbeheer/LinkKaart.tsx:69 | Link weer openzetten | Button | tekst blijft | stoppen |
| src/schermen/groepbeheer/StatusKaart.tsx:49 | Deze groep archiveren | Button | tekst blijft | archiveren of zichtbaarheid |
| src/schermen/groepbeheer/StatusKaart.tsx:93 | Deze groep terughalen | Button | alleen symbool | geen uitzondering |
| src/schermen/groepbeheer/VerzoekenKaart.tsx:69 | Opnieuw proberen | Button | alleen symbool | geen uitzondering |
| src/schermen/groepbeheer/VerzoekenKaart.tsx:98 | Aannemen | Button | tekst blijft | ergens aan beginnen met anderen |
| src/schermen/groepbeheer/VerzoekenKaart.tsx:101 | Afwijzen | Button | tekst blijft | goedkeuren of oordelen |
| src/schermen/groepbeheer/ZichtbaarheidKaart.tsx:66 | Deze groep weer beschermen | Button | tekst blijft | archiveren of zichtbaarheid |
| src/schermen/instellingen/AccountPaneel.tsx:108 | Naam bewaren | Button | alleen symbool | geen uitzondering |
| src/schermen/instellingen/AccountPaneel.tsx:207 | Definitief verwijderen | Button | tekst blijft | verwijderen |
| src/schermen/instellingen/AccountPaneel.tsx:215 | Toch niet | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/schermen/instellingen/AccountPaneel.tsx:260 | Ik wil mijn account verwijderen | Button | tekst blijft | verwijderen |
| src/schermen/instellingen/InstallerenPaneel.tsx:36 | App installeren | Button | vraag | geen herkenbaar symbool (MC 8) |
| src/schermen/instellingen/MeldingenPaneel.tsx:126 | Herinnering bewaren | Button | alleen symbool | geen uitzondering |
| src/schermen/instellingen/MeldingenPaneel.tsx:709 | Meldingen aanzetten | Button | alleen symbool | geen uitzondering |
| src/schermen/instellingen/MeldingenPaneel.tsx:714 | Meldingen uitzetten | Button | tekst blijft | uit een groep gaan / leden |
| src/schermen/instellingen/PrivacyPaneel.tsx:180 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| src/schermen/instellingen/PrivacyPaneel.tsx:196 | Blokkade opheffen | Button | tekst blijft | uit een groep gaan / leden |
| src/schermen/klassementen/AlleKlassementenKnop.tsx:16 | Alle klassementen | Button | alleen symbool | geen uitzondering |
| src/schermen/klassementen/KlassementKaart.tsx:43 | Alle {n} leden | Button | alleen symbool | geen uitzondering |
| src/schermen/klassementen/Klassementenscherm.tsx:53 | Meer groepen laden | Button | alleen symbool | geen uitzondering |
| src/schermen/prestaties/DeelMetGroep.tsx:28 | Deel met een groep | Button | vraag | delen is een toestemming; staat niet op de lijst van Quinten (MC 9) |
| src/schermen/prestaties/DeelMetGroep.tsx:99 | Deel met {groep} | Button | vraag | delen is een toestemming; staat niet op de lijst van Quinten (MC 9) |
| src/schermen/prestaties/DeelMetGroep.tsx:114 | Sluiten | close | alleen symbool | is al een symboolknop |
| src/schermen/prestaties/Prestatiescherm.tsx:62 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| src/schermen/proefplan/Proefplanscherm.tsx:68 | Maak dit plan in de app | Button | tekst blijft | toestemming of account |
| src/schermen/straf/StrafIntrekken.tsx:56 | Intrekken | Button | tekst blijft | straf of belofte |
| src/schermen/straf/StrafIntrekken.tsx:71 | Ja, trek mijn straf in | Button | tekst blijft | straf of belofte |
| src/schermen/straf/StrafIntrekken.tsx:74 | Nee, laat haar staan | Button | tekst blijft | straf of belofte |
| src/schermen/straf/StrafIntrekken.tsx:89 | Bekijk de uitslag | Button | tekst blijft | straf of belofte |
| src/schermen/teamdoel/AfrondKaart.tsx:129 | Afronding aanvragen | Button | alleen symbool | geen uitzondering |
| src/schermen/teamdoel/AfrondKaart.tsx:164 | Afronding goedkeuren | Button | tekst blijft | goedkeuren of oordelen |
| src/schermen/teamdoel/AfrondKaart.tsx:206 | Aanvraag intrekken | Button | tekst blijft | stoppen |
| src/schermen/vandaag/Beginschermbanner.tsx:45 | Uitleg sluiten | close | alleen symbool | is al een symboolknop |
| src/schermen/vandaag/Dagzet.tsx:56 | Vastleggen | Button | alleen symbool | geen uitzondering |
| src/schermen/vandaag/NachtuilKaart.tsx:61 | Klaar | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/schermen/vandaag/NachtuilKaart.tsx:79 | Ja, gisteren afvinken | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/schermen/vandaag/Vragenlijstkaart.tsx:35 | Vragen beantwoorden | Button | vraag | geen herkenbaar symbool (MC 8) |
| src/schermen/vandaag/Vragenlijstkaart.tsx:38 | Niet nu | Button | alleen symbool | geen uitzondering |
| src/schermen/vandaag/WeekdoelKaart.tsx:534 | Antwoorden en opnieuw indienen | Button | vraag | geen herkenbaar symbool (MC 8) |
| src/schermen/vandaag/WeekdoelKaart.tsx:573 | Foto als bewijs | camera-outline | alleen symbool | is al een symboolknop |
| src/schermen/vandaag/WeekdoelKaart.tsx:580 | Foto weghalen | close | alleen symbool | is al een symboolknop |
| src/schermen/vandaag/WeekdoelKaart.tsx:616 | Opnieuw indienen | Button | alleen symbool | geen uitzondering |
| src/schermen/vandaag/WeekdoelKaart.tsx:619 | Annuleren | Button | alleen symbool | geen uitzondering |
| src/schermen/vandaag/WeekdoelKaart.tsx:646 | Opnieuw indienen | Button | alleen symbool | geen uitzondering |
| src/schermen/vandaag/WeekdoelKaart.tsx:652 | Deze week afsluiten | Button | tekst blijft | stoppen |
| src/schermen/vandaag/WeekdoelKaart.tsx:658 | Weggooien | Button | tekst blijft | verwijderen |
| src/schermen/vandaag/blokken.tsx:264 | Meenemen naar deze week | Button | vraag | geen herkenbaar symbool (MC 8) |
| src/schermen/vandaag/delen.tsx:106 | Weekdoel toevoegen | plus | alleen symbool | is al een symboolknop |
| src/schermen/vandaag/delen.tsx:115 | Bekijk je overzicht | Button | alleen symbool | geen uitzondering |
| src/schermen/vragenlijst/HeldUitslag.tsx:136 | ? | Button | alleen symbool | geen uitzondering |
| src/schermen/vragenlijst/Samenvatting.tsx:37 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| src/schermen/vragenlijst/Stapnavigatie.tsx:27 | Bewaren en verder | Button | alleen symbool | geen uitzondering |
| src/schermen/vragenlijst/Stapnavigatie.tsx:31 | Volgende | Button | alleen symbool | geen uitzondering |
| src/schermen/vragenlijst/Stapnavigatie.tsx:37 | Terug | Button | alleen symbool | geen uitzondering |
| src/schermen/vragenlijst/Stapnavigatie.tsx:45 | Naar het overzicht | Button | alleen symbool | geen uitzondering |
| src/schermen/vragenlijst/VragenlijstIngang.tsx:34 | Antwoorden aanpassen | Button | vraag | geen herkenbaar symbool (MC 8) |
| src/schermen/vragenlijst/vragen/Focus.tsx:27 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| src/schermen/vragenlijst/vragen/Gevoel.tsx:47 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| src/schermen/vragenlijst/vragen/Held.tsx:42 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| src/schermen/vragenlijst/vragen/Valkuil.tsx:33 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| src/shared/ui/AdempauzeBericht.tsx:67 | Bericht opnieuw versturen | Button | alleen symbool | geen uitzondering |
| src/shared/ui/AdempauzeBericht.tsx:70 | Laat maar | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/shared/ui/AdempauzeRoute.tsx:37 | Adempauze achteraf instellen | Button | alleen symbool | geen uitzondering |
| src/shared/ui/AsyncView.tsx:64 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| src/shared/ui/AvatarKeuze.tsx:57 | Andere foto kiezen | camera-outline | alleen symbool | is al een symboolknop |
| src/shared/ui/AvatarKeuze.tsx:64 | Foto weghalen | trash-can-outline | tekst blijft | verwijderen |
| src/shared/ui/Bevestiging.tsx:48 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| src/shared/ui/Bevestiging.tsx:51 | Annuleren | Button | alleen symbool | geen uitzondering |
| src/shared/ui/ChatRegel.tsx:167 | Bericht weghalen: {tekst} | trash-can-outline | tekst blijft | verwijderen |
| src/shared/ui/ChatRegel.tsx:175 | Dit bericht melden | flag-outline | alleen symbool | is al een symboolknop |
| src/shared/ui/DatumKeuze.tsx:162 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| src/shared/ui/DatumKeuze.tsx:245 | Vorige maand | chevron-left | alleen symbool | is al een symboolknop |
| src/shared/ui/DatumKeuze.tsx:251 | Volgende maand | chevron-right | alleen symbool | is al een symboolknop |
| src/shared/ui/DatumKeuze.tsx:315 | Geen datum | close-circle-outline | alleen symbool | is al een symboolknop |
| src/shared/ui/Deelknop.tsx:64 | (data) | share-variant-outline | alleen symbool | is al een symboolknop |
| src/shared/ui/EmptyState.tsx:45 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| src/shared/ui/Groepskaart.tsx:67 | Opnieuw proberen | refresh | alleen symbool | is al een symboolknop |
| src/shared/ui/Groepskaart.tsx:82 | Nodig iemand uit | Deelknop | alleen symbool | geen uitzondering |
| src/shared/ui/Meldpaneel.tsx:85 | Melding versturen | Button | alleen symbool | geen uitzondering |
| src/shared/ui/Meldpaneel.tsx:94 | Laat maar | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/shared/ui/Microfoon.tsx:51 | Begrepen, inspreken | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/shared/ui/Microfoon.tsx:54 | Toch typen | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/shared/ui/OntdekGroepKaart.tsx:101 | Vraag lidmaatschap aan | Button | vraag | geen herkenbaar symbool (MC 8) |
| src/shared/ui/OntdekGroepKaart.tsx:140 | Versturen | Button | alleen symbool | geen uitzondering |
| src/shared/ui/OntdekGroepKaart.tsx:143 | Laat maar | Button | tekst blijft | bevestigen (ja/nee-paar) |
| src/shared/ui/Paginakop.tsx:85 | Meldingen, {aantal} wachten | bell-outline | alleen symbool | is al een symboolknop |
| src/shared/ui/Screen.tsx:95 | Terug | arrow-left | alleen symbool | is al een symboolknop |
| src/shared/ui/Sectie.tsx:61 | (data) | Button | tekst blijft | de knoptekst is data of een samengestelde tekst: nakijken |
| src/shared/ui/TabFout.tsx:46 | Dit scherm opnieuw laden | refresh | alleen symbool | is al een symboolknop |
| src/shared/ui/TeBeoordelenKaart.tsx:41 | Beoordelen | Button | alleen symbool | geen uitzondering |
| src/shared/ui/Verbindingsbalk.tsx:67 | Vernieuwen | Button | alleen symbool | geen uitzondering |
| src/shared/ui/WeekpasAchteraf.tsx:69 | Adempauze achteraf instellen | Button | alleen symbool | geen uitzondering |
| src/shared/ui/WeekpasAchteraf.tsx:170 | Adempauze achteraf instellen | Button | alleen symbool | geen uitzondering |
| src/shared/ui/WeekpasAchteraf.tsx:173 | Weekpas inzetten | Button | vraag | geen herkenbaar symbool (MC 8) |
| src/shared/ui/Weekplanblok.tsx:192 | Start deze nu | play | alleen symbool | is al een symboolknop |
| src/shared/ui/Weekplanblok.tsx:201 | Zet "{titel}" eerder in het plan | arrow-up | alleen symbool | is al een symboolknop |
| src/shared/ui/Weekplanblok.tsx:210 | Zet "{titel}" later in het plan | arrow-down | alleen symbool | is al een symboolknop |
| src/shared/ui/Weekplanblok.tsx:218 | Stel "{titel}" bij | pencil-outline | alleen symbool | is al een symboolknop |
| src/shared/ui/Weekplanblok.tsx:225 | Haal "{titel}" uit het plan | close | alleen symbool | is al een symboolknop |
| src/shared/ui/Field.tsx:88 | (oog aan of uit) | eye-outline | alleen symbool | is al een symboolknop |
| src/shared/ui/Microfoon.tsx:119 | (microfoon) | microphone | alleen symbool | is al een symboolknop |
