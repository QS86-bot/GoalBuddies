// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routePad, router, ruimAllesOp } from './scherm';

/**
 * De uitleg is één scherm met Meridian als gids — QS8-1063, K15 en V2.
 *
 * IJKING — met de hand, 24-12-2026: de bestemming op `/` of een tweede knop erbij → 'heeft precies één knop' rood;
 * `<MeridianEmbleem />` weg → 'toont Meridian met zijn embleem' rood.
 */
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));

async function scherm() {
  // Op het eigen pad staat er geen menu; anders tellen zijn knoppen mee.
  routePad.pad = '/onboarding/uitleg';
  const { default: Uitleg } = await import('../../app/onboarding/uitleg');
  return renderScherm(Uitleg);
}

afterEach(ruimAllesOp);

describe('het uitlegscherm', () => {
  it('heeft precies één knop, en die gaat naar het profiel', async () => {
    const s = await scherm();
    expect(s.knoppen()).toEqual([t('onboarding.verder')]);
    await s.klik(t('onboarding.verder'));
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/onboarding/profiel');
  });

  it('toont Meridian met zijn embleem', async () => {
    const s = await scherm();
    expect(s.tekst()).toContain(t('held.meridian.naam'));
    expect(document.querySelector('[data-testid="embleem-meridian"]')).not.toBeNull();
  });

  it('zegt de twee zinnen over het ene doel en de week', async () => {
    const s = await scherm();
    expect(s.tekst()).toContain(t('onboarding.uitleg.doel'));
    expect(s.tekst()).toContain(t('onboarding.uitleg.week'));
  });
});
