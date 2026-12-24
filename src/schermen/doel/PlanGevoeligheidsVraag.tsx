import { t } from '@/shared/i18n';
import { Choice } from '@/shared/ui';

/** Het antwoord op de vraag. `null` is: nog niet beantwoord. */
export type Gevoeligheid = 'ja' | 'nee' | null;

/**
 * Gaat dit doel over gezondheid of een verslaving? — QS8-965.
 *
 * ⚠️ **Nooit een voorselectie.** Zonder antwoord is het antwoord `null`, en de aanroeper hoort dat als "nog niet
 *    gevraagd" te lezen en nooit als nee.
 *
 * ⚠️ Een eigen component naast `GevoeligheidsVraag` (QS8-955): hier bestaat het doel nog niet, dus is er niets om het antwoord
 *    bij te bewaren. Het gaat alleen met de job mee.
 *
 * ⚠️ Sinds QS8-1007 vraagt `/doel/plan` met `GevoeligKeuzeVeld` (drie keuzes, bewaard bij het doel). Dit component
 *    blijft voor het voorstel van een to-do (QS8-902) en het meenemen van een proefplan (QS8-952): daar is het
 *    antwoord ja of nee en gaat het met de job of het verzoek mee (batch M).
 */
export function PlanGevoeligheidsVraag({
  waarde,
  onKies,
  disabled = false,
  vraag = t('gevoelig.vraag'),
  uitleg = t('gevoelig.uitleg'),
}: {
  readonly waarde: Gevoeligheid;
  readonly onKies: (antwoord: 'ja' | 'nee') => void;
  readonly disabled?: boolean;
  /** Voor een tekst die geen doel is, zoals een to-do (QS8-902). Zonder: de vraag over een doel. */
  readonly vraag?: string;
  readonly uitleg?: string;
}) {
  return (
    <Choice<'ja' | 'nee' | ''>
      label={vraag}
      hint={uitleg}
      opties={[
        { waarde: 'ja', label: t('gevoelig.ja') },
        { waarde: 'nee', label: t('gevoelig.nee') },
      ]}
      waarde={waarde ?? ''}
      onKies={(antwoord) => {
        if (antwoord !== '') onKies(antwoord);
      }}
      disabled={disabled}
    />
  );
}
