# Profiel en Instellingen zijn één scherm (QS8-1038 en QS8-1039)

**Datum:** 23-12-2026. **Besluit van:** Quinten (MC via Orchestrator B), uitgewerkt door B171.

## Wat besloten is

1. **Indeling A.** Op Profiel staat bovenaan de naamkaart, met daaronder acht rijen in deze volgorde: Over jou, Je
   voortgang, Uiterlijk, Taal en tijd, Meldingen en herinneringen, Privacy en groepen, App installeren, Account.
   Uitloggen staat onder Account. Reeks, statistieken en prestaties staan onder Je voortgang. "Zo ziet je groep je"
   en Organisaties staan onder Privacy en groepen. De melding-ingang blijft bovenaan Profiel.
2. **Symbolen** (MDI, bestaande tinten): account-outline, medal-outline, palette-outline, calendar-blank-outline,
   bell-outline, account-group-outline, cellphone-arrow-down, cog-outline. Ze staan in `ONDERDELEN`
   (`src/schermen/instellingen/onderdelen.ts`).
3. **Adressen.** `/instellingen/<id>` blijft staan, er komt geen doorverwijzing, en in het menu licht Profiel op.
4. Geen migratie.

## Wat B171 zelf koos, en waarom

- **(b) en (c) zijn één PR.** Het menu-item weghalen zonder de lijst op Profiel laat zes panelen zonder ingang achter.
  De lijst bouwen met het menu-item er nog in geeft twee ingangen naar dezelfde panelen. Het is dus één
  ondeelbare wijziging, op de tak van QS8-1038. QS8-1039 is de opmaak van diezelfde lijst.
- **Terug van een onderdeel is nooit meer `vast`.** Je komt nu binnen vanaf Profiel met een `push`, en breed
  vervangt een klik in de lijst alleen het onderdeel. `back()` landt dus vanzelf op Profiel. `vast` zou Profiel twee
  keer op de stapel zetten. Zonder geschiedenis valt een onderdeel terug op Profiel, en de lijst op `/instellingen`
  op Vandaag (QS8-905).
- **Na het archiveren van een organisatie** ga je naar `/instellingen/privacy`, waar de organisaties nu staan, met
  dezelfde melding. Daarvóór ging je naar `/profiel`.
- **De belofte van QS8-245 (uitloggen is te vinden) verschuift.** Uitloggen is geen los blok bovenaan Profiel meer,
  maar het eerste blok onder de rij Account: één tik ver. Dat is het besluit. De grendel in
  `tests/beloftes/uitkomst-niet-weggooien.test.ts` toetst nu dat volgorde.
- **De sleutels `tab.instellingen` en `instellingen.titel` zijn weg.** Ze hadden geen lezer meer. De oude
  indexpagina `/instellingen` heet nu ook Profiel.
