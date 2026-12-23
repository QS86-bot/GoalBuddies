# Een weekafsluiting gaat mee met het account

**Datum:** 23-12-2026
**Issue:** QS8-987
**Besluit:** Quinten, 22-12-2026 (wissen) en 23-12-2026 (drie meerkeuzevragen, alle drie optie a), via Orchestrator B
**Migratie:** 0408 (voorlopig nummer; wie als tweede merget, hernummert)

## Wat er besloten is

Wie zijn account verwijdert, neemt mee:

1. zijn weekafsluitingen: wat deed je, wat zat tegen, wat ga je doen;
2. **de reacties van anderen onder die weekafsluitingen**;
3. zijn eigen reacties onder weekafsluitingen van anderen.

Het verwijderscherm en de voorwaarden noemen alle drie.

Dit is de derde benoemde uitzondering bij domeinregel 7. De eerste twee (0247 en QS8-736) gaan over
systeemberichten. **Deze gaat over gebruikerstekst.** Een vierde kan zich hier niet op beroepen. Chatberichten,
goedkeuringen met toelichting, het groepslogboek en De Ketting blijven zoals ze zijn.

## Waarom 0035 hiermee omgedraaid wordt

0035 (augustus 2026) koos het omgekeerde: de weekafsluiting bleef zonder naam staan, omdat een vertrek anders de
reacties van buddy's wiste. Die redenering klopte, en het nadeel bestaat nog steeds: iemand verliest tekst die hij
zelf schreef, zonder bericht. Wat zwaarder weegt:

- "Wat zat tegen" kan over gezondheid gaan. Een naam weghalen is in een groep van drie geen wissing.
- Een reactie kan die tekst citeren, en zonder de weekafsluiting slaat ze nergens op.
- De knop "Terugnemen" doet al hetzelfde, met een waarschuwing vooraf.

`chain_links` uit dezelfde migratie blijft op `set null`. Daar staat geen tekst in, en De Ketting mag niet krimpen
door een vertrek (beslisdocument 001).

## Twee foreign keys en geen regel in `verwijder_mijn_account()`

`week_reviews.user_id` en `week_review_replies.author_id` gaan van `set null` naar `cascade`.

- Het geldt ook als een account buiten de app om verwijderd wordt. Bij 0247 en 0309 is dat een bekend gat.
- Het is dezelfde transactie.
- Er is geen botsing met QS8-963 en QS8-988, die de functie wél herschrijven.

De RPC geeft dus geen aantal gewiste weekafsluitingen terug.

## Gemeten

Lokale stack, Postgres 16, 23-12-2026. Per grendel één mutatie, met
`tests/rls/weekafsluiting-gaat-mee.test.ts` en `tests/rls/besluiten.test.ts`:

| Mutatie | Rood |
|---|---|
| `week_reviews.user_id` terug op `set null` | de weekafsluiting blijft, en de reacties eronder (5) |
| `week_review_replies.author_id` terug op `set null` | zijn eigen reacties bij anderen (2) |
| de foreign key van reactie naar weekafsluiting weg | de reacties van anderen (3) |
| `chain_links.user_id` op `cascade` | De Ketting krimpt niet (2) |
| `chat_messages.sender_id` op `cascade` | het chatbericht blijft (3) |
| een trigger die elke weekafsluiting van de groep wist | de weekafsluiting van een ander blijft (2) |
| de trigger `profielen_weekreacties_vooraf` weg | twee buddy's tegelijk: `deadlock detected` (1) |

De laatste rij was eerst fout geijkt. De test hield de reactie van de tweede vertrekker vast en bleef groen zonder de
trigger. Nu houdt hij die van de eerste vast, en is hij zonder de trigger twee van de twee keer rood.

Zonder die trigger liepen twee buddy's die op elkaar gereageerd hadden en tegelijk hun account verwijderden vast:
`40P01` in 20 van 60 rondes, tegen 0 met `set null` (gemeten in de security-review). Eén van de twee rolde dan terug en
kreeg een foutmelding. De trigger neemt alle reacties die meegaan vooraf, op volgorde van id: 0 van 100.

Productie, alleen tellingen gelezen: 0 weekafsluitingen en 0 reacties. De migratie wist zelf niets. Rijen die bij
de uitrol al naamloos zijn, blijven staan; `docs/DEPLOY.md` §2.5e zegt hoe je ze telt.

## Aannames, niet gemeten

- Een back-up bevat gewiste weekafsluitingen nog tot 30 dagen. Dat staat al op het verwijderscherm.
- De Engelse teksten zeggen "weekly wrap-ups", naar de naam van het scherm ("The weekly wrap-up"). Besluit van Quinten
  van 23-12-2026. Op enkele andere plekken in de Engelse app staat nog "week review"; die vallen buiten dit issue.
