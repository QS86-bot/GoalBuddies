# Afdrukken van QS8-1029 — de naam van een automatische groep en een doel zonder streefdatum

Gemaakt op 23-12-2026. Breedte 390, schaal 2, Chromium; uiterlijk B en C-baai, donker en licht.

De echte webexport van deze tak met een nagebootste Supabase erachter (de opzet van `tests/browser/nep-app.ts`); de
groepen, het doel en het profiel zijn verzonnen. Het afdrukscript is niet gecommit: dit zijn afdrukken voor een review en
geen test. Wat ze tonen staat onder test in `tests/rls/buddygroepnaam.test.ts` en `src/modules/buddies/wachtrij.test.ts`.

- `voor/groepen-*` en `na/groepen-*`: het groepenoverzicht met een automatisch gevormde sportgroep. Vóór heette hij
  "Buddygroep Fitness" (📏 gemeten op de lokale database met 0418), na 0426 "Buddygroep Sport". "Hardloopclub" is een
  gewone groep en blijft zoals hij is.
- `na/buddyzoek-melding-*`: Buddy's zoeken op een doel, na "Zoek buddy's voor mij" en "Ja, zoek buddy's", met de reden
  `no_target_date` uit de nagebootste RPC. De melding is woordelijk die uit het besluit.

⚠️ **Die tweede afdruk toont een toestand die vandaag niet voorkomt.** 📏 `goals.target_date` is NOT NULL sinds 0001,
dus geen echt doel komt bij deze melding uit; de RPC is hier nagebootst. Er is geen "voor"-afdruk van, omdat het vóór
0426 dezelfde melding was als bij een verstreken datum ("De streefdatum van dit doel is verstreken…").

iOS, Android, een breed scherm en het Engels zijn niet afgedrukt. De groepsnaam is in het Engels dezelfde (besluit F1).
