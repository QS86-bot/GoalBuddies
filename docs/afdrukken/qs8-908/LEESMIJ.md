# Afdrukken van het To-do-scherm — QS8-908

Gemaakt op 23-12-2026. Uiterlijk B en C-baai, donker en licht; breedte 390, schaal 2, Chromium (B ook op 1280).

- `leeg-*` — nog geen taken.
- `lijst-*` — de drie groepen, de datumlabels (te laat, vandaag, over 3 dagen, over 22 dagen, klaar op), de
  omschrijving ingeklapt, en de deelschakelaar uit ("Cadeau voor mam kopen"), aan ("Hardloopschoenen ophalen") en
  niet aangeboden ("Loopschema delen", automatische groep; hetzelfde bij een teamgroep en een groep die vindbaar
  is of was).
- `invoer-*` — de invoerkaart na een tik op Omschrijving en Datum.
- `bewerken-*` — de bewerkstand van een taak met een gedeelde omschrijving, met de zin dat de groep meeleest.

De echte webexport tegen de lokale database (dezelfde migraties en RLS), met verzonnen gegevens; alleen de
aanmelding is nagebootst. Het venster is uitgerekt tot hoogstens 2800 px. iOS en Android zijn niet afgedrukt. Het
afdrukscript is niet gecommit.

**Besloten: akkoord van Quinten 30-12-2026, via MC bij Orchestrator B (reactie op QS8-900)**, voor de twee knopjes Omschrijving en
Datum onder de invoer, de koppen per groep, de omschrijving op een regel, en de zin in een groep waar delen niet kan.

## Aanvulling 30-12-2026 (QS8-900): 1280 voor leeg en bewerken

- `leeg-B-licht-1280.png`, `leeg-B-donker-1280.png`: de lege lijst op 1280 breed.
- `bewerken-B-licht-1280.png`, `bewerken-B-donker-1280.png`: de bewerkstand van "Hardloopschoenen ophalen", een taak
  met een gedeelde omschrijving, op 1280 breed.

Deze vier tonen `main` van 30-12 en niet die van 23-12. Daartussen kwamen de rustige to-do-rijen van QS8-1062: de
regelknoppen zitten achter de Meer-knop, en de bewerkstand is via Meer en daarna Wijzigen geopend. De afdrukken van
23-12 hierboven laten de rijen nog zien zoals ze toen waren.

Anders gemaakt dan de afdrukken van 23-12: de webexport van `main` met neppe `EXPO_PUBLIC_*` en een lege Sentry-DSN,
en Supabase is nagebootst zoals in `tests/browser/nep-app.ts`: een verzonnen sessie en vaste antwoorden per pad, dus
niet de lokale database. Verzonnen zijn het profiel (Europe/Amsterdam), de groep Zondagclub, zes taken (dezelfde
teksten als hierboven) en uiterlijk B in een nagebootste rij `gebruikersvoorkeuren`. Elk ander verzoek kreeg een lege
lijst. Chromium, schaal 2, tijdzone Europe/Amsterdam, "vandaag" is 30-12-2026. Het afdrukscript is niet gecommit. iOS
en Android zijn niet afgedrukt.
