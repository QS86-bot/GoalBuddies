# Afdrukken van de aanvragenkaart met een mislukte lading — QS8-1023

Gemaakt op 23-12-2026 van deze tak. Breedte 390, schaal 2, Chromium. Uiterlijk B en C-baai, donker en licht. Scherm:
`/groep/beheer/[id]` van een groep die **niet vindbaar** is, gescrold naar de kaart *Aanvragen*.

Achter de webexport draait de echte lokale PostgREST (369 migraties). Alleen het verzoek naar `group_join_requests` is
vervangen door het antwoord dat op `main` gemeten is: HTTP 300 met PGRST201. Zo is de foutstaat te zien, want met de
reparatie laadt de lijst gewoon. De groep en de beheerder zijn verzonnen. Het afdrukscript is niet gecommit: dit zijn
afdrukken voor een review, geen test.

**Wat ze tonen (besluit Quinten 23-12-2026, vraag 2 = a):** de kaart blijft staan zolang het laden mislukt is, ook bij een
groep die niet vindbaar is. Op `main` verdween de kaart in dat geval en zag de beheerder niets. Dat staat onder test in
`tests/render/verzoekenkaart-fout-qs8-1023.test.ts`.

Een vóór-afdruk is er niet: op `main` staat de kaart er in deze stand niet. iOS, Android en een breed scherm zijn niet
afgedrukt.
