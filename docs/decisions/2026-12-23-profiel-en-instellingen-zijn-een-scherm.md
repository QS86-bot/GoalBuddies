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

## Aanvulling 23-12-2026: ruimte tussen de kaarten (verzoek Quinten op #1061)

Quinten zag op de afdrukken dat de acht blokken onder Profiel tegen elkaar aan zaten, en wilde ruimte ertussen
"net als in de InfluCoach app".

- 📏 **Gemeten in InfluCoach (a0c86c8, `src/styles.css`).** Een kaart op een profielsubpagina heeft
  `margin: 0 0 11px`, en de knoppenlijst van Profiel heeft `gap: var(--space-2)` (8 px).
- **Gekozen: 11, de kaartafstand.** In GoalBuddies is elke rij een `Card`, dus de afstand tussen kaarten is de
  maat die geldt. Daarvoor bestaat een token met precies die waarde: `space.blokGap`. Voor de 8 px van de lijst is
  er geen spacing-token. De dichtstbijzijnde waarde, 9, is een binnenruimte (`space.kaart.paddingVertical`) en
  geen tussenruimte.
- **Eén constante, `KAARTAFSTAND`, op één plek.** Die geldt voor de lijst op Profiel, voor de ruimte tussen de
  naamkaart en de lijst, en voor de panelen. Daarvóór was het op die plekken `space.blokGap + 3` (14). Uiterlijk
  volgt zijn eigen dichtheid (`afstand.l`) en valt er bewust buiten.
- **Breed blijft de lijst naast het paneel één navigatiekolom**, zonder losse kaarten. Dat is een aanname: het
  verzoek ging over de afdruk op 390 breed.
- **Onder test:**
  - `tests/render/profiel-onderdelenlijst.test.ts`: elke rij is een eigen kaart, met ruimte ertussen.
  - `tests/render/instellingenpanelen.test.ts`: tussen twee kaarten in een paneel staat `KAARTAFSTAND`, en die is 11.
  - Beide zijn met de hand rood gemaakt.
