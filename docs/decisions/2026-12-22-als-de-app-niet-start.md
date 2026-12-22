# Als de app niet start: een melding, en een 404 voor wat er niet is

**22-12-2026 (QS8-949 en QS8-945).** Besloten onder *Beslisbevoegdheid*.

## Wat er aan de hand was

Laadde de hoofdbundel niet, dan bleef het scherm leeg, zonder uitleg en zonder knop (QS8-949). En een bundel die er niet
meer was, gaf 200 met de HTML van de app in plaats van 404 (QS8-945).

## De melding

Een los script in `app/+html.tsx` (bron: `src/shared/web/startmelding.ts`) toont een korte tekst met een herlaadknop.
Het staat los van de bundel, want die is er dan juist niet. De app zet bij de start een vlag; `RootLayout` doet dat en
niet `Shell`, zodat ook een app die in `RootVangnet` belandt als gestart telt.

**De drempel is er twee, want van buiten zijn er twee toestanden.** 📏 De traagste werkende start die gemeten is, duurde
21,3 s (400 kbit/s, processor 6x trager). Eén grens van een paar seconden had die start een storing genoemd.

| Toestand | Grens | Waarom |
|---|---|---|
| de bundel is uitgevoerd of definitief mislukt | 8 s | er komt niets meer; de traagste gemeten start na dit punt was 5,5 s |
| de bundel is nog onderweg of hangt | 30 s | dat verschil is niet te zien, dus ruim boven 21,3 s |

Een nog tragere verbinding dan gemeten kan de melding dus toch zien. Daarom zegt hij "nog niet gestart" en niet "stuk",
en verdwijnt hij vanzelf zodra de app start. De metingen staan in de kop van het bronbestand.

**Wat de melding niet volgt:** de taalkeuze in het profiel (hij volgt het apparaat) en het gekozen uiterlijk (hij is
altijd B). Licht of donker volgt hij wel, uit de lokale kopie van de keuze.

**Wat hij niet dekt:** een app die wel start en daarna op gegevens blijft wachten. Dat is een foutstaat van het scherm.

## De 404

Twee regels in `htaccessInhoud()`: alles onder `/_expo/static/`, en elk adres op `.js`, `.css` of `.map`, valt niet meer
terug op de app. Ze staan na "bestaat het bestand echt" en vóór de routes, anders pakt `/groep/<id>` ook `/groep/x.js`.
De deploy toetst het vóór de upload (`statischeBezwaren()`).

📏 Het model in `scripts/htaccess-routering.mjs` is opnieuw naast Apache 2.4 gelegd, met en zonder de regels: 200 van 200
adressen gelijk, status en bestand. De 404 draagt daar geen `immutable`. Op Hostinger is het nog niet gemeten; de
nameting staat in `docs/DEPLOY.md`.

**De service worker hoefde niet te veranderen.** Hij schrijft alleen bij de installatie in zijn cache, en weigert daar een
404 en HTML onder een scriptnaam. Een 404 tijdens het gebruik geeft hij ongewijzigd door; dat staat nu ook onder test.

## IJKING

Met de hand, één mutatie tegelijk, op een groene basis.

| Gebroken | Rood |
|---|---|
| het script toont niets (de stand van vóór dit issue) | browsertest: 404, HTML en geen antwoord |
| het script kijkt niet naar de vlag | browsertest: trage start, na het starten |
| één grens van 3 s | browsertest: trage start, tijdens het laden |
| de herlaadknop doet niets | browsertest: 404 en opnieuw laden |
| altijd Nederlands | browsertest: Engels apparaat |
| `app/_layout.tsx` zet de vlag niet | `src/shared/web/startmelding.test.ts`: de wortel meldt dat hij draait |
| `app/+html.tsx` zonder het script | `src/shared/web/startmelding.test.ts`: elke pagina draagt het script |
| de melding blijft staan na een late start | `src/shared/web/startmelding.test.ts`: hij gaat weg |
| zonder de regel voor `/_expo/static/` | `tests/scripts/htaccess-routering.test.ts`: zonder extensie |
| zonder de regel voor de extensies | dezelfde: de vier losse bestanden |
| de regels onder de dynamische routes | dezelfde: `/groep/bestaat-niet.js` |
| de worker bewaart elk antwoord | `tests/pwa/sw-schil.test.ts`: 404 niet in de cache, plus twee bestaande |

De browsermutaties zijn in de geëxporteerde HTML gedaan. De browsertest draait 's nachts en niet op een PR; daarom staan
de twee uiteinden ook onder een gewone test.
