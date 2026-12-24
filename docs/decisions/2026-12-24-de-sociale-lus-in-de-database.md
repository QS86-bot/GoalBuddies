# De sociale lus in de database (QS8-1065)

Besluiten van Quinten van 24-12-2026 (optie A): K07, K35 en K48. Migraties 0439, 0440 en 0441.

## Keuzes

- **De zin terug is `completion_approvals.comment`.** Geen nieuwe kolom; bij `approved` hoogstens 200 codepunten.
- **Een RPC voor het lezen.** De eigenaar mag niet elk profiel lezen, en de voorwaarden (week `approved`, niet
  ingetrokken, eigen blokkade) horen in de database.
- **De zin gaat mee met het account van de schrijver** (advies bij open punt B3, niet bevestigd). Een eigen trigger,
  zodat `fill_approval_subject()` niet herschreven wordt. De goedkeuring en een `more_info`-vraag blijven. Bestaande
  rijen zijn niet aangeraakt.
- **Feedback zonder indiener voor de beheerder** (advies bij B2). Vijf per dag via `tel_dagteller()`.
- **De groepskaart geeft tijdstippen en geen "gezien".** Wat gezien is, blijft op het toestel.

## Aannames

- Productie heeft geen goedgekeurde rij met een zin van meer dan 200 tekens. Niet gemeten.
- Een systeembericht telt als "nieuw in de chat", ook een dat over jezelf gaat.
