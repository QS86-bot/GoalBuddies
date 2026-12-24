// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * /prestaties: de tekst begint op elke kaart op dezelfde plek — QS8-1061, punt 13.
 *
 * ⚠️ Alleen een behaalde prestatie heeft een emoji. Zonder vaste kolom stond de tekst van een behaalde kaart een
 *    emoji verder dan die van een open kaart. De belofte: zolang de emoji aan staan heeft élke kaart de kolom, en staan
 *    ze uit, dan geen enkele. Het pictogram staat er in beide gevallen (domeinregel bij de emoji-uitzondering).
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const stand = vi.hoisted(() => ({ emoji: true }));

vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<typeof import('@/modules/auth')>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 }, loading: false, error: null }),
}));
vi.mock('@/modules/goals', async (echt) => {
  const m = await echt<typeof import('@/modules/goals')>();
  // De eerste badge behaald, de rest open: zo staan er kaarten met en zonder emoji onder elkaar.
  return { ...m, fetchBadges: () => Promise.resolve([{ badge: m.BADGES[0], earned_at: '2026-12-01T10:00:00Z' }]) };
});
vi.mock('@/modules/xp', async (echt) => ({
  ...(await echt<typeof import('@/modules/xp')>()),
  haalMijnXp: () => Promise.resolve(null),
}));
vi.mock('@/modules/uiterlijk/react', () => ({
  useUiterlijk: () => ({ voorkeur: { emoji: stand.emoji }, ready: true, opslag: 'rustig', kies: () => undefined }),
}));
vi.mock('@/schermen/prestaties/DeelMetGroep', () => ({ DeelMetGroep: () => null }));

const { Prestatiescherm } = await import('@/schermen/prestaties/Prestatiescherm');
const { BADGES } = await import('@/modules/goals');

// Een kaart is een kind van een prestatielijst; react-native-web zet `accessibilityRole="text"` niet als rol in de DOM.
const rijen = () => [...document.querySelectorAll('[role="list"]')].flatMap((l) => [...l.children]);
const kolommen = () => document.querySelectorAll('[data-testid="prestatie-emojikolom"]');

beforeEach(() => {
  stand.emoji = true;
});
afterEach(ruimAllesOp);

describe('/prestaties: de emojikolom', () => {
  it('staat bij emoji aan op elke kaart, ook op een kaart zonder emoji', async () => {
    const scherm = await renderScherm(Prestatiescherm);
    await scherm.wacht();
    expect(rijen()).toHaveLength(BADGES.length);
    expect(kolommen()).toHaveLength(BADGES.length);
    const metEmoji = [...kolommen()].filter((k) => (k.textContent ?? '') !== '');
    expect(metEmoji).toHaveLength(1);
    const breedtes = new Set([...kolommen()].map((k) => getComputedStyle(k).width));
    expect(breedtes.size).toBe(1);
    expect([...breedtes][0]).not.toBe('');
  });

  it('staat bij emoji uit op geen enkele kaart', async () => {
    stand.emoji = false;
    const scherm = await renderScherm(Prestatiescherm);
    await scherm.wacht();
    expect(rijen()).toHaveLength(BADGES.length);
    expect(kolommen()).toHaveLength(0);
  });
});
