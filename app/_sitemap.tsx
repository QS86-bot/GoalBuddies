/**
 * `/_sitemap` is dicht: hij toont het niet-gevonden-scherm — QS8-833.
 *
 * ⚠️⚠️ **Dat dit bestand bestaat, is de reparatie.** Zonder eigen `_sitemap` voegt
 *    expo-router een systeemroute toe (`expo-router/build/views/Sitemap.js`) die
 *    elke route van de app opsomt, ook op productie. Besluit Quinten 06-12-2026:
 *    dichtzetten. Een eigen route met deze naam vervangt de systeemroute.
 *
 * ⚠️ **Waarom een route en niet de plugin-optie `sitemap: false`.** 📏 Gemeten op
 *    06-12-2026: na die optie in `app.json` liet `expo export` (zonder `--clear`)
 *    de bundel uit de Metro-cache staan (zelfde hash). `_sitemap.html` verdween,
 *    maar de client kende de route nog: `/_sitemap` gaf de routelijst én #418,
 *    want de server stuurde nu `index.html`. `scripts/deploy-web.mjs` exporteert
 *    zonder `--clear`. Een bronbestand maakt de cache altijd ongeldig.
 *
 * ⚠️ De route valt onder `RootLayout` en de hydratiepoort van `Shell`, net als
 *    `+not-found` (QS8-825): `_sitemap.html` is gelijk aan `index.html`. Uitgelogd
 *    stuurt de `Routewacht` door naar `/aanmelden`.
 *
 * Bewaakt door `tests/beloftes/sitemap-dicht.test.ts` en
 * `tests/browser/onbekende-route.test.ts`.
 */
export { default } from './+not-found';
