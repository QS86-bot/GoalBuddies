import { StyleSheet } from 'react-native';

import { radius, useTheme } from '../theme';

import { Verloop } from './Verloop';

/**
 * De kopbalk van uiterlijk C (QS8-1064, K59): een smalle streep in het accentverloop boven de kop van elk scherm.
 *
 * Versiering zonder betekenis, dus weg voor een schermlezer. In A en B (geen verloop) tekent hij niets, en dan neemt hij
 * ook geen ruimte in.
 */
export function Kopbalk() {
  const verloop = useTheme().verloop;
  if (verloop === null) return null;
  return (
    <Verloop kleuren={verloop.accent} richting="horizontaal" style={styles.balk}>
      {null}
    </Verloop>
  );
}

const styles = StyleSheet.create({
  balk: { height: 4, borderRadius: radius.pill },
});
