// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { STANDAARD_VOORKEUR } from '@/modules/uiterlijk/voorkeur';
import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De stijltegels van de onboarding en het scherm Uiterlijk — K17 (QS8-1063).
 *
 * ⚠️ Getoetst wordt wat in de DOM staat: welke tegel gekozen heet (`aria-checked`), dat hij dat ook zonder
 *    kleur toont (het vinkje) en wat een tik doorgeeft.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const stand = vi.hoisted(() => ({ ready: true, kies: vi.fn() }));
vi.mock('@/modules/uiterlijk/react', () => ({
  useUiterlijk: () => ({ voorkeur: STANDAARD_VOORKEUR, ready: stand.ready, opslag: 'rustig', kies: stand.kies }),
}));

const { Stijltegels } = await import('@/schermen/uiterlijk/Stijltegels');

const toon = () => renderScherm(() => createElement(Stijltegels));
const tegels = () => [...document.querySelectorAll<HTMLElement>('[role="radio"]')];

afterEach(() => {
  stand.ready = true;
  stand.kies.mockReset();
  ruimAllesOp();
});

describe('Stijltegels', () => {
  it('toont Rustig, Klassiek en Kleurrijk, met Klassiek voorgeselecteerd en een vinkje erbij', async () => {
    await toon();
    expect(tegels().map((e) => e.getAttribute('aria-label'))).toEqual([
      t('uiterlijk.stijl_a'),
      t('uiterlijk.stijl_b'),
      t('uiterlijk.stijl_c'),
    ]);
    expect(tegels().map((e) => e.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
    expect(document.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe(t('uiterlijk.stijl_kop'));
  });

  it('een tik op Rustig kiest stijl a', async () => {
    await toon();
    await act(async () => tegels()[0]!.click());
    expect(stand.kies).toHaveBeenCalledWith({ stijl: 'a' });
  });

  it('toont niets te kiezen zolang de voorkeur nog niet gelezen is', async () => {
    stand.ready = false;
    const scherm = await toon();
    expect(tegels()).toEqual([]);
    expect(scherm.tekst()).toContain(t('uiterlijk.laden'));
  });
});
