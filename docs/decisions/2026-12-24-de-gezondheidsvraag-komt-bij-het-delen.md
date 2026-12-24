# De gezondheidsvraag komt bij het delen, niet bij het maken (QS8-1068, K30)

**Datum:** 24-12-2026 · **Issue:** QS8-1068 (expertronde T7) · **Besluit:** Quinten, keuze K30 A op de bundelpagina

## Wat er besloten is

`/doel/nieuw` vraagt niet meer of een doel over gezondheid of een verslaving gaat. De vraag komt op het moment dat je
het doel met een groep deelt, want daar beschermt hij iets. Het doelscherm toont hem alleen nog als er een antwoord
is, of als het doel al aan een groep hangt (zie M2 hieronder).

*"A verplaatst het moment en verandert de waarborg niet."* Dat is de eis, en die is in de database te toetsen.

## Waarom de waarborg niet verandert

De waarborg zat nooit in het formulier. Hij zit in de trigger `goal_group_links_gevoelig_bewaakt` (0368): een
koppeling zonder antwoord weigert hij met `gevoelig_niet_beantwoord`, voor elke rol, ook voor `service_role`. Bij "ja"
weigert hij zonder `doel_deelbevestiging` voor die groep. De lezers lopen sinds 0436 via de koppeling. Een doel dat
niet gekoppeld is, ziet de groep dus nergens.

📏 Getoetst in `tests/rls/eerst-prive-dan-gedeeld.test.ts`, op de naad: een privé doel zonder antwoord, daarna
delen. Zonder antwoord weigert de koppeling (client, `bevestig_delen()` en `service_role`) en ziet de groep niets in
`goals`, `milestones` en `group_overview()`. Na "nee" is het zichtbaar, na "ja" pas na de bevestiging. Geijkt door de
tak `if v_gevoelig is null then raise` in de levende functie weg te halen: twee gevallen werden rood.

## Wat er blijft zoals het was

- **`/doel/plan` houdt zijn vraag.** Daar beslist het antwoord over de AI-toestemming (`AiToestemming`), dus het moment
  waarop hij iets beschermt is daar het maken zelf.
- **Een straf, weekbelofte, beloning of hulpvraag vraagt niets.** Dat besloot Quinten op 23-12-2026 (V1–V4, rij 72 in
  `docs/decisions/002-domeinregel7-oppervlakken.md`). De security-review van dit issue meldde het opnieuw (M1); het is
  geen gevolg van K30, want een "ja"-doel liep daar al net zo.

## Aannames

- **Een doel zonder antwoord krijgt geen mijlpaaltips.** `tips.ts` vraagt een antwoord, en dat geven we nu later.
  Conservatief: liever geen tip dan een AI-aanroep over een doel waarvan we niet weten of het gevoelig is.
- **Een gekoppeld doel waarvan het antwoord verviel** (0395 bij een nieuwe titel, 0435 bij een nieuwe mijlpaal) toont
  de vraag op het doelscherm weer. Zonder dat was er vanaf dat scherm geen route meer om het doel als gezondheid te
  markeren (security-review M2, een regressie in de UI die in dit issue gerepareerd is). Dat zo'n doel tot het
  antwoord zichtbaar blijft, is het besluit van 0436 en verandert hier niet.

## Wat de review verder vond

- **L1, een gedeelde notitie na het ontkoppelen:** onjuist. `week_delingen` heeft een foreign key naar
  `goal_group_links` met `on delete cascade` (0423), dus ontkoppelen wist de deling.
- **L2, de UPDATE-tak van de trigger:** geen route voor een client (geen kolomgrant, geen policy).
