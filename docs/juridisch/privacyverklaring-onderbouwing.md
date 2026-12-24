# Privacyverklaring: waar elke bewering vandaan komt

**Datum:** 22-12-2026 · **Issue:** QS8-973. Hoort bij `docs/juridisch/privacyverklaring-concept-nl.md` en de Engelse
vertaling. De sectienummers zijn dezelfde.

**Hoe gemeten.** *Productie* betekent: op 22-12-2026 alleen lezend opgevraagd in de productiedatabase, de uitgerolde Edge
Functions of de live website. *Code* betekent: gelezen op `main`, niet nagespeeld. *Besluit* verwijst naar Quinten op
Linear of naar een beslisdocument.

## Besluiten van Quinten op QS8-973 (22-12-2026)

| Vraag | Besluit |
|---|---|
| Weekafsluitingen na verwijderen | Worden gewist, met de reacties eronder (ook die van anderen) en je reacties bij anderen: QS8-987, migratie 0408. Uitgerold op 23-12-2026; productie gemeten (alleen lezen): vier foreign keys op `on delete cascade`, de trigger `profielen_weekreacties_vooraf` aanwezig, 0 naamloze rijen. Tekst in artikel 8 en in artikel 10 van de voorwaarden overgenomen op besluit van Quinten (23-12-2026) |
| Tellers met een oud accountnummer | Worden gewist: gebouwd in QS8-988 (migratie 0407, nummer voorlopig). De tekst klopt vanaf de uitrol daarvan |
| Grondslagen | Per doel, gemarkeerd als "VOORSTEL, jurist beslist" |
| Inzage en kopie | Per e-mail, met de hand, binnen een maand |
| Onder 16 | Geen belofte; alleen "16 of ouder, de app controleert dit niet" |
| Termijnen bij verwerkers | Geen getallen, `[TE CONTROLEREN]` |
| Wijzigingen | Zelfde zin als artikel 13 van de voorwaarden |

## Sectie 2: welke gegevens

| Bewering | Bron |
|---|---|
| Naam uit het e-mailadres als er geen naam is | Code: `handle_new_user` in migratie 0291 |
| Vragenlijst, gevoel, instellingen | Productie: kolommen van `profiles`; migratie 0311 |
| Antwoorden aan de Doelcoach | Productie: `goal_interviews` |
| Weekafsluiting: wat je deed, wat tegenzat, wat je gaat doen | Productie: `week_reviews` (`did_text`, `blocked_text`, `next_text`) |
| Melding met toelichting en kopie van het bericht | Productie: `reports` (`toelichting`, `bericht_kopie`); migratie 0145 |
| Verborgen gegevens uit foto's, niet uit documenten | `docs/decisions/2026-09-09-metadata-knippen-en-niet-her-encoderen.md` |
| Geen advertenties, geen klikmeting | Code: geen zulk pakket in `package.json` gevonden. Dit is een zoekactie, geen bewijs van afwezigheid bij de hosting |
| IP-adres bij de hosting | Eigenschap van internetverkeer; logs niet gemeten |

## Sectie 3: gezondheid

