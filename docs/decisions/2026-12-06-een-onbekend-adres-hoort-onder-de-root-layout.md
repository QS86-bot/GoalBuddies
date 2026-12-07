# Een onbekend adres hoort onder de root-layout — QS8-825

**Datum:** 06-12-2026 · **Issue:** QS8-825 (vervolg op QS8-740) · **Status:** gebouwd, wacht op het akkoord van Quinten op het zichtbare scherm

## Wat er misging (gemeten)

📏 Live (bundel van 22-11-2026) en op een lokale export van `origin/main` `a607bd4a` gaf elk onbekend adres
(`/groepen`, `/iets/onbekends-xyz`) **1× React-fout #418** per lading, in nl-NL en in en-US. De melding is
`#418?args[]=HTML&args[]=`: een verschil in structuur en niet in tekst. Bestaande routes gaven 0×.

Oorzaak:

| | wat er getekend wordt |
| --- | --- |
| server | `.htaccess` stuurt een onbekend adres naar `index.html`: de Suspense-grens van `RootLayout` met de lege achtergrond van `Shell` (QS8-740) |
| eerste clientronde | zonder `app/+not-found.tsx` neemt expo-router (57.0.13) zijn systeemroute `expo-router/build/views/Unmatched.js`. Die tekent hij **buiten** `RootLayout`, in `NoSSR`: een lege `div` zonder Suspense-grens en zonder `Shell` |

De bezoeker zag daarna de Engelse standaardpagina "Unmatched Route" met een link naar `_sitemap`, zonder thema.

## Wat er gekozen is

**Een eigen `app/+not-found.tsx`.** Die valt onder `RootLayout` en dus onder de hydratiepoort van `Shell`.
Server en eerste clientronde tekenen dan allebei alleen de achtergrond, en `+not-found.html` uit de export is
byte-gelijk aan de body van `index.html`. 📏 Na de reparatie: 0× #418 in 8 van 8 ladingen
(`/groepen`, `/iets/onbekends-xyz`, `/`, `/aanmelden` × nl-NL en en-US), en `routeringsbezwaren()` geeft 0 op
alle 48 pagina's.

Gevolgen die zichtbaar zijn:

* Ingelogd: een eigen scherm "Niet gevonden" met catalogustekst, tokens, een terugknop en de knop "Naar het
  begin". Geen emoji, geen eigen kleur.
* Uitgelogd: de `Routewacht` stuurt een onbekend adres door naar `/aanmelden`, net als elk ander afgeschermd
  adres. Voorheen bleef de bezoeker op de Engelse pagina van expo-router staan.

## Wat er níet gekozen is, en waarom

**De `.htaccess` een onbekend adres naar `+not-found.html` laten sturen.** Dan passen server en eerste
clientronde ook op elkaar (allebei een lege `div`), zonder zichtbare verandering. Afgewezen, om drie redenen:

1. Het hangt aan een implementatiedetail van expo-router: dat de systeemroute in `NoSSR` zit en buiten de
   layout getekend wordt. Verandert dat, dan komt #418 stil terug.
2. Het raakt de `.htaccess` van QS8-789, die tegen Apache geijkt is; een nieuwe herschrijfregel vraagt een
   nieuwe ijking.
3. De bezoeker houdt dan de Engelse pagina zonder thema met een link naar de sitemap.

## Wat het bewaakt

* `tests/beloftes/onbekende-route.test.ts` (unit, draait altijd): vraagt `getRoutes()` van de geïnstalleerde
  expo-router of de `+not-found` onder de root-layout `./+not-found.tsx` is en niet de systeemroute. Met de
  hand gebroken: bestand weg, bestand naar `app/(tabs)/`, standaardexport weg. Telkens rood.
* `tests/browser/onbekende-route.test.ts` (browsergroep): serveert een echte export met het `.htaccess`-model
  en telt #418 in Chromium. Met de hand gebroken op een verse export zonder `app/+not-found.tsx`: 4 rood op de
  #418-bewering, de controle `/` groen.

⚠️ **De browsertest meet alleen met een verse export.** De nachtelijke browserbaan bouwt niet, dus daar slaat
hij zich luid over (ONGEMETEN). Hem 's nachts laten meten vraagt een exportstap in
`.github/workflows/browsertest.yml`, en dat is een wijziging aan `.github/` (eigen besluit).

## Niet gemeten

Productie na de reparatie (de uitrol is van Quinten), native, en of #418 uit Sentry verdwijnt.

## Pad terug

`app/+not-found.tsx` en de vier catalogussleutels `nietgevonden.*` weghalen. Dan komt de systeemroute terug, en
daarmee #418 op een onbekend adres; beide tests worden rood.
