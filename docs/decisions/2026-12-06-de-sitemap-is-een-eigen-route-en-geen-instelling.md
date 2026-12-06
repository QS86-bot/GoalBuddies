# De sitemap is een eigen route en geen instelling — QS8-833

**Datum:** 06-12-2026 · **Issue:** QS8-833 · **Besluit Quinten (06-12-2026, meerkeuze):** `/_sitemap` dicht · **Leunt op:** QS8-825 (`app/+not-found.tsx`)

## Wat er openstond

`/_sitemap` is een systeemroute van expo-router (`expo-router/build/views/Sitemap.js`). 📏 Live gemeten op
06-12-2026: uitgelogd bereikbaar, met een lijst van elk bestand in `app/`, bestandsnamen inbegrepen.

## Wat er gekozen is

**Een eigen `app/_sitemap.tsx` met hetzelfde scherm als het niet-gevonden-scherm van QS8-825** (dezelfde vier catalogusteksten). Geen herexport van `./+not-found`: `uitgang:controle` en `route-volgt-de-taal.test.ts` lezen elk routebestand zelf op `<Screen>` en `useVolgTaal()`. expo-router voegt zijn
systeemroute alleen toe als er geen bestand met die naam is. De eigen route valt onder `RootLayout` en de
hydratiepoort van `Shell`, dus `_sitemap.html` is gelijk aan `index.html` en er is geen #418. Uitgelogd stuurt
de `Routewacht` door naar `/aanmelden`; ingelogd staat er "Niet gevonden".

📏 Gemeten op een lokale export: `/_sitemap` en `/_sitemap/` geven 200 met `_sitemap.html`, geen routelijst,
0× #418 in nl-NL en en-US. `routeringsbezwaren()` geeft 0 op 48 pagina's.

## Wat er níet gekozen is, en waarom

1. **De plugin-optie `["expo-router", { "sitemap": false }]` in `app.json`.** Dat is de officiële schakelaar,
   maar 📏 gemeten: `expo export` zonder `--clear` leverde daarna **dezelfde bundel** uit de Metro-cache (hash
   ongewijzigd). `_sitemap.html` verdween uit de export, de client kende de route nog, en de server stuurde nu
   `index.html`: de routelijst bleef zichtbaar **en** er kwam #418 bij. `scripts/deploy-web.mjs` exporteert
   zonder `--clear`, dus een uitrol vanaf een machine met een warme cache zou precies dat opleveren. Een
   bronbestand maakt de cache altijd ongeldig. Met `--clear` werkte de optie wel; de afhankelijkheid van een
   schone cache is de reden om hem niet te kiezen.
2. **Een regel in `.htaccess`** (bijvoorbeeld een 404 op `_sitemap`). Dat sluit alleen het directe adres. Een
   navigatie binnen de app (`router.push('/_sitemap')`) laadt geen pagina van de server en zou de lijst nog
   tonen. Bovendien raakt het de geijkte `.htaccess` van QS8-789.

## Wat het bewaakt

* `tests/beloftes/sitemap-dicht.test.ts` (unit): `getRoutes()` van expo-router ziet `./_sitemap.tsx` en niet
  de systeemroute; het bestand toont precies de teksten van `+not-found`; de boom heeft geen gegenereerde knoop; geen scherm
  haalt `useSitemap` op. Vier mutaties met de hand, telkens rood op de bedoelde toets.
* `tests/browser/onbekende-route.test.ts` (browsergroep): `/_sitemap` geeft geen tekst met `.tsx`, status 200
  en geen #418. Met de hand gebroken op een export zonder `app/_sitemap.tsx` (gebouwd met `--clear`): 2 rood op
  de routelijst.

## Wat dicht níet betekent

**De routelijst is geen geheim.** 📏 De JS-bundel (`_expo/static/js/web/entry-*.js`) bevat de
`require.context`-sleutels van elk routebestand: 44 op 06-12-2026 (`"./(tabs)/groep.tsx"` enzovoort). Die bundel
is uitgelogd op te halen, en zo werkt elke web-export van expo-router. Deze reparatie sluit het makkelijke pad,
een pagina die de lijst toont. Beveiliging hoort bij RLS en de server; een adres dat niemand kent beschermt
niets. Gevonden en bevestigd door de security-reviewer (06-12-2026, ernst laag).

Diezelfde review merkte op dat een upgrade van expo-router een tweede systeemroute kan toevoegen terwijl de
toets op `_sitemap` groen blijft. Daarom toetst `sitemap-dicht.test.ts` ook dat de boom geen enkele
gegenereerde knoop heeft (📏 vandaag nul).

## Een bevinding die verder reikt dan dit issue

**De Metro-cache kijkt niet naar `app.json`.** Elke wijziging die alleen in `app.json` staat (een
plugin-optie, `extra`) kan bij `npm run deploy` zonder effect blijven op de bundel, terwijl de statische
HTML wel verandert. Niet gemeten voor andere velden dan `sitemap`. Kandidaat voor een eigen issue: `--clear`
in `deploy-web.mjs`, of een controle dat de bundel bij een gewijzigde `app.json` een nieuwe hash krijgt.

## Pad terug

`app/_sitemap.tsx` weghalen. Dan komt de systeemroute terug; beide tests worden rood.
