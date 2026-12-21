import { t } from '@/shared/i18n';
import type { Terug } from '@/shared/ui';

/**
 * De terugknop van Instellingen — QS8-905 (besluit Quinten, 21-12). De lijst gaat terug naar waar je was en,
 * zonder geschiedenis, naar Vandaag. Een onderdeel gaat naar de lijst. Nergens meer een harde Profiel.
 *
 * ⚠️ `vast` hoort alleen bij breed. Breed vervangt een klik de route (`replace`), dus de vorige plek in de
 *    geschiedenis is niet de lijst en terug moet er expliciet heen. Smal is een onderdeel een `push` op de
 *    lijst: `back()` landt daar vanzelf, en een `replace` zou de lijst twee keer op de stapel zetten.
 */
export function instellingenTerug(op: 'lijst' | 'onderdeel', breed = false): Terug {
  if (op === 'lijst') return { naar: '/' };
  if (breed) return { naar: '/instellingen', vast: true };
  return { naar: '/instellingen', label: t('instellingen.titel') };
}
