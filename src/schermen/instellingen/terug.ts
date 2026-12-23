import { t } from '@/shared/i18n';
import type { Terug } from '@/shared/ui';

/**
 * De terugknop van Instellingen — QS8-905 (besluit Quinten, 21-12), herzien in QS8-1038.
 *
 * Met geschiedenis gaat terug altijd naar waar je was (`kiesTerug`); dit bepaalt alleen waarheen zonder
 * geschiedenis. De lijst valt terug op Vandaag. Een onderdeel valt terug op Profiel, want daar staat de lijst sinds
 * QS8-1038 (besluit Quinten 23-12-2026); `/instellingen` zou dezelfde lijst nog eens tonen.
 *
 * ⚠️ **Niet meer `vast` op breed scherm.** Tot QS8-1038 kwam je breed binnen op `/instellingen`, en een klik
 *    vervangt de route, dus de vorige plek in de geschiedenis was niet de lijst. Nu kom je binnen vanaf Profiel met
 *    een `push`, en vervangt een klik daarna alleen het onderdeel: `back()` landt dus vanzelf op Profiel. `vast`
 *    zou Profiel een tweede keer op de stapel zetten.
 */
export function instellingenTerug(op: 'lijst' | 'onderdeel'): Terug {
  if (op === 'lijst') return { naar: '/' };
  return { naar: '/profiel', label: t('profiel.titel') };
}
