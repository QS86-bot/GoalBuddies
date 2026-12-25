import { LIJNDIKTE, LIJNSET, type Lijnnaam } from './lijnset';

interface Props {
  readonly naam: Lijnnaam;
  readonly size: number;
  readonly color: string;
}

/**
 * Een pictogram uit de ene lijnset (QS8-1064, K53). Altijd versiering: wat het betekent, staat in een label of in de
 * tekst ernaast, dus het is weg voor een schermlezer.
 */
export function Lijnpictogram({ naam, size, color }: Props) {
  const Teken = LIJNSET[naam];
  return (
    <Teken
      size={size}
      color={color}
      strokeWidth={LIJNDIKTE}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
