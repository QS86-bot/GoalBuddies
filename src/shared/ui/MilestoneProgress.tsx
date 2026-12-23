import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { t, tAantal } from '../i18n';

import { metDekking, useTheme } from '../theme';

import { mijlpaalProcent } from './metrics';
import { RING, RING_STRAAL, ringVulling } from './ring-vorm';
import { Caption } from './Text';

/**
 * Voortgang naar een doel: een ring met percentage, en ernaast "2 van 3 mijlpalen" (QS8-999).
 *
 * ⚠️ Heet bewust `MilestoneProgress` en niet `ProgressRing`. Domeinregel 10:
 *    score en voortgang zijn twee dingen. Voortgang is mijlpaalgebaseerd en loopt
 *    alleen omhoog; de score kan dalen. Worden die twee in één element gepropt, dan
 *    lijkt het alsof je doel achteruitgaat omdat je één week miste — en dat is
 *    het gevoel dat mensen deze app laat verwijderen.
 *
 *    De naam is de bescherming. Een component die `ProgressRing` heet, krijgt
 *    ooit een puntentotaal gevoerd; deze niet.
 */

interface Props {
  readonly done: number;
  readonly total: number;
}

export function MilestoneProgress({ done, total }: Props) {
  const theme = useTheme();
  const procent = mijlpaalProcent(done, total);
  const vulling = ringVulling(procent);
  const midden = RING.maat / 2;
  const kleur = theme.roles.progress;

  return (
    <View
      style={styles.blok}
      accessibilityRole="progressbar"
      accessibilityLabel={tAantal('mijlpaal.voortgang_label', total, { gehaald: done, totaal: total })}
      accessibilityValue={{ min: 0, max: 100, now: procent }}
      // react-native-web kent `accessibilityValue` niet; zonder deze drie hoort een schermlezer op web geen stand.
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={procent}
    >
      <View style={styles.ring}>
        <Svg
          width={RING.maat}
          height={RING.maat}
          viewBox={`0 0 ${RING.maat} ${RING.maat}`}
          style={StyleSheet.absoluteFill}
          aria-hidden
          importantForAccessibility="no-hide-descendants"
        >
          <Circle cx={midden} cy={midden} r={RING_STRAAL} fill="none" stroke={metDekking(kleur, 0.22)} strokeWidth={RING.dikte} />
          {vulling === null ? null : (
            <Circle
              cx={midden}
              cy={midden}
              r={RING_STRAAL}
              fill="none"
              stroke={kleur}
              strokeWidth={RING.dikte}
              strokeLinecap="round"
              strokeDasharray={vulling}
              transform={`rotate(-90 ${midden} ${midden})`}
            />
          )}
        </Svg>
        <Caption muted={false}>{t('mijlpaal.procent', { procent })}</Caption>
      </View>

      <Caption>{total === 0 ? t('mijlpalen.geen') : tAantal('mijlpalen.voortgang', total, { done, total })}</Caption>
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  ring: { width: RING.maat, height: RING.maat, alignItems: 'center', justifyContent: 'center' },
});
