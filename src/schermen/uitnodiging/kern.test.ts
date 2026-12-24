import { describe, expect, it } from 'vitest';

import { t } from '@/shared/i18n';

import { kernZin } from './kern-zin';

/**
 * De ene zin onder "Doe mee met {groep}" — QS8-1066, K10.
 *
 * IJKING — met de hand, 24-12-2026: `ruimStandaard` negeren -> rood: 'bij een ruime standaard'.
 */
describe('kernZin', () => {
  it('open: de anderen zien ook welke weken niet lukten, ook bij een ruime standaard', () => {
    expect(kernZin('open', false)).toBe(t('uitnodiging.kern_open'));
    expect(kernZin('open', true)).toBe(t('uitnodiging.kern_open'));
  });

  it('beschermd: niemand ziet een gemiste week', () => {
    expect(kernZin('beschermd', false)).toBe(t('uitnodiging.kern_beschermd'));
  });

  it('bij een ruime standaard geen beschermde zin: daar ziet de groep na een gemiste week "Weekpas"', () => {
    expect(kernZin('beschermd', true)).toBeNull();
  });
});
