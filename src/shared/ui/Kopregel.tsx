import { StyleSheet, View } from 'react-native';

import { space } from '../theme';

/**
 * Een kop met losse symboolknoppen ernaast — QS8-1000, keuze 10 van Quinten.
 *
 * Een knop met alleen een symbool staat nooit los onder een kaart: hij hoort in de kop van zijn kaart of naast de titel
 * van de pagina, zodat de plek zegt waar hij bij hoort. Zonder `acties` is dit gewoon de kop.
 */
export function Kopregel({ acties, children }: { readonly acties?: React.ReactNode; readonly children: React.ReactNode }) {
  if (acties === undefined || acties === null || acties === false) return <>{children}</>;
  return (
    <View testID="kopregel" style={styles.rij}>
      <View style={styles.kop}>{children}</View>
      <View testID="kopregel-acties" style={styles.acties}>
        {acties}
      </View>
    </View>
  );
}

/** Symboolknoppen die samen één keuze zijn (opslaan en annuleren): naast elkaar en niet onder elkaar. */
export function Knoppenrij({ children }: { readonly children: React.ReactNode }) {
  return <View style={styles.acties}>{children}</View>;
}

const styles = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.blokGap },
  kop: { flex: 1, gap: 3 },
  acties: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.blokGap - 3 },
});
