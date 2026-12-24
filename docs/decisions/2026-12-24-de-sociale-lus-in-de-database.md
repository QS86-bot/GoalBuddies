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
- **Na de security-review (24-12):**
  - In een groep die vindbaar is of was (`groups.ooit_vindbaar`) gaat de zin niet mee, de naam wel. Een onbekende kan
    je anders elke week een briefje sturen dat niemand anders ziet en dat je niet kunt melden. Quinten koos de
    strengste variant (24-12-2026); melden wordt een eigen issue, QS8-1073. Het wordt op drie plekken afgedwongen:
    de leeskant geeft daar geen zin (0439), een trigger bewaart hem bij het schrijven niet (0443), en het scherm
    toont het veld niet zolang niet vaststaat dat het mag (`src/modules/buddies/zin-terug-mag.ts`, dicht bij
    twijfel). Een zin van vóór het vindbaar worden blijft in de tabel en blijft onleesbaar.
  - Een tweedimensionale lijst geeft niets, zodat de grens van 20 weken en 50 groepen niet te omzeilen is.
  - Geen richtingstekens in de zin en in feedback: de CHECK leunt op `zonder_bidi()` (0269), en `stuur_feedback()`
    haalt ze eruit vóór de toets, zodat een weigering geen dagteller kost.

## Aannames

- Productie heeft geen goedgekeurde rij met een zin van meer dan 200 tekens. Niet gemeten.
- Een systeembericht telt als "nieuw in de chat", ook een dat over jezelf gaat.

## Uitnodigen vanaf een profiel (K39, migratie 0442)

Besluit van Quinten, 24-12-2026. Alleen in de app: geen push, geen mail, geen nieuw soort bericht.

- **De ontvanger ziet een groepsnaam en een voornaam** (het eerste woord van de weergavenaam), verder niets.
- **Alleen beschermde groepen** waar de uitnodiger actief lid is (een gewoon lid mag het ook). Niet gearchiveerd,
  geen teamgroep, niet automatisch gevormd, en niet met een ingetrokken uitnodigingslink.
- **Alleen wie vindbaar is** volgens `vindbaar_voor_mij()`, dezelfde functie als het zoeken. Niet vindbaar, onbestaand
  en geblokkeerd geven één antwoord.
- **De groep ligt vast zodra de eerste uitnodiging verstuurd is** (`ooit_vindbaar`), ook bij een nee. Daarvoor laat
  `toestemming_vast()` een expliciete `true` nu staan. Gegeven toestemmingen vervallen, net als bij vindbaar maken.
  De uitnodiger bevestigt dit (`p_bevestigd`), anders `needs_confirmation`.
- **`open` kan daarna niet meer** (`met_onbekenden`). Dat geldt ook voor een groep die ooit vindbaar was. Een weigering
  in de functie en geen CHECK: productie kan rijen hebben die al open en ooit vindbaar zijn, en dat is niet gemeten.
- **Een nee is niet af te lezen.** De rij blijft veertien dagen staan en opnieuw uitnodigen geeft hetzelfde `ok`
  zonder de dagteller te verbruiken.
- **Een blokkade met een ander lid** weigert niet (dat zou haar verraden); de ontvanger ziet de vraag niet.
- **Aannemen loopt door `join_group_with_code()`**, dus dezelfde limieten en plafonds.
- **Vijf per dag** via `tel_dagteller()`; een weigering kost niets.

### Aannames en open

- Elk actief lid kan zo de groep vastleggen en het klassement uitzetten, niet alleen een beheerder. De andere leden
  krijgen daarover niets te horen, behalve het bericht dat het klassement uit staat. Voor Quinten.
- Staat goedkeuren in de groep uit, dan blijft dat zo. Alleen `ontdekbaar` eist goedkeuring.
- Er is geen limiet op hoeveel uitnodigingen iemand ontvángt; blokkeren en niet vindbaar zijn zijn de rem.
- Verlopen rijen worden niet opgeruimd; ze gaan mee met het account of de groep.
