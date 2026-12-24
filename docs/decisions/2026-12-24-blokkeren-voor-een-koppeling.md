# Blokkeren vóór een koppeling: een knop op de zoekkaart en op het profiel

**Datum:** 24-12-2026 · **Issue:** QS8-1075 (AC4 van QS8-790) · **Besluit:** Quinten, via Orchestrator B, optie (c)

## Waarom

Tot dit issue kon je iemand alleen blokkeren in het ledenscherm van een groep die je al met die persoon
deelt (`app/groep/leden/[id].tsx`, QS8-232). Wie je vóór een automatische koppeling (QS8-233) wilt weren,
deelt per definitie nog geen groep met je. AC4 van QS8-790 was daardoor in de app niet te toetsen.

## Wat er gemeten is vóór het besluit

- `/mensen/[id]` opent alleen voor een groepsgenoot: `profiel_van_lid()` (0308) geeft voor ieder ander nul rijen.
- De zoekkaarten in `/mensen/zoek` waren niet aan te klikken, maar dragen de `id` uit `zoek_mensen()` al.
- De ledenlijst op `/uitnodiging/[code]` kent geen `user_id`: `invite_preview` geeft naam, foto en doel.
- De lijst "Geblokkeerd" met opheffen stond al onder Instellingen, bij Privacy en groepen (`Blokkades`).

Het eerste besluit ("op elk profiel dat je kunt openen, ook vanuit zoeken en een uitnodiging") was dus zonder
een nieuw zichtbaar oppervlak niet uit te voeren. Drie opties zijn aan B voorgelegd; Quinten koos (c).

## Wat er gebouwd is

- `BlokkeerKnop` (`src/schermen/profiel/BlokkeerKnop.tsx`): "Blokkeren", dan dezelfde bevestiging als in de
  ledenlijst, dan een stille uitkomst die zegt waar je de blokkade opheft. Hij roept het bestaande
  `blokkeer()` aan; er is geen nieuwe RPC, migratie of policy.
- Op elke zoekkaart in `/mensen/zoek`, met de `id` die de kaart al had.
- Op `/mensen/[id]`, behalve op je eigen profiel (de RPC weigert dat ook met `self`).
- De bevestigingstekst noemt nu ook het automatisch koppelen: dat deed de matcher al
  (`blokkade_tussen()` in `vorm_een_buddygroep()`), maar de gebruiker las het nergens.

## Wat er bewust niet gebouwd is

- **Geen knop op de uitnodiging.** Daarvoor moet `invite_preview` aan een niet-lid de `user_id` van de leden
  geven, en dat is een nieuw oppervlak (besluit van Quinten).
- **`profiel_van_lid()` wordt niet ruimer.** Een zoekkaart opent geen profiel.
- **Niet tonen of iemand al geblokkeerd is.** `zoek_mensen()` laat een blokkade in beide richtingen weg, dus op
  een zoekkaart staat nooit iemand die je al blokkeerde. Nog een keer blokkeren vanaf een profiel is een
  `on conflict do nothing`.

## Getest

- `tests/rls/blokkeren-voor-de-koppeling-qs8-1075.test.ts`, op de naad. Zoeken en blokkeren met de id van de
  kaart lopen als de gebruiker zelf, met eigen JWT. De wachtrij zet de toets met `psql` als eigenaar (zoals
  `tests/rls/buddywachtrij-geblokkeerde-start.test.ts`), en de matcher draait als de geplande taak. De blokkeerder
  komt in een groep en nooit met de geblokkeerde, ook als die de oudste aanmelder is. Geijkt: met
  `where false and public.blokkade_tussen(…)` werden de twee matchertoetsen rood.
- `tests/render/blokkeren-qs8-1075.test.ts`: de knop blokkeert na bevestigen precies de id van de kaart of het
  profiel, annuleren blokkeert niemand, en op je eigen profiel staat hij niet. Drie mutaties, elk rood op
  zijn eigen toets.

## Aanname

- Dat "Blokkeren" op een zoekkaart geen nieuw zichtbaar oppervlak is: de knop toont niets wat de kaart niet
  al toonde. De security-review bevestigde dat.
- ⚠️ `blokkeer()` geeft voor een bestaand en een niet-bestaand id hetzelfde antwoord (0145), maar de lijst
  `mijn_blokkades()` toont daarna de naam van elk geblokkeerd id. Dat is een orakel van id naar naam dat al
  bestond, ook voor wie onvindbaar is (security-review van dit issue, Middel 1). Het staat als Middel-rij in
  `docs/ENGINEER-REVIEW.md` en is aan B voorgelegd; deze branch verandert er niets aan.

## Wat de security-review verder vond

- De tekst "kan het nergens zien" was te stellig: wie je vanaf een zoekkaart blokkeert, verdwijnt uit jouw
  zoekresultaten, en een beheerder leest bij een lidmaatschapsverzoek de reden `blocked`. De zin is nu "ziet
  nergens dat jij het was".
- Een bak vasthouden met samenwerkende accounts kan met tien in plaats van vijftig (rij van 06-12 bijgewerkt),
  en een blokkade tijdens een lopende matcherronde kan nog net te laat komen. Beide stonden er al, beide Laag.
