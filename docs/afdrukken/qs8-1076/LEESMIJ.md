# QS8-1076: na "Definitief verwijderen"

Gemaakt op 24-12-2026 van de webexport van deze tak, met de review-reparaties erin. Breedte 390, schaal 2, Chromium.
Uiterlijk B en C-baai, donker en licht. Een nagebootste Supabase, een verzonnen sessie ("Sam"), geen verzoek naar buiten.

Het script staat ernaast: `docs/afdrukken/qs8-1076/maak-afdrukken.mjs <export> <uitmap>`. Het opent
`/instellingen/account`, tikt "Ik wil mijn account verwijderen", typt VERWIJDER en tikt "Definitief verwijderen". Na de
verwijdering gedraagt de nagebootste server zich zoals productie: elke `/auth/v1/`-aanroep geeft 403 `user_not_found`.
Het script telt die aanroepen en faalt als er een is.

📏 In alle vier de runs: de app landt op `/welkom`, en er gaat na de verwijdering **geen enkele** auth-aanroep uit.

| Bestand | Wat er te zien is |
|---|---|
| `01-welkom-na-verwijderen-*` | Het welkomstscherm met bovenaan de kaart "Je account is verwijderd." (variant A; de tekst ligt als MC bij Quinten). Herlaad je, dan is de kaart weg. |
