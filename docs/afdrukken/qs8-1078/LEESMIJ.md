# Afdrukken QS8-1078: K28-nazorg

B en C-baai, donker en licht, 390 breed. Vóór (`voor/`) komt van `main` 98932fd8, na (`na/`) van deze tak. Gemaakt met
`maak-afdrukken.mjs` op een echte webexport met een nagebootste Supabase. Alle gegevens zijn verzonnen.

| Scherm | Wat er gebeurt | Vóór | Na |
|---|---|---|---|
| `ontdek-meer` | 25 vindbare groepen; de tweede pagina geeft `PGRST301` | geen knop "Meer groepen": je ziet er twintig | de knop staat er; na een tik de catalogustekst "De groepen konden niet geladen worden.", nooit de technische melding |
| `onboarding-leeg` | de onboarding zonder profielrij en zonder fout | een lege staat met "je doelen en je groepen staan er nog", zonder knop | de gedeelde foutvorm met een eigen zin en "Opnieuw proberen", in het scherm "Even over jou" |

Niet afgedrukt, wel getoetst: het schermlezerlabel van de Groepskaart bij een tellerfout (onzichtbaar), in
`tests/render/k28-nazorg-qs8-1078.test.ts`. iOS en Android zijn niet afgedrukt.
