# Een proefplan gaat tijdelijk mee naar het account (QS8-952)

Datum: 23-12-2026. Migratie 0396. Vervangt besluit 1 en 2 van
`docs/decisions/2026-12-21-een-publieke-route-zonder-opslag.md` voor wie op de bewaarknop tikt.

## Besluiten van Quinten

22-12-2026: optie (b), tijdelijke opslag op de server met een bewaartermijn, een rem en een security-review.
23-12-2026, op basis van de afdrukken in `docs/afdrukken/qs8-952/`:

1. **Zeven dagen bewaren.** Niet 24 uur, niet 30 dagen.
2. **Meenemen via het aanmelden.** Geen code om over te typen, geen sleutel in een adres.
3. **De gezondheidsvraag met een eigen toestemming.** Het antwoord bewaren we niet.
4. **Een kaart op Vandaag** die met één knop een doel wordt.
5. Afdrukken en teksten akkoord.

## Hoe het loopt

De bezoeker beantwoordt de gezondheidsvraag en tikt op de bewaarknop. `bewaar_proefplan()` zet zijn doel en drie keuzes
weg en geeft een sleutel terug. Die sleutel leeft alleen in het geheugen van de pagina en gaat mee in de aanmelding
(`raw_user_meta_data`), omdat een bevestigingsmail vaak op een ander toestel opent. Bij de eerste keer Vandaag koppelt
`mijn_proefplan()` het plan aan het account. Wordt het een doel, of gooit de gebruiker het weg, dan wist
`wis_mijn_proefplan()` het. Gebeurt er niets, dan wist `pg_cron` het elk uur na de termijn; ophalen kan dan al niet meer.

## AVG

| Vraag | Antwoord |
|---|---|
| Wat bewaren we | Doelzin, dagen, drukte, ervaring, de hash van de sleutel, de vervaldatum en na het aanmelden het account. Een test legt de kolomlijst vast |
| Wat niet | Geen IP-adres, geen toestelkenmerk, geen aanmaaktijd, geen antwoord op de gezondheidsvraag |
| Grondslag | Voorstel voor de jurist: de bezoeker vraagt er zelf om; bij gezondheid zijn uitdrukkelijke toestemming met een eigen knop |
| Wie leest het | Alleen het account met de sleutel, via één functie. Geen enkele client leest de tabel |
| Hoe lang | Zeven dagen, of korter. Ophalen verlengt niets |
| Weg met het account | Ja, via de cascade op `profiles`. Een plan dat nog niet gekoppeld is, blijft tot de vervaldatum |

⚠️ **De back-up houdt een kopie langer vast.** `docs/DEPLOY.md` §2.1 wist back-ups na 30 dagen. Een plan dat in een back-up
zit, staat daar dus langer dan zeven dagen. Dat geldt voor alles wat we wissen; de privacyverklaring noemt het, het scherm niet.

## Keuzes van de bouwsessie

- **De rem telt voor iedereen samen: 120 per uur.** Een rem per bezoeker vraagt een kenmerk van die bezoeker, en dat
  bewaren we niet; een header is te vervalsen (0131). De prijs: wie de rem volmaakt, zet het bewaren stil voor iedereen, en
  houdt dat vol zolang hij doorgaat. Het proefplan zelf en het aanmelden blijven werken, en het scherm zegt dat.
- **Alleen de hash staat in de tabel.** Wie de tabel ziet, kan er geen plan mee ophalen. De sleutel is 64 hexadecimale
  tekens uit twee `gen_random_uuid()`.
- **Het eerste account met de sleutel krijgt het plan.** De toets staat in de `update` zelf, dus twee tegelijk kan niet.
- **Een eigen schrijver in plaats van `pasPlanToe()`**: die hangt een weekdoel onder een mijlpaal, en een proefplan heeft
  geen mijlpalen. Week 1 wordt het weekdoel van nu, week 2 tot en met 4 worden stappen in het weekplan.
- **Wie zich bedenkt, trekt het plan in zonder account** (`wis_proefplan()`, uit de security-review). "Verder zonder dit
  plan" en een tweede keer bewaren wissen het vorige plan. Zonder die weg bleef een gezondheidsdoel zeven dagen staan
  terwijl niemand er nog bij kon. Het antwoord is altijd hetzelfde, dus of een sleutel bestaat is er niet uit te lezen.
- **De sleutel gaat uit het geheugen zodra een account hem gebruikt heeft**, zodat een volgende gebruiker van dezelfde
  pagina hem niet erft.
- **Een volle rem gaat naar Sentry**, zonder inhoud. Anders ziet niemand dat het bewaren voor iedereen stilstaat.
- **Lukt het wissen na het maken van een doel twee keer niet**, dan blijft de kaart staan tot de termijn. Het doel staat er al; de
  gebruiker kan het plan weggooien.
- **De lege staat van `/doel/proefplan` draagt een symbool**, zoals elke lege staat sinds QS8-998. Die staat stond niet
  op de afdrukken.

## Getoetst

`tests/rls/proefplan-mee.test.ts` (database, over HTTP als bezoeker en als gebruiker) en
`tests/render/proefplan-meenemen.test.ts` (de schermen, met alleen de Supabase-client nagemaakt). Elke grendel is met de
hand gebroken: 21 mutaties in de database en 17 in de client, steeds met de bedoelde toets rood. Voor wat de
security-review toevoegde kwamen er zeven bij. Drie toetsen bleven eerst
groen en zijn daarna aangescherpt: een verlopen plan koppelen, het doel in een foutmelding, en de kaart na een laadfout.
De CHECK op schrijfrichtingstekens is los niet rood te krijgen, omdat de CHECK op nul-pixeltekens ze ook weigert; samen
weggehaald wordt de toets rood.

⚠️ **Niet gemeten:** de echte aanmelding via GoTrue (lokaal is er geen), en de `pg_cron`-planning zelf. De wisfunctie is
wel getoetst.

## Wat nog niet bewaakt wordt

Of de uurlijkse wisser echt loopt. PR #972 (QS8-971) bouwt daar het patroon voor in `scripts/uurjobs-controle.mjs`; dit
plan hoort er daarna bij.
