import { StyleSheet } from 'react-native';

import { useTheme, vorm } from '../theme';

import { Verloop } from './Verloop';

/**
 * De vulling van de gevulde hoofdknop in uiterlijk C (QS8-1064, K02 en K59): het accentverloop van het palet, onder
 * de inhoud van de knop. In A en B (`theme.verloop === null`) tekent dit niets en draagt de knop zijn vlakke `knop`.
 *
 * ⚠️ Alleen waarden uit `Theme.verloop`; `knop.test.ts` toetst `knopTekst` op beide uiteinden met 4,5.
 * ⚠️ `pointerEvents: 'none'`: de vulling vangt geen tik, de `Pressable` eromheen doet dat.
 */
export function Knopvulling() {
  const verloop = useTheme().verloop;
  if (verloop === null) return null;
  return (
    <Verloop
      kleuren={verloop.accent}
      richting="horizontaal"
      style={[StyleSheet.absoluteFill, styles.vulling]}
    />
  );
}

const styles = StyleSheet.create({
  vulling: { borderRadius: vorm.hoek, pointerEvents: 'none' },
});
