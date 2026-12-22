import { Platform, StyleSheet, View } from 'react-native';

import { t } from '../i18n';

import { radius, useTheme } from '../theme';

import { useReducedMotion } from './a11y';
import { bewegingsStijl } from './beweging';
import { milestoneProgress } from './metrics';
import { Ring } from './prototype995';
import { Caption } from './Text';

/**
 * Voortgang naar een doel.
 *
 * ⚠️ Heet bewust `MilestoneProgress` en niet `ProgressBar`. Domeinregel 10:
 *    score en voortgang zijn twee dingen. Voortgang is mijlpaalgebaseerd en loopt
 *    alleen omhoog; de score kan dalen. Worden die twee in één balk gepropt, dan
 *    lijkt het alsof je doel achteruitgaat omdat je één week miste — en dat is
 *    het gevoel dat mensen deze app laat verwijderen.
 *
 *    De naam is de bescherming. Een component die `ProgressBar` heet, krijgt
 *    ooit een puntentotaal gevoerd; deze niet.
 */

interface Props {
  readonly done: number;
  readonly total: number;
  /** Laat het aantal erbij zien. Uit in compacte lijsten. */
  readonly showCount?: boolean;
}

export function MilestoneProgress({ done, total, showCount = true }: Props) {
  const theme = useTheme();
  const reduced = useReducedMotion();

  const deel = milestoneProgress(done, total);
  const percentage = Math.round(deel * 100);

  void reduced; void theme; void percentage; void bewegingsStijl; void Platform; void radius;
  return (
    <View style={styles.blok}>
      <Ring deel={deel} label={t('mijlpaal.voortgang_label', { gehaald: done, totaal: total })} />
      {showCount ? <Caption>{total === 0 ? t('mijlpalen.geen') : t('mijlpalen.voortgang', { done, total })}</Caption> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  spoor: { height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  vulling: { height: '100%', borderRadius: radius.pill },
});
