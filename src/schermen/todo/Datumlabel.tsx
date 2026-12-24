import { afhandellabel, type Taak } from '@/modules/todos';
import { opmaaktaal, t } from '@/shared/i18n';
import { toonKlokDatum, type TimeZone } from '@/shared/time';
import { Caption } from '@/shared/ui';

/**
 * Het datumlabel van een to-do — QS8-908.
 *
 * Alleen de eigenaar ziet dit: de datum gaat nooit naar de groep (domeinregel 7).
 * Zonder tijdzone staat er niets, want een datum in de verkeerde zone is erger
 * dan even geen datum.
 */
export function Datumlabel({ taak, tz }: { readonly taak: Taak; readonly tz: TimeZone | null }) {
  const label = afhandellabel(taak, tz);
  if (label === null) return null;

  switch (label.soort) {
    case 'klaar':
      return tz === null ? null : (
        <Caption>{t('lijst.datum_klaar', { datum: toonKlokDatum(label.moment, tz, opmaaktaal()) })}</Caption>
      );
    case 'te_laat':
      return <Caption danger>{t('lijst.datum_te_laat')}</Caption>;
    case 'vandaag':
    case 'morgen':
      return <Caption waarschuwing>{t(`lijst.datum_${label.soort}`)}</Caption>;
    default:
      return <Caption waarschuwing={label.waarschuwing}>{t('lijst.datum_over', { n: label.dagen })}</Caption>;
  }
}
