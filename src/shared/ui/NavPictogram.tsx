import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { NAV_PICTOGRAMMEN, type NavPictogramNaam } from './navpictogrammen';

const MAAT = 22;

interface Props {
  readonly naam: NavPictogramNaam;
  readonly kleur: string;
}

/**
 * Het pictogram van een tab — K01, QS8-1062.
 *
 * ⚠️ **Alleen versiering:** het label ernaast of eronder is de naam, dus het is weg voor een schermlezer.
 */
export function NavPictogram({ naam, kleur }: Props) {
  return (
    <View testID={`navpictogram-${naam}`} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={MAAT} height={MAAT} viewBox="0 0 24 24">
        <Path
          d={NAV_PICTOGRAMMEN[naam]}
          fill="none"
          stroke={kleur}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
