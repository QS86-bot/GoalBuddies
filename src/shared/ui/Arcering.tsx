import Svg, { Line } from 'react-native-svg';

import { arcering } from '../theme';

import { arceerlijnen } from './arcering-vorm';

/**
 * Diagonale arcering in een vierkant — QS8-936: de tegel van een beschermde week.
 *
 * ⚠️ Hoek, dikte en tussenruimte komen uit het token `arcering` en de kleur uit de rol `beschermd`
 *    (de aanroeper geeft hem mee); een scherm kiest geen eigen waarden. Het component is bewust niet
 *    `accessible`: het label staat op de cel eromheen, want een schermlezer ziet geen lijnen.
 *
 * ⚠️ SVG en geen `repeating-linear-gradient`: die bestaat alleen op web, en dit moet ook native renderen.
 */
interface Props {
  readonly maat: number;
  readonly kleur: string;
}

export function Arcering({ maat, kleur }: Props) {
  return (
    <Svg width={maat} height={maat} viewBox={`0 0 ${maat} ${maat}`} accessibilityElementsHidden importantForAccessibility="no">
      {arceerlijnen(maat, arcering.tussenruimte).map((l) => (
        <Line key={`${l.x1}-${l.y1}`} {...l} stroke={kleur} strokeWidth={arcering.lijndikte} />
      ))}
    </Svg>
  );
}
