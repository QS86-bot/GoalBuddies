import { StyleSheet, View } from 'react-native';

import { radius, space, useTheme, vorm } from '../theme';

/**
 * De laadvorm van een lijst kaarten: lege kaarten in de vorm van wat er komt — QS8-1069 (E2 17).
 *
 * ⚠️ **Een skelet zegt "hier komt iets", een spinner zegt alleen "wacht".** Op Vandaag stond tijdens het laden eerst
 *    "Nog geen weekdoelen" (QS8-1061 haalde dat weg) en daarna een draaiend wieltje midden in een lege kaart. Beide
 *    lieten de lezer raden of er iets kwam. Een skelet in de vorm van de kaart beantwoordt dat al vóór de gegevens er
 *    zijn, en de lijst springt niet als ze binnenkomen.
 *
 * ⚠️ **Geen eigen kleur**: het vlak is `panelDark` en de balkjes zijn `border`, uit het palet van het gekozen uiterlijk.
 *    Geen beweging: een pulserend vlak is voor wie minder beweging gekozen heeft precies wat hij niet wil, en het
 *    voegt niets toe aan wat de vorm al zegt.
 *
 * ⚠️ Voor hulpmiddelen is het één ding: de omhullende `AsyncView` draagt de rol `progressbar` en het label "Laden".
 *    De kaarten zelf zijn verborgen, anders leest een schermlezer drie keer niets voor.
 */
export function KaartSkelet({ aantal = 2 }: { readonly aantal?: number }) {
  const c = useTheme().colors;
  const kaarten = Array.from({ length: aantal }, (_, i) => i);

  return (
    <View style={styles.lijst} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {kaarten.map((i) => (
        <View key={i} testID="kaartskelet" style={[styles.kaart, { backgroundColor: c.panelDark, borderColor: c.border }]}>
          <View style={[styles.balk, styles.kop, { backgroundColor: c.border }]} />
          <View style={[styles.balk, styles.regel, { backgroundColor: c.border }]} />
          <View style={[styles.balk, styles.kort, { backgroundColor: c.border }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
  kaart: {
    borderWidth: 1,
    borderRadius: vorm.hoek,
    paddingVertical: space.kaart.paddingVertical + 4,
    paddingHorizontal: space.kaart.paddingHorizontal,
    gap: 10,
  },
  balk: { height: 10, borderRadius: radius.sm },
  kop: { width: '55%', height: 14 },
  regel: { width: '85%' },
  kort: { width: '35%' },
});
