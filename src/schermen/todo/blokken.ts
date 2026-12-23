import { verschuifbaar, type Taak } from '@/modules/todos';
import { t } from '@/shared/i18n';

/** Met datum, zonder datum, klaar. Lege groepen vallen weg; de volgorde binnen een groep is die van de server. */
export function inBlokken(rijen: readonly Taak[]): { readonly kop: string; readonly taken: readonly Taak[] }[] {
  return [
    { kop: t('lijst.groep_datum'), taken: rijen.filter((x) => x.done_at === null && x.afhandeldatum !== null) },
    { kop: t('lijst.groep_zonder'), taken: rijen.filter(verschuifbaar) },
    { kop: t('lijst.groep_klaar'), taken: rijen.filter((x) => x.done_at !== null) },
  ].filter((b) => b.taken.length > 0);
}
