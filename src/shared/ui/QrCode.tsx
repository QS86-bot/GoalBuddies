import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

import { maakQr } from '../qr';

/** Stille zone rondom de code, in modules. De QR-norm vraagt er vier; minder scant op sommige camera's niet. */
export const QR_STILLE_ZONE = 4;

interface Props {
  readonly tekst: string;
  readonly grootte: number;
  readonly voorgrond: string;
  readonly achtergrond: string;
  readonly label: string;
}

/**
 * Een QR-code als vector — QS8-931. Eén `Path` voor alle donkere modules, dus ook een code van versie 10 blijft licht.
 * Past de tekst niet in een code, dan komt er niets: een afgekapte link is erger dan geen link.
 */
export function QrCode({ tekst, grootte, voorgrond, achtergrond, label }: Props) {
  const matrix = useMemo(() => maakQr(tekst), [tekst]);
  if (matrix === null) return null;
  const n = matrix.length + 2 * QR_STILLE_ZONE;
  const pad = matrix
    .flatMap((rij, y) => rij.map((donker, x) => (donker ? `M${x + QR_STILLE_ZONE} ${y + QR_STILLE_ZONE}h1v1h-1z` : '')))
    .join('');
  return (
    <Svg width={grootte} height={grootte} viewBox={`0 0 ${n} ${n}`} accessibilityLabel={label} accessibilityRole="image">
      <Rect x={0} y={0} width={n} height={n} fill={achtergrond} />
      <Path d={pad} fill={voorgrond} />
    </Svg>
  );
}
