import { useRouter } from 'expo-router';

import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { EmptyState, Screen } from '@/shared/ui';

/**
 * `/_sitemap` is dicht: hij toont hetzelfde als het niet-gevonden-scherm — QS8-833.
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
 *    stuurt de `Routewacht` door naar `/welkom`.
 *
 * ⚠️ **Een eigen scherm en geen herexport van `./+not-found`.** Een herexport was
 *    korter, maar `uitgang:controle` en `route-volgt-de-taal.test.ts` lezen elk
 *    routebestand zelf op `<Screen>` en `useVolgTaal()`, en zagen er een scherm
 *    zonder uitgang in. Daarom dezelfde vier catalogusteksten als `+not-found`,
 *    en `sitemap-dicht.test.ts` eist dat het er precies die zijn.
 *
 * Bewaakt door `tests/beloftes/sitemap-dicht.test.ts` en
 * `tests/browser/onbekende-route.test.ts`.
 */
export default function SitemapDicht() {
  useVolgTaal();
  const router = useRouter();

  return (
    <Screen title={t('nietgevonden.titel')} terug={{ naar: '/' }}>
      <EmptyState
        symbool="onbekend"
        title={t('nietgevonden.kop')}
        body={t('nietgevonden.tekst')}
        action={{ symbool: 'arrow-right', label: t('nietgevonden.naar_begin'), onPress: () => router.replace('/') }}
      />
    </Screen>
  );
}
