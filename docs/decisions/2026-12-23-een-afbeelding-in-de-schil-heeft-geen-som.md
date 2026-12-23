# Een afbeelding in de app-schil wordt op type en grootte getoetst, niet op haar som

QS8-1003. Vult §3 van `docs/decisions/2026-12-14-de-app-schil-wel-de-gegevens-nooit.md` aan: *"elk bestand klopt op zijn som"* geldt sindsdien voor alles behalve afbeeldingen. Er is geen migratie.

## 1. Wat er mis was

De CDN van Hostinger (`server: hcdn`) codeert afbeeldingen opnieuw. `public/sw.js` toetste elk schilbestand op zijn SHA-256, en één afwijkend bestand laat de installatie mislukken. De schil installeerde daarom bij niemand: niet offline openen, en wie nog nooit een worker had kon geen meldingen aanzetten.

Live gemeten op 23-12-2026, alle 78 schilbestanden van bouw `0b4cf2d631299242`, elk met `Accept: */*` en met `Accept: image/avif,image/webp,*/*`:

| Soort | Aantal | Som klopt | Afwijkend |
|---|---|---|---|
| HTML | 51 | 51 | 0 |
| JS | 1 | 1 | 0 |
| TTF | 1 | 1 | 0 |
| `manifest.json` | 1 | 1 | 0 |
| PNG | 24 | 1 | 23 |

De uitslag is met beide Accept-headers gelijk. Zonder `image/webp` komt er een PNG met andere bytes (`badge-72.png`: 517 wordt 1104), met `image/webp` een WebP. Alle 24 PNG's samen zijn live 42 kB. JPG, SVG, ICO, GIF, WebP en CSS zitten niet in de export en zijn dus niet gemeten.

## 2. De keuze

**HTML, JS, CSS, lettertypen en `manifest.json` blijven op hun SHA-256 getoetst.** Een afbeelding (`isBeeld()`: png, jpg, svg, webp, gif en ico binnen de schil) wordt getoetst op:

- status 200, dezelfde origin, geen omleiding (dat gold al voor elk bestand);
- een content-type dat met `image/` begint: een captive portal of een terugval naar HTML komt er dus nog steeds niet in;
- een werkelijke grootte van 1 byte tot en met 1 MiB, geteld over de inhoud en niet uit `content-length`.

`deploy-web.mjs` doet na het live zetten hetzelfde (`trekSchilNa()`), en noemt hoeveel afbeeldingen de host hercodeerde. De regels staan in `scripts/sw-lijst.mjs` en als kopie in `public/sw.js`, omdat de worker niets kan importeren. `tests/pwa/sw-schil.test.ts` legt ze naast elkaar.

**De lijst houdt de som van een afbeelding wel.** Zo geeft een gewijzigd pictogram nog steeds een nieuwe bouw. Een onveranderde afbeelding uit een oudere cache wordt alleen hergebruikt als haar som klopt; een hercodeerde komt dus altijd opnieuw van het netwerk.

**Een pad in de lijst moet precies zijn wat de browser opvraagt.** `/assets/../index.html#.png` eindigt op `.png` en is de startpagina; zonder deze eis kwam die ongetoetst in de cache. De worker, de bouw en de nameting eisen het alle drie.

**De bouw weigert een lege afbeelding en een van meer dan 512 KiB.** De CDN kan een bestand groter maken. Zat het in de export net onder 1 MiB, dan mislukte de installatie live bij iedereen.

## 3. Waarom dit de integriteit niet raakt

- De som beschermt tegen een halve upload, een oude cache en een captive portal. Hij beschermt niet tegen wie de host beheert: die serveert ook `sw.js` en de lijst.
- Een afbeelding voert geen code uit. De pagina laadt haar als beeld, en de HTML en JS die dat doen zijn wel getoetst. Een SVG kan script bevatten, maar voert dat alleen uit als document. Een navigatie krijgt van de worker nooit een afbeelding uit de cache (`navigatie()` geeft alleen het netwerk of bewaarde HTML).
- Zonder worker laadt de browser precies dezelfde hercodeerde afbeelding.

