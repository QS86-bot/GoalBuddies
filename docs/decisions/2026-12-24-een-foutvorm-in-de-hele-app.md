# Eén foutvorm in de hele app, in één PR (QS8-1072, K28 vervolg)

**Datum:** 24-12-2026 · **Issue:** QS8-1072 · **Voorganger:** QS8-1068 (K28 op Vandaag)

## Wat er besloten is

1. **Elke mislukte lading tekent de gedeelde vorm.** Een blok tekent `Blokfout`. Binnen een `Foutbundel` meldt het
   zich bovenaan en tekent het zelf niets. Een paneel dat pas na een tik opengaat (Week delen) en `TabFout` tekenen
   een kale `Foutmelding`: daar is geen scherm om bovenaan in te melden.
2. **Het groepsscherm krijgt een bundel**, net als Vandaag (`src/schermen/groep/GroepLijst.tsx`). De bundel staat
   binnen de `AsyncView` van de groep: mislukt de groep zelf, dan is "een deel" onwaar.
3. **Wat buiten de regel valt, staat met reden in het register** van `tests/beloftes/een-foutvorm-qs8-1072.test.ts`:
   een fout ná een handeling (die hoort bij de knop), "meer laden" (de knop ís het opnieuw proberen), de coaches, en
   de Dagzet-zin die zegt wat er nu waar is. Het register is tweezijdig: een rij voor iets dat niet meer bestaat is
   ook rood.
4. **Teksten zeggen wat waar is, niet wat je moet doen.** "Je taken staan gewoon in je to-do" in plaats van "probeer
   het zo nog eens". De tien losse opnieuw-sleutels zijn weg, want de knop heet overal `laden.opnieuw`.

## Eén PR en niet drie, met meer dan vijftien bestanden

Het plan stelde drie PR's voor (vorm en Vandaag, groepsscherm, de rest). Het issue zegt dat het klaar is als **elk**
scherm de gedeelde vorm gebruikt én een test faalt zodra er een eigen vorm bijkomt. Die grendel kan pas streng
zijn als alles om is: in drie PR's draagt hij twee keer een rij "volgt nog", en zo'n rij is precies de uitzondering
die blijft staan. Drie PR's vroegen bovendien twee nieuwe issues in de planning van orchestrator B.

De prijs is een PR die meer dan vijftien bestanden raakt. Dat is hier verdedigbaar: elke wijziging is dezelfde
mechanische omzetting, en de grendel zegt per bestand of hij gelukt is.

## Wat het niet is

- Geen nieuwe autorisatie of nieuw groepsoppervlak: er gaat geen gegeven naar iemand die het eerst niet zag. De
  bundelzin noemt nooit welk blok mislukte.
- Geen wijziging aan fouten na een handeling (~110 plekken). Die staan naast hun knop, en dat is goed.

## Eerlijke grens van de grendel

Hij herkent vier vormen: een refresh-pictogram, een eigen opnieuw-sleutel, de laadkop of laadzin buiten de gedeelde
vorm, en een lijst bekende laadfoutsleutels. Een laadfout met een ongebruikelijke sleutel en zonder knop ontsnapt
eraan. Dat staat ook in de kop van de test.

## Vervolg

- `app/groep/ontdek.tsx` zet bij "meer laden" een rauwe foutmelding op het scherm.
- `Groepskaart`: bij een tellerfout zegt het schermlezerlabel nog dat er "nog niets" is (bestond al).
- `app/onboarding/profiel.tsx` deelt `onboarding.profiel_leeg_tekst`; "je doelen en je groepen staan er nog" leest
  vreemd voor een nieuw account.

Alle drie opgelost in QS8-1078 (30-12-2026):

- **Ontdek** toont bij een mislukte volgende pagina altijd `ontdek.laden_mislukt`; de fout gaat naar Sentry
  (`groups.discover_more`). Een mislukte RPC komt daar twee keer aan (ook uit `fetchOntdekteGroepen()`); dat is
  gekozen boven een vergelijking op de catalogustekst. 📏 **Bijvangst:** de knop "Meer groepen" verscheen bij het
  standaardfilter nooit, omdat de beginstand van `vervolg` de sleutel van dat filter droeg met `meer: false`. Wie meer
  dan twintig vindbare groepen had, zag er twintig. Hersteld, want punt 1 was anders niet te bereiken.
- **Groepskaart**: `groepskaartTeksten()` kent `tellerMislukt`; het label wordt dan
  `groepskaart.a11y_teller_weg` ("de teller kon niet geladen worden") en nooit "nog niets".
- **Onboarding**: geen profiel is daar altijd een laadfout, want het profiel ontstaat met het account
  (`handle_new_user()`, migratie 0002). `MetOnboardingProfiel` toont dan de gedeelde foutvorm met een eigen zin
  (`onboarding.profiel_fout_tekst`) en "Opnieuw proberen". Een profiel dat er al is, houdt het formulier staan bij een
  mislukte herlaadronde; de `AsyncView` haalde het dan weg.

Getoetst in `tests/render/k28-nazorg-qs8-1078.test.ts`; afdrukken in `docs/afdrukken/qs8-1078/`.
