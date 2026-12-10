import { isLosAandeel } from '@/modules/organisaties';
import { t } from '@/shared/i18n';
import { Caption, Card, useAsync } from '@/shared/ui';

/**
 * De melding op het doelscherm bij een aandeel waarvan het teamdoel gearchiveerd is — QS8-880, V2.
 *
 * Het doel blijft van de eigenaar, en de koppeling aan het team is vervallen (0352). De kaart *Gedeeld met* staat er
 * direct onder; daar koppelt de eigenaar het aan een eigen buddygroep.
 *
 * ⚠️ **Geen laad- of foutstaat, en dat is bewust.** Dit is een toelichting bij een kaart die zelf al laadt, geen eigen
 *    inhoud. `isLosAandeel()` geeft bij een fout `false`: dan staat er niets, en dat is de kant die niets belooft.
 *    Een foutzin hier zou een gewoon doel een storing laten tonen over een team waar het nooit bij hoorde.
 */
export function LosAandeel({ goalId }: { readonly goalId: string }) {
  const { data } = useAsync(() => isLosAandeel(goalId), [goalId]);
  if (data !== true) return null;
  return (
    <Card>
      <Caption>{t('teamdoel.los_aandeel')}</Caption>
    </Card>
  );
}
