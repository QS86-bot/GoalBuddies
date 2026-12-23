import type { Optie } from './Choice';
import { Keuzelijst } from './Keuzelijst';

/**
 * Een keuze uit een lange lijst met kopjes ertussen: de doelcategorieën (QS8-224).
 *
 * ⚠️ **Sinds QS8-1018 een uitklaplijst.** De groepen blijven: je zoekt in "Gezondheid" en niet in twaalf losse regels.
 *    Vóór die datum stond alles als knoppen in beeld.
 *
 * ⚠️ **Eén `radiogroup` per groep en niet één voor het geheel.** Een schermlezer kondigt dan "keuze 2 van 4" aan in
 *    plaats van "2 van 12", en dat tweede getal zegt niets.
 */

export interface Keuzegroep<T extends string> {
  readonly sleutel: string;
  readonly label: string;
  readonly opties: readonly Optie<T>[];
}

interface Props<T extends string> {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly groepen: readonly Keuzegroep<T>[];
  readonly waarde: T;
  readonly onKies: (waarde: T) => void;
  readonly disabled?: boolean;
}

export function GegroepeerdeKeuze<T extends string>({
  label,
  hint,
  groepen,
  waarde,
  onKies,
  disabled = false,
}: Props<T>) {
  return <Keuzelijst label={label} hint={hint} groepen={groepen} waarde={waarde} onKies={onKies} disabled={disabled} />;
}
