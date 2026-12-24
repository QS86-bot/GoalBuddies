// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, router, ruimAllesOp } from './scherm';

/**
 * De laatste uitlegstap heeft geen "Overslaan" meer — QS8-1061, punt 12.
 *
 * ⚠️ Daar deed hij precies wat "Aan de slag" doet (`router.replace('/onboarding/profiel')`). Op stap 1 tot en met 3
 *    blijft hij staan, en dan slaat hij ook echt iets over.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const knop = (label: string) =>
  [...document.querySelectorAll('[role="button"]')].find((e) => (e.textContent ?? '').trim() === label);

afterEach(ruimAllesOp);

describe('onboarding: Overslaan alleen waar er iets over te slaan is', () => {
  it('staat op stap 1 tot en met 3, en niet op de laatste', async () => {
    const { default: Uitleg } = await import('../../app/onboarding/uitleg');
    await renderScherm(Uitleg);

    for (let stap = 1; stap <= 3; stap += 1) {
      expect(knop(t('onboarding.overslaan')), `stap ${stap}`).toBeDefined();
      expect(knop(t('onboarding.aan_de_slag')), `stap ${stap}`).toBeUndefined();
      await act(async () => (knop(t('onboarding.verder')) as HTMLElement).click());
    }

    expect(knop(t('onboarding.aan_de_slag'))).toBeDefined();
    expect(knop(t('onboarding.overslaan'))).toBeUndefined();

    await act(async () => (knop(t('onboarding.aan_de_slag')) as HTMLElement).click());
    expect(router.replace).toHaveBeenCalledWith('/onboarding/profiel');
  });
});