| Bewering | Bron |
|---|---|
| Geen antwoord per doel, geen aparte afscherming | Productie en code: er is geen kolom of tabel voor; QS8-955 (PR #966) is open |
| De vraag vóór een plan: gebouwd, niet live | Code: `src/shared/aitoestemming/index.ts`, `docs/decisions/2026-12-22-eerst-de-vraag-dan-de-ai.md`. Productie: de uitgerolde functie `doelcoach` en de live webbundel bevatten de vraag niet |
| Het antwoord gaat niet naar de AI, wel in de aanvraag | Code: `planVoorDeAi` haalt het eruit; `ai_jobs.input` bewaart het |
| Mijlpalen en weekstappen, "liever niet" is nee | Besluit bij QS8-974 en QS8-965; niet gebouwd |
| Antwoord per doel, alleen voor de eigenaar | QS8-955 (PR #966); niet gemerged |
| Bevestiging per groep, vervalt bij ontkoppelen, teamgroep dicht | Besluit bij QS8-977; niet gebouwd |

## Sectie 4: grondslagen

Geen bron: het is een voorstel. Wat wel uit de code komt: push per apparaat (`push_tokens`), vindbaar staat standaard uit
(migratie 0272), de vragen bij de start zijn over te slaan, en de melding vóór inspreken (`spraak.uitleg_body`).

## Sectie 5: wie ziet wat

| Bewering | Bron |
|---|---|
| Groepsleden zien naam, foto en van een gekoppeld doel ook de omschrijving | Productie: kolomrechten van `profiles` (alleen id, naam, foto) en `goals`; policies `profiles_select` en `goals_select` |
| Beoordelaar ziet notitie en bewijsfoto | Code: `app/beoordelen.tsx`; rij 33 in `docs/decisions/002-domeinregel7-oppervlakken.md` |
| Notitie en foto zijn nu rechtstreeks leesbaar voor groepsgenoten | Productie: `completions_select` laat `shares_group_with_goal()` toe en `authenticated` mag `note` en `attachment_url` lezen. Reparatie: PR #958, open |
| Straf bij verschuldigd, beloning bij verdiend | Productie: `commitment_zichtbaar_voor_groep()` geeft `unlocked, due, resolved`, `commitment_zichtbaar_voor_persoon()` geeft `due, resolved` |
| Uitnodiging toont voornamen zonder account | Migratie 0341 (`invite_preview()`), rij 7 in 002 |
| Vindbaar op naam, alleen naam en foto | Migratie 0272, rij 38 in 002 |
| Melding: beheerder leest, soms het platform, zonder melder | Migraties 0296, 0297 en 0300; productie: `reports_select` laat alleen de melder zelf toe |
| Vragenlijst, coachantwoorden en punten blijven van jou | Productie: `profiles` geeft die kolommen niet; `goal_interviews` en `points_ledger` alleen voor de eigenaar (0003). Een groep met klassement ziet de punten uit die groep (0333), en dat staat in de voorwaarden |

Vraagt iemand een groep om uitstel, dan weet die groep dat er een straf op het doel staat, niet welke (migratie 0218).
Dat is niet in de tekst opgenomen; de app zegt het vóór het versturen.

## Sectie 6: andere partijen

| Bewering | Bron |
|---|---|
| Supabase in `eu-west-3` | Productie: projectgegevens |
| Hostinger met eigen netwerk | Productie: antwoordkoppen van de live website |
| Sentry met een Duits adres | Code: `src/lib/env.ts`; productie: zelfde adres in de live bundel |
| Wat Sentry krijgt | Code: `src/lib/observability/scrub.ts`; `docs/decisions/2026-08-26-sentry-in-de-app.md`. Nummers van een doel of groep gaan mee |
| Wat Anthropic krijgt | Code: `supabase/functions/doelcoach/index.ts`, `app/doel/coach/[id].tsx`, `app/doel/weekdoelen/[id].tsx`. De prompt bevat geen naam, e-mailadres of accountnummer |
| De tip bij een mijlpaal | Code: op `main` uitgezet. Op productie bestaat hij nog en gaan ook de categorie en de omschrijving van de mijlpaal mee. De tekst beschrijft `main` |
| Push versleuteld, soms een naam, geen doeltitel | Code: `supabase/functions/notificaties/index.ts` |
| Expo alleen voor een telefoonapp | Code: zelfde bestand; er is geen telefoonapp uitgebracht |
| Inspreken via de browser | `docs/decisions/2026-09-09-de-microfoon-staat-op-web.md` |
| Google-knop uit | Productie: de instelling ontbreekt in de live bundel en er zijn alleen e-mailaccounts |

## Sectie 7 en 8: bewaren en verwijderen

| Bewering | Bron |
|---|---|
| 21 dagen voor foto's en documenten in de chat | Migratie 0251, `src/shared/bewaartermijn/index.ts` |
| AI-teksten tot het account weg is, daarna alleen kosten | Migratie 0344 |
| AI-teksten na 30 dagen gewist | Besluit bij QS8-971; niet gebouwd op `main` |
| Een proefplan 7 dagen, of korter | Migratie 0396, `docs/decisions/2026-12-23-een-proefplan-gaat-tijdelijk-mee-naar-het-account.md`; niet live |
| Back-up na 30 dagen | `docs/DEPLOY.md` §2.1 en `profiel.backup_termijn`. Handwerk, geen techniek |
| Laatste beheerder draagt eerst over | Migratie 0322 |
| Wat verdwijnt | `verwijder_mijn_account()` (0322), op productie dezelfde functie; systeemberichten 0247 en 0309 |
| Bijlagen kort daarna, per uur | Migraties 0250, 0251 en 0315 |
| Wat zonder naam blijft | Productie: verwijzingen met `SET NULL`; migratie 0035 |
| Tellers gaan mee | Migratie 0407 (QS8-988): trigger `profielen_dagtellers_mee`. Tot de uitrol staan er op productie 43 van een verwijderd account |
| Profielfoto blijft staan | PR #968 is open |

## Sectie 9 tot en met 14

| Bewering | Bron |
|---|---|
| Geen downloadknop | Code: geen exportfunctie gevonden |
| Rechten, klacht bij de Autoriteit Persoonsgegevens | AVG artikel 15 tot en met 21 en 77. Door de jurist te toetsen |
| App vormt zelf groepen: niet live | Code: `supabase/functions/koppelen/index.ts`, migratie 0300. Productie: die functie is niet uitgerold |
| Opslag op je apparaat | Code: sleutels met het voorvoegsel `goalbuddies.`; `public/sw.js`; `docs/decisions/2026-12-14-de-app-schil-wel-de-gegevens-nooit.md` |
| 16 jaar, niet gecontroleerd | `docs/decisions/2026-12-22-drie-paden-zonder-buddy-blijven-en-de-minimumleeftijd.md` |
| De database dwingt leesrechten af | Migratie 0003 en later. De vier opslagplaatsen staan op productie op niet openbaar |
| Wijzigingen vooraf melden | Besluit; er is geen functie voor |

## Wat niet gemeten is

Contracten en termijnen bij verwerkers, logs met IP-adressen, de afzender van inlogmails, en of de servercode meldingen naar
Sentry stuurt. Die staan als `[TE CONTROLEREN]` in de tekst of in `docs/juridisch/open-punten-voor-de-jurist.md`.
