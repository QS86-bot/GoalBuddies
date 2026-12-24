import { StyleSheet, View } from 'react-native';

import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Avatar, Caption } from '@/shared/ui';

import type { Kaartsignaal } from './useKaartsignalen';

/** De labels van een kaart; ook voor de naam van de knop, want die overschrijft zijn inhoud voor een schermlezer. */
export function signaallabels(signaal: Kaartsignaal | undefined): readonly string[] {
  if (signaal === undefined) return [];
  return [
    ...(signaal.nieuwInChat ? [t('groepslijst.nieuw_in_chat')] : []),
    ...(signaal.applaus ? [t('groepslijst.applaus')] : []),
  ];
}

/**
 * Gezichten en wat er nieuw is op een groepskaart — QS8-1065 (K35).
 *
 * ⚠️ Nooit wie nog niet bezig is (domeinregel 7): geen aantal, geen persoon bij een label, niets over weken.
 */
export function KaartSignalen({ signaal }: { readonly signaal: Kaartsignaal | undefined }) {
  if (signaal === undefined) return null;
  return (
    <View style={styles.blok}>
      <View style={styles.rij}>
        {signaal.leden.map((lid, i) => (
          <Avatar key={`${i}-${lid.naam}`} name={lid.naam} url={lid.avatarUrl} size={24} />
        ))}
      </View>
      {signaallabels(signaal).map((label) => (
        <Caption key={label} muted={false}>
          {label}
        </Caption>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { gap: space.blokGap - 6 },
  rij: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
});
