import { StyleSheet, View } from 'react-native';

/**
 * Inhoud die een schermlezer voorleest en een ziend oog niet ziet — QS8-1066 (K34, de inhoudsopgave van het groepsscherm).
 *
 * ⚠️ Niet `display: none` of `opacity: 0`: die haalt een schermlezer ook weg. Dit is het bekende "visually hidden"-patroon
 *    (1×1 px, `overflow: hidden`), op het web gemeten in de browsertest-export. **Op iOS en Android is niet gemeten** of
 *    VoiceOver en TalkBack een element van 1×1 px voorlezen; dat hoort bij de toestelronde.
 */
export function AlleenSchermlezer({ children }: { readonly children: React.ReactNode }) {
  return (
    <View style={styles.verborgen} testID="alleen-schermlezer">
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  verborgen: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 1, margin: -1, padding: 0 },
});
