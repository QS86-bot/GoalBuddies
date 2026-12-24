// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, router, ruimAllesOp } from './scherm';

/**
 * Het welkomstscherm vóór /aanmelden (K06, QS8-1063): de twee knoppen komen aan.
 *
 * IJKING — met de hand, 24-12-2026: `router.push('/proefplan')` in `app/welkom.tsx`
 * naar `/aanmelden` → rood op de eerste toets.
 */
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));

async function scherm() {
  const { default: Welkom } = await import('../../app/welkom');
  return renderScherm(Welkom);
}

afterEach(() => {
  ruimAllesOp();
  router.push.mockClear();
});

describe('het welkomstscherm', () => {
  it('begint bij de proeftool', async () => {
    const s = await scherm();
    await s.klik(t('welkom.begin'));
    expect(router.push).toHaveBeenCalledWith('/proefplan');
  });

  it('en wie al een account heeft, gaat naar aanmelden', async () => {
    const s = await scherm();
    await s.klik(t('aanmelden.heb_al_account'));
    expect(router.push).toHaveBeenCalledWith('/aanmelden');
  });
});
