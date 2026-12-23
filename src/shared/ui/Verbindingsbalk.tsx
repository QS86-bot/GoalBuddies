import type { ReactNode } from 'react';
import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '../i18n';
import { space, useTheme } from '../theme';
import { abonneer, huidigeStand, standOpServer, vernieuw } from '../werker';

import { Button } from './Button';
import { MAX_INHOUDSBREEDTE } from './tabbladen';
import { Body, Subheading } from './Text';

/**
 * De balk bovenaan als de app zonder verbinding opent, of als er een nieuwe
 * versie klaarstaat — QS8-916.
 *
 * ⚠️ **Zonder verbinding is dit de offline staat, en niet een wit scherm.** De
 *    service worker levert de schil uit de cache (`public/sw.js`); de gegevens
 *    komen nooit uit een cache (besluit van Quinten, 14-12-2026). De schermen
 *    eronder tonen hun eigen foutstaat; deze balk zegt waaróm, één keer, voor
 *    de hele app.
 *
 * ⚠️ **De bovenmarge van het toestel neemt de balk over.** Anders tekenen balk
 *    en scherm allebei de ruimte voor de statusbalk, en staat er op een iPhone
 *    een gat van een duim tussen. Zonder balk verandert er niets.
 *
 * ⚠️ Alleen na de hydratie te tekenen (`Shell` in `app/_layout.tsx`): de
 *    prerender kent geen verbinding en geen worker (QS8-740).
 */
export function Verbindingsbalk({ children }: { readonly children: ReactNode }) {
  const stand = useSyncExternalStore(abonneer, huidigeStand, standOpServer);
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  const zichtbaar = stand.offline || stand.nieuweVersie;

  // ⚠️ Altijd dezelfde boom, met of zonder balk: wisselde de vorm, dan hing React
  //    de navigator opnieuw op en was je bij elke `online`/`offline` je plek kwijt.
  return (
    <>
      {zichtbaar ? (
        <View
          style={[
            styles.balk,
            {
              paddingTop: insets.top + space.paneel.paddingVertical,
              backgroundColor: theme.colors.panel,
              borderBottomColor: theme.colors.border,
            },
          ]}
          accessibilityRole={stand.offline ? 'alert' : 'summary'}
          accessibilityLiveRegion="polite"
          testID="verbindingsbalk"
        >
          <View style={styles.kolom}>
            {stand.offline ? (
              <View style={styles.tekst}>
                <Subheading>{t('verbinding.offline_kop')}</Subheading>
                <Body muted>{t('verbinding.offline_tekst')}</Body>
              </View>
            ) : (
              <View style={styles.rij}>
                <View style={styles.groei}>
                  <Body>{t('verbinding.nieuwe_versie')}</Body>
                </View>
                <Button symbool="refresh" onPress={vernieuw}>{t('verbinding.vernieuwen')}</Button>
              </View>
            )}
          </View>
        </View>
      ) : null}
      <SafeAreaInsetsContext.Provider value={zichtbaar ? { ...insets, top: 0 } : insets}>
        {children}
      </SafeAreaInsetsContext.Provider>
    </>
  );
}

const styles = StyleSheet.create({
  balk: {
    paddingBottom: space.paneel.paddingVertical,
    borderBottomWidth: 1,
  },
  // Dezelfde kolom als de schermen eronder, zodat de tekst op een breed scherm niet aan de rand plakt.
  kolom: { width: '100%', maxWidth: MAX_INHOUDSBREEDTE, alignSelf: 'center', paddingHorizontal: space.shell },
  tekst: { gap: 2 },
  rij: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.blokGap,
    maxWidth: 720,
  },
  groei: { flex: 1 },
});
