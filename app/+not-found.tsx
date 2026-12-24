import { useRouter } from 'expo-router';

import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { EmptyState, Screen } from '@/shared/ui';

/**
 * Het scherm voor een adres dat niet bestaat — QS8-825.
 *
 * ⚠️⚠️ **Dat dit bestand bestaat, is de reparatie; wat erin staat is bijzaak.**
 *    Zonder eigen `+not-found` gebruikt expo-router zijn systeemroute
 *    (`expo-router/build/views/Unmatched.js`), en die tekent hij **buiten**
 *    `RootLayout`. De server geeft voor een onbekend adres via de `.htaccess` de
 *    `index.html` terug, met de Suspense-grens en de achtergrond van `Shell`; de
 *    eerste clientronde van de systeemroute heeft geen van beide. Dat was
 *    React-fout #418 op elk onbekend adres, in elke taal (📏 live en lokaal
 *    gemeten op 06-12-2026, `/groepen` en `/iets/onbekends-xyz`).
 *
 *    Dit bestand valt onder `RootLayout` en dus onder de hydratiepoort van
 *    `Shell` (QS8-740): server en eerste clientronde tekenen allebei alleen de
 *    achtergrond. Gaat het weg, dan komt #418 terug. De browsertest
 *    `tests/browser/onbekende-route.test.ts` en de toets
 *    `tests/beloftes/onbekende-route.test.ts` bewaken dat.
 *
 * ⚠️ Uitgelogd komt niemand hier: de `Routewacht` stuurt een onbekend adres door
 *    naar `/welkom`, net als elk ander afgeschermd adres.
 */
export default function NietGevonden() {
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
