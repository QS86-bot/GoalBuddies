import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { radius, type Heldpalet } from '../theme';

import { HELDEMBLEMEN } from './heldembleem-vorm';

/**
 * Het embleem van een held: zijn symbool in een ring — QS8-1062.
 *
 * ⚠️ **Alleen voor een heldenoppervlak** (CLAUDE.md, de benoemde uitzondering van QS8-470). De kleuren komen van de
 *    aanroeper uit het heldenpalet: `ring` is de `primair` (vulling), `lijn` de `accent` (voorgrond).
 * ⚠️ Versiering: de naam van de held staat ernaast als tekst, dus een schermlezer slaat dit over.
 */
export function HeldEmbleem({
  held,
  lijn,
  ring,
  vlak,
}: {
  readonly held: keyof Heldpalet;
  readonly lijn: string;
  readonly ring: string;
  readonly vlak?: string | undefined;
}) {
  return (
    <View
      style={{ width: 48, height: 48, borderRadius: radius.pill, borderWidth: 2, borderColor: ring, backgroundColor: vlak, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={32} height={32} viewBox="0 0 24 24" aria-hidden importantForAccessibility="no-hide-descendants">
        {HELDEMBLEMEN[held].map((deel) => (
          <Path
            key={deel.d}
            d={deel.d}
            fill={deel.vul ? lijn : 'none'}
            stroke={deel.vul ? 'none' : lijn}
            strokeWidth={1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    </View>
  );
}
