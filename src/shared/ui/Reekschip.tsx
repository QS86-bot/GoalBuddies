import { StyleSheet, View } from 'react-native';

import { getal } from '../i18n';
import { radius, useTheme } from '../theme';

import { streakLabel } from './metrics';
import { Pictogram } from './Pictogram';
import { reeksbalkVulling } from './reekschip-vorm';
import { Reeksgetal } from './Text';
import { Verloop } from './Verloop';

/**
 * De eigen reeks in de kop: vlam, aantal weken en een balkje — QS8-1062 (K22).
 *
 * ⚠️ Alleen de eigen reeks (zie `Paginakop`). Geen punten in dit element (domeinregel 10).
 * ⚠️ Een schermlezer hoort één zin ("6 weken op rij") en niet een los getal.
 */
export function Reekschip({ reeks }: { readonly reeks: number }) {
  const theme = useTheme();
  const vulling = { width: `${reeksbalkVulling(reeks) * 100}%` as const };

  return (
    <View testID="reekschip" accessible accessibilityRole="image" accessibilityLabel={streakLabel(reeks)} style={styles.chip}>
      <View style={styles.rij}>
        <Pictogram naam="vlam" betekenis="reeks" grootte={20} decoratief />
        <Reeksgetal>{getal(reeks, 0)}</Reeksgetal>
      </View>
      <View style={[styles.spoor, { backgroundColor: theme.colors.border }]}>
        {theme.verloop === null ? (
          <View testID="reeksbalk" style={[styles.vulling, vulling, { backgroundColor: theme.roles.progress }]} />
        ) : (
          <Verloop kleuren={theme.verloop.accent} richting="horizontaal" style={[styles.vulling, vulling]} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { gap: 3, minWidth: 48 },
  rij: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  spoor: { height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  vulling: { height: 6, borderRadius: radius.pill },
});
