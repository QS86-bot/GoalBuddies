import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Caption, Kopregel, Pictogramknop, Sectiekop } from '@/shared/ui';

/** Eén van de drie vaste zones van Vandaag, met zijn kop — QS8-1062 (K03). */
export function Zone({ kop, children }: { readonly kop: string; readonly children: ReactNode }) {
  return (
    <View style={styles.zone}>
      <Sectiekop>{kop}</Sectiekop>
      {children}
    </View>
  );
}

/**
 * De zone Meer: begint dicht — QS8-1062 (K03).
 *
 * ⚠️ `leeg` komt van de aanroeper: de blokken zelf renderen niets als er niets is, en een knop die niets opent
 *    zonder een woord erbij leest als kapot.
 */
export function MeerZone({ leeg, children }: { readonly leeg: boolean; readonly children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.zone}>
      <Kopregel
        acties={
          <Pictogramknop
            glyph={open ? 'chevron-up' : 'chevron-down'}
            accessibilityLabel={open ? t('vandaag.meer_dicht') : t('vandaag.meer_open')}
            uitgeklapt={open}
            onPress={() => setOpen((was) => !was)}
          />
        }
      >
        <Sectiekop>{t('vandaag.zone_meer')}</Sectiekop>
      </Kopregel>
      {open ? children : null}
      {open && leeg ? <Caption>{t('vandaag.meer_leeg')}</Caption> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  zone: { gap: space.blokGap + 3 },
});
