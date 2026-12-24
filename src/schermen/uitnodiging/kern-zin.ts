import type { Zichtbaarheid } from '@/modules/buddies/schemas';
import { t } from '@/shared/i18n';

/** De ene zin onder de kop, of niets — los, zodat de keuze zonder renderer te toetsen is (QS8-1066, K10). */
export function kernZin(zichtbaarheid: Zichtbaarheid, ruimStandaard: boolean): string | null {
  if (zichtbaarheid === 'open') return t('uitnodiging.kern_open');
  return ruimStandaard ? null : t('uitnodiging.kern_beschermd');
}

