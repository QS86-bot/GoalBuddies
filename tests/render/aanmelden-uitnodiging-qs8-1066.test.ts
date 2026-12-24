// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Wie via een uitnodiging een account maakt, ziet bij welke groep hij zo binnen is — QS8-1066, K10.
 *
 * ⚠️ De naad: de bewaarde code (`openstaandeUitnodiging()`) en de naam uit `invite_preview()` (`fetchUitnodiging()`),
 *    tot op het echte aanmeldscherm. De naam komt nooit uit de link.
 *
 * IJKING — met de hand, 24-12-2026: `useGroepVanUitnodiging()` geeft altijd `null` -> rood: 'noemt de groep'.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/env', async (orig) => ({ ...(await orig<object>()), clientEnv: () => ({ oauthGoogle: '' }) }));

const db = vi.hoisted(() => ({ code: null as string | null, naam: 'Woensdagclub' }));
vi.mock('@/modules/buddies', async (echt) => ({
  ...(await echt<object>()),
  openstaandeUitnodiging: async () => (db.code === null ? null : { code: db.code, wie: null }),
  fetchUitnodiging: async () => ({ group_name: db.naam }),
}));

const { default: Aanmelden } = await import('../../app/aanmelden');
afterEach(() => ruimAllesOp());

describe('aanmelden na een uitnodiging (QS8-1066, K10)', () => {
  it('noemt de groep waar je zo in zit', async () => {
    db.code = 'ABCD1234';
    const s = await renderScherm(Aanmelden);
    await s.wacht();
    await s.wacht();
    expect(s.tekst()).toContain(t('aanmelden.nog_een_stap', { groep: 'Woensdagclub' }));
  });

  it('zonder uitnodiging de gewone tekst', async () => {
    db.code = null;
    const s = await renderScherm(Aanmelden);
    await s.wacht();
    expect(s.tekst()).not.toContain(t('aanmelden.nog_een_stap', { groep: 'Woensdagclub' }));
    expect(s.tekst()).toContain(t('aanmelden.positionering'));
  });
});
