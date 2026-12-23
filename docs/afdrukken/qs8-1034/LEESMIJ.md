# Afdrukken van de kaartkop zonder rondje (QS8-1034)

Gemaakt op 23-12-2026 in Chromium, schaal 2, 390 breed, in uiterlijk B en C-baai, donker en licht.

## `<scherm>-voor-na-*-390.png`: het besluit, optie (a)

De echte webexport met een nagebootste Supabase erachter (`tests/browser/nep-app.ts`), in Chromium, schaal 2. Links
`main` @ `d5557dac`, rechts deze tak. Drie schermen: Privacy en groepen (Vindbaar, Buddy-bijdrage, Geblokkeerd),
Nieuw doel (Meer details) en Groep beheren. Op Groep beheren is de nagebootste gebruiker geen beheerder, dus daar
staat de kaart "Alleen een beheerder kan deze groep instellen", ook een `Sectie` zonder rondje. De kaarten voor
beheerders (Uitnodigingslink, Zichtbaarheid en Archief) staan in het harnas van `mc/`. Het besluit is van Quinten,
23-12-2026: optie (a). Na staan de kop en de hulptekst op de x van de tekst eronder. De x zelf wordt gemeten in
`tests/browser/kaartkop.test.ts`.

De afdrukscripts zijn niet gecommit.

## `mc/overzicht-*-390.png`: de MC voor Quinten

Een harnas (`tests/browser/harnas/kaartkop.tsx`) met de echte `Card` en `Sectie` en de echte teksten van vier
getroffen kaarten: Vindbaar en Buddy-bijdrage (Privacy), Uitnodigingslink (Groep beheren) en Meer details (Nieuw doel).
Zonder scherm en zonder database. De pictogrammen zijn in het harnas leeg (een rondje zonder symbool, een lege i).

- **Voor**: `main` @ `f41a70b7`. De kop en de hulptekst springen 19 in (met een muis; 36 op een aanraakscherm), de
  tekst eronder niet.
- **(a)**: een `Sectie` zonder rondje springt niet in. Kop, hulptekst en tekst staan op één x.
- **(b)**: elke kop krijgt een rondje uit de bestaande set (hier `zoZietJeGroepJe`, `gedaan`, `doelDelen`, `weekplan`).

## Inventaris op `main` @ `f41a70b7`

De lege inspringing zit alleen in `Sectie` (`src/shared/ui/Sectie.tsx`): een kop direct in een `Card` springt niet in.
Er zijn 120 `<Sectie>`-plekken, waarvan 64 met een rondje en 56 zonder:

```
app/uitnodiging/[code].tsx:257 uitnodiging.wat_je_doet
app/uitnodiging/[code].tsx:381 uitnodiging.al_lid_titel
app/organisatie/[id].tsx:217 organisatie.leden_kop
app/organisatie/[id].tsx:389 organisatie.teams_kop
app/organisatie/[id].tsx:532 organisatie.code_kop
app/organisatie/[id].tsx:646 organisatie.archief_kop
app/doel/[id].tsx:2580 weekplan.bewerken_kop
app/doel/coach/[id].tsx:688 coach.laten_voorstellen
app/doel/samen.tsx:495 buddyzoek.titel
app/doel/bewerk/[id].tsx:165 doelbewerken.streefdatum_kop
app/doel/nieuw.tsx:198 nieuwdoel.meer_details
app/doel/plan.tsx:324 plan.stappen
app/doel/plan.tsx:349 plan.deze_week
app/doel/weekdoelen/[id].tsx:380 weekcoach.lukte_niet
app/doel/weekdoelen/[id].tsx:411 ?
app/groep/beheer/[id].tsx:85 beheer.geen_beheerder_titel
app/overzicht.tsx:105 overzicht.weken_kop
app/overzicht.tsx:119 overzicht.kalender_kop
app/overzicht.tsx:149 overzicht.gebieden_kop
app/aanmelden.tsx:179 aanmelden.werk_kop
app/(tabs)/groep.tsx:88 ?
app/teamdoel/[id].tsx:137 teamdoel.balk_kop
app/teamdoel/[id].tsx:169 teamdoel.aandeel_kop
src/shared/ui/Microfoon.tsx:48 spraak.uitleg_titel
src/shared/ui/AvatarKeuze.tsx:51 avatar.kop
src/schermen/vragenlijst/Samenvatting.tsx:79 vragenlijst.samenvatting.kop
src/schermen/vandaag/NachtuilKaart.tsx:56 ?
src/schermen/vandaag/Beginschermbanner.tsx:44 installeren.ios_titel
src/schermen/vandaag/delen.tsx:28 vandaag.coulance_titel
src/schermen/vandaag/delen.tsx:38 weekplan.ingeschoven_kop
src/schermen/doel/AiToestemming.tsx:28 plan.toestemming_kop
src/schermen/groepbeheer/VerzoekenKaart.tsx:91 ontdek.verzoeken_titel
src/schermen/groepbeheer/LinkKaart.tsx:83 beheer.link_titel
src/schermen/groepbeheer/ZichtbaarheidKaart.tsx:55 beheer.zichtbaarheid_titel
src/schermen/groepbeheer/StatusKaart.tsx:39 beheer.archief_titel
src/schermen/statistiek/Statistiekscherm.tsx:59 statistiek.weken_kop
src/schermen/statistiek/Statistiekscherm.tsx:65 statistiek.tijdstip_kop
src/schermen/groep/KlassementSchakelaar.tsx:69 klassement.beheer_titel
src/schermen/groep/OntdekKaart.tsx:46 ontdek.beheer_titel
src/schermen/proefplan/Proefplanscherm.tsx:113 proefplan.plan_kop
src/schermen/teamdoel/AfrondKaart.tsx:83 teamdoel.afgerond_kop
src/schermen/teamdoel/AfrondKaart.tsx:92 teamdoel.afronden_kop
src/schermen/teamdoel/AfrondKaart.tsx:126 teamdoel.afronden_kop
src/schermen/teamdoel/AfrondKaart.tsx:142 teamdoel.afronden_kop
src/schermen/teamdoel/AfrondKaart.tsx:185 teamdoel.afronden_kop
src/schermen/instellingen/PrivacyPaneel.tsx:58 vindbaar.titel
src/schermen/instellingen/PrivacyPaneel.tsx:116 profiel.bijdrage_titel
src/schermen/instellingen/PrivacyPaneel.tsx:178 melden.geblokkeerd_titel
src/schermen/instellingen/PrivacyPaneel.tsx:188 melden.geblokkeerd_titel
src/schermen/instellingen/VoorkeurenPaneel.tsx:220 profiel.viering_titel
src/schermen/instellingen/AccountPaneel.tsx:93 profiel.naam_titel
src/schermen/instellingen/AccountPaneel.tsx:261 profiel.verwijder_titel
src/schermen/instellingen/MeldingenPaneel.tsx:378 meldingsoort.titel
src/schermen/instellingen/MeldingenPaneel.tsx:660 stilteuren.titel
src/schermen/instellingen/MeldingenPaneel.tsx:707 profiel.meldingen
src/schermen/instellingen/InstallerenPaneel.tsx:34 installeren.titel
```
