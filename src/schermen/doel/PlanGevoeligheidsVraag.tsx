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
 * ⚠️ Een eigen component naast `GevoeligheidsVraag` (QS8-955): hier bestaat het doel nog niet. Het antwoord gaat mee met de
 *    job, en `pasPlanToe()` bewaart het bij het doel zodra dat er is (QS8-1007).
 */
export function PlanGevoeligheidsVraag({
  waarde,
  onKies,
  disabled = false,
}: {
  readonly waarde: Gevoeligheid;
  readonly onKies: (antwoord: 'ja' | 'nee') => void;
  readonly disabled?: boolean;
}) {
  return (
    <Choice<'ja' | 'nee' | ''>
      label={t('gevoelig.vraag')}
      hint={t('plan.gevoelig_uitleg')}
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