Daarom is dit geen afweging die de gebruiker raakt, en is er geen vraag aan Quinten van gemaakt.

## 4. Afgewezen

- **Afbeeldingen uit de schil halen.** Dan ontbreken de pictogrammen offline.
- **Een afwijkende afbeelding overslaan en toch installeren.** Dan slaat elke bezoeker elke PNG over: hetzelfde gevolg.
- **De pixels vergelijken.** Dat vraagt decoderen in de worker, en de CDN mag met verlies comprimeren.
- **Alleen de beeldoptimalisatie in hPanel uitzetten.** Quinten probeert dat ernaast. Een instelling bij de host die stil terug kan komen, mag de installatie niet bepalen.
- **`Cache-Control: no-transform`.** Niet gemeten of hcdn dat volgt, en dat kan alleen met een deploy.

## 5. Wat we ervoor inleveren

Geeft de CDN na een deploy nog een **oude** versie van een pictogram zonder hash in de naam (`icon-192.png`, `badge-72.png`), dan merkt niemand dat: die versie blijft in de schil, en ook een volgende bouw kan haar weer ophalen: de `.htaccess` zet elke `.png` een jaar op `immutable`, ook deze. Of hcdn dat volgt, is niet gemeten. De bestanden onder `/assets` dragen een hash in hun naam en hebben dit niet. Ook een foutplaatje van de CDN met status 200 en een beeldtype komt erin. Allebei is dat alleen zichtbaar, niet uitvoerbaar. Rij in `docs/ENGINEER-REVIEW.md`.

## 6. De security-review

Niets kritieks. Elke bevinding is zelf nagelopen.

| Bevinding | Wat ermee gebeurd is |
|---|---|
| **M1** Een niet-canoniek pad in de lijst omzeilt de somtoets. | Gerepareerd, vier paden onder test. |
| **M2** Dat een navigatie nooit een afbeelding uit de cache krijgt, had geen test. | Test erbij, voor een PNG en een SVG. |
| **L1** Een oud pictogram kan langer blijven dan tot de volgende bouw. | De tekst hierboven klopt nu; de header is niet gewijzigd. Rij in `docs/ENGINEER-REVIEW.md`. |
| **L2** De nameting liet drie vormen door die de worker weigert. | De nameting toetst nu ook versie, `/index.html`, de paden en het HTML-type. |
| **L3**, **L4** Onderbouwing van de halve grens; verwijzing vanuit het besluit van 14-12. | Aangepast. |

## 7. Gemeten, en wat een aanname blijft

**Gemeten (23-12-2026):**

- De nieuwe nameting tegen productie, alleen gelezen: 78 bestanden, 0 fouten, 23 hercodeerd. ⚠️ Opgehaald met `curl` en niet met `fetch`.
- `tests/browser/offline.test.ts` in Chromium op een echte export, met een server die elke PNG hercodeert: 4 van 4 groen. Met de vorige `sw.js` op dezelfde export: *"de worker installeerde niet binnen 60 s"*.
- Elke grendel met de hand gebroken: de somtoets weg, alles op som, `js` als beeld, type-, leeg- en bovengrens weg, een beeld ongetoetst uit een oudere cache, de drie takken en de statustoets van de nameting, de eisen van de bouw, de padtoets (worker, bouw en nameting), de lijstvorm en het HTML-type in de nameting, en de volgorde van navigatie en schil. Elke mutatie werd rood op de test die haar noemt.

**Aanname:** dat de worker bij een bezoeker op Hostinger installeert, volgt uit de twee metingen samen. Rechtstreeks gemeten is het niet, want er is geen deploy gedaan. Safari en iOS zijn niet gemeten.
