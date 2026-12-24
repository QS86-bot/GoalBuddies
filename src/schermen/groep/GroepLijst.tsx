import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Foutbundel } from '@/shared/ui';

/**
 * De blokken van het groepsscherm met hun ene foutmelding — K28 (QS8-1072), zoals op Vandaag.
 *
 * ⚠️ Binnen de `AsyncView` van het scherm en niet eromheen: mislukt de groep zelf, dan is "een deel" onwaar.
 */
export function GroepLijst({ children }: { readonly children: ReactNode }) {
  return (
    <View style={styles.lijst}>
      <Foutbundel zin={t('groepdetail.deel_mislukt')}>{children}</Foutbundel>
    </View>
  );
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
});
