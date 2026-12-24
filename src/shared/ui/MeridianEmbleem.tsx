import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '../theme';
import { heldVlak } from '../theme/heldenbord';

/**
 * Het embleem van Meridian, het kompas — QS8-1063. De vorm komt uit `docs/helden-codex.html`.
 *
 * ⚠️ Een heldenoppervlak en dus het heldenpalet (QS8-470): `primair` tint de badge, `accent` tekent. Is het accent op
 *    een uiterlijk onleesbaar, dan geeft `heldVlak()` een neutraal vlak als grond.
 *
 * ⚠️ Versiering: de naam staat als tekst ernaast, dus een schermlezer slaat de tekening over.
 */
export function MeridianEmbleem({ grootte = 72 }: { readonly grootte?: number }) {
  const theme = useTheme();
  const vlak = heldVlak(theme.helden, 'meridian', theme.colors);
  const { primair, accent } = vlak.kleuren;

  return (
    <View testID="embleem-meridian" aria-hidden importantForAccessibility="no-hide-descendants">
      <Svg width={grootte} height={grootte} viewBox="0 0 24 24">
        <Circle
          cx={12}
          cy={12}
          r={11}
          fill={vlak.soort === 'bord' ? vlak.vlak : primair}
          fillOpacity={vlak.soort === 'bord' ? 1 : 0.2}
        />
        <Circle cx={12} cy={12} r={7.4} fill="none" stroke={accent} strokeWidth={1.4} />
        <Path
          d="M12 6.2V7.6M12 16.4V17.8M6.2 12H7.6M16.4 12H17.8"
          stroke={accent}
          strokeWidth={1.4}
          strokeLinecap="round"
        />
        <Path d="M14.6 9.4L12.9 12.9L9.4 14.6L11.1 11.1Z" fill={accent} />
      </Svg>
    </View>
  );
}
