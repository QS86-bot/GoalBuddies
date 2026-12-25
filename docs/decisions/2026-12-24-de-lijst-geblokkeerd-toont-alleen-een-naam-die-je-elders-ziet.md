# De lijst Geblokkeerd toont alleen een naam die je elders ook ziet

**Datum:** 24-12-2026 · **Issue:** QS8-1079 · **Migratie:** 0448 (voorlopig nummer) · **Besluit:** Quinten, via Orchestrator B, optie (a)

## Waarom

De security-review van QS8-1075 vond een orakel van id naar naam dat al bestond sinds 0145. Wie andermans
account-id had, bijvoorbeeld een oud-groepsgenoot uit de chat, kon in drie stappen achter iemands naam komen:

1. die persoon blokkeren;
2. `mijn_blokkades()` lezen;
3. weer deblokkeren.

Zo zag hij de huidige naam, en of het account nog bestond. Dat werkte ook als de ander onvindbaar was geworden
of de groep had verlaten. 📏 `pg_get_functiondef()` liet zien dat de functie `profiles` aanvoegde zonder
enige zichtbaarheidstoets.

## Besluit

Een naam staat er alleen als je die persoon ook elders zou zien: hij is vindbaar of deelt een groep met je.
Anders staat er "Iemand die je blokkeerde", met de datum eronder.

## Hoe

- `mijn_blokkades()` houdt dezelfde handtekening en geeft `display_name = null` als de naam niet zichtbaar is.
  De rij verdwijnt nooit, want zonder rij kun je een blokkade niet opheffen (QS8-232).
- **"Vindbaar" is `profiles.vindbaar` en niet `vindbaar_voor_mij()`.** Die tweede laat blokkades in beide
  richtingen weg, en dan zou er nooit een naam in deze lijst staan.
- **Maar een blokkade in de andere richting telt wél** (security-review van dit issue, Hoog). Met alleen de
  kolom las je af dát iemand jou blokkeerde: niet te vinden via zoeken, en toch een naam in je lijst. Wie jou
  blokkeerde, vind je niet via zoeken, dus volgens het besluit ook hier geen naam. "Heeft mij geblokkeerd" geeft
  nu dezelfde `null` als "onvindbaar".
- **"Een groep delen" is `shares_group_with_user()`**, dezelfde toets als `profiles_select` en
  `profiel_van_lid()`. Een inactief lidmaatschap telt dus niet.
- De client heeft geen terugvaltekst meer in `fetchBlokkades()`: `naam` is `string | null`. Het scherm toont
  bij `null` de vaste tekst, en de datum in de tijdzone van de gebruiker (`toonKlokDatum`).
- `src/lib/database.types.correcties.ts` kreeg een klasse-3-rij voor `mijn_blokkades.display_name`, onder
  de toets in `tests/beloftes/typecorrecties.test.ts`.

## Wat dit níet dicht

Dat het account bestaat. `blokkeer()` laat voor een onbestaand id geen rij achter, dus wie blokkeert en een
rij ziet verschijnen, weet nog steeds dat het id een account is. Het besluit gaat over de naam. Een rij tonen
die niet bestaat, is een eigen keuze.

## Getest

- `tests/rls/geblokkeerd-zonder-naam-qs8-1079.test.ts`, met echte JWT's voor blokkeren, lezen en opheffen.
  Vijf takken:
  - onvindbaar en geen groep;
  - vindbaar;
  - groepsgenoot;
  - vertrokken uit de gedeelde groep;
  - naamswijziging na het blokkeren;
  - vindbaar maar hij blokkeerde jou (uit de review);
  - actief in een groep zonder jou (uit de review: zonder deze tak bleef "actief in een willekeurige groep"
    groen).

  Geijkt met vijf mutaties in de functie. Elke mutatie maakte precies zijn eigen takken rood.
- `tests/render/geblokkeerd-zonder-naam-qs8-1079.test.ts` toetst dat een rij zonder naam de datum in jouw
  tijdzone toont en op te heffen is. Geijkt met twee mutaties.

## Wat de review verder vond (bestond al, staat in `docs/ENGINEER-REVIEW.md`)

- `groepsuitdaging()` toont in `schrijver` de huidige naam van wie de groep al verliet (Middel).
- Een rij in de lijst verraadt nog dat een account-id bestaat (Laag).
- Een beheerder ziet bij een open verzoek of melding de huidige naam (Laag).

## Aanname

- De datum is de dag van het blokkeren in jouw tijdzone. Een tijdstip zou een precisie suggereren die de
  vraag niet heeft.
