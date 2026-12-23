# De profielfoto gaat met het account mee

**Datum:** 22-12-2026 · **Issue:** QS8-970 · **Migratie:** 0367

## De meting

Op een lokale stack (het schema van `main`): een account met een object in elke bucket, daarna
`verwijder_mijn_account()`. Chatfoto, chatdocument en bewijsfoto kwamen terug uit hun `verlopen_*()`-functie. De
avatar bleef staan en niets ruimde hem op. Hij was voor een oud-groepsgenoot niet meer leesbaar, dus het was geen lek,
wel een onvolledige wissing (AVG art. 17).

## De keuze

`verlopen_avatars()` wijst de foto's aan van een eigenaar zonder profiel en zonder `auth.users`-rij (een half teruggezette dump mag geen foto kosten), en de bestaande uurlijkse opruimpas wist ze
met `storage.remove()`. Dezelfde vorm als 0315.

* **Niet wissen vanuit de client vóór de RPC.** Weigert de verwijdering (enige beheerder van een groep), dan ben je je
  foto al kwijt.
* **Niet in de cascade.** `storage.protect_delete()` weigert dat op productie met 42501.
* **Niet de ongebruikte foto's van bestaande accounts** (een mislukte opruiming bij het wisselen). Dat zou een foto
  van iemand die er nog is weggooien op grond van een verwijzing; hier niet besloten.

## Besluit Quinten 22-12-2026

De eerste opruimrun mag ook de avatars wissen van accounts die al eerder verwijderd zijn. Onomkeerbaar, en zo bedoeld.
Vlak vóór de uitrol wordt alleen-lezend geteld hoeveel het er zijn.

## Wat niet gemeten is

Het wissen van het bestand zelf: de lokale stack heeft geen storage-dienst. De stand op productie.

## Vervolg

`verlopen_bewijsfotos()` (0315) wijst een bewijsfoto aan op alleen een ontbrekend profiel, zonder de toets op
`auth.users` die hier wel staat. Dat is QS8-972 en is hier niet aangepast.
