// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import { nl } from '@/shared/i18n/nl';

import { renderScherm, router, ruimAllesOp } from './scherm';

/**
 * De lijst op Profiel — QS8-1038 en QS8-1039, besluit Quinten 23-12-2026 (indeling A).
 *
 * ⚠️ **De belofte is gemeten aan het DOM**: acht rijen in de besloten volgorde, elk met een symboolrondje, de
 *    titel, de hintregel en een pijl, en een tik opent `/instellingen/<id>`. Het rondje en de pijl zijn decoratie
 *    en dus verborgen voor een schermlezer; de naam van de rij is de titel.
 *
 * IJKING — met de hand, 23-12-2026, een mutatie per grendel:
 *   a  'voortgang' en 'uiterlijk' omwisselen in ONDERDELEN -> rood: 'volgorde', 'symbolen'
 *   b  `<Symboolrondje …/>` uit `Lijstrij` -> rood: 'rondje en pijl'
 *   c  `router.push` in `Lijst` naar `/profiel/${o.id}` -> rood: 'opent het adres'
 *   d  smal weer één `View` met alle rijen in plaats van een `Card` per rij -> rood: 'losse kaarten'
 *   e  `losseLijst` zonder `gap` -> rood: 'losse kaarten' (ruimte tussen)
 */
vi.hoisted(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
});
// Dezelfde afscherming als `instellingenpanelen.test.ts`: de lijst woont in hetzelfde bestand als de panelen.
vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<object>()),
  clientEnv: () => ({ vapidPublicKey: undefined }),
}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
vi.mock('@/modules/auth/useAvatarKeuze', () => ({
  useAvatarKeuze: () => ({ bezig: false, fout: null, kies: async () => {}, weghalen: async () => {} }),
}));
vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useProfiel: () => ({ profiel: undefined, loading: true, error: null, zetProfiel: () => {}, herlaad: () => {} }),
}));
vi.mock('@/modules/buddies', async (orig) => ({ ...(await orig<object>()) }));
vi.mock('@/modules/completions', async (orig) => ({ ...(await orig<object>()) }));
vi.mock('@/modules/organisaties', async (orig) => ({ ...(await orig<object>()) }));

const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { Onderdelenlijst } = await import('@/schermen/instellingen/Instellingenscherm');
const { ONDERDELEN } = await import('@/schermen/instellingen/onderdelen');

/** Het besluit, letterlijk: volgorde, titel en symbool. */
const BESLUIT = [
  ['over-jou', 'Over jou', 'account-outline'],
  ['voortgang', 'Je voortgang', 'medal-outline'],
  ['uiterlijk', 'Uiterlijk', 'palette-outline'],
  ['voorkeuren', 'Taal en tijd', 'calendar-blank-outline'],
  ['meldingen', 'Meldingen en herinneringen', 'bell-outline'],
  ['privacy', 'Privacy en groepen', 'account-group-outline'],
  ['installeren', 'App installeren', 'cellphone-arrow-down'],
  ['account', 'Account', 'cog-outline'],
] as const;

const toon = () => renderScherm(() => createElement(UiterlijkProvider, null, createElement(Onderdelenlijst)));
const rijen = () => [...document.querySelectorAll<HTMLElement>('[role="button"], button')];

afterEach(() => ruimAllesOp());

describe('Profiel: de lijst met onderdelen (QS8-1038)', () => {
  it('volgorde: acht rijen in de besloten volgorde, met de titel als naam', async () => {
    await toon();
    expect(rijen().map((r) => r.getAttribute('aria-label'))).toEqual(BESLUIT.map(([, titel]) => titel));
  });

  it('symbolen: elk onderdeel draagt het besloten MDI-symbool', () => {
    expect(ONDERDELEN.map((o) => [o.id, nl[o.titel], o.glyph])).toEqual(BESLUIT.map((r) => [...r]));
  });

  it('rondje en pijl: elke rij heeft een verborgen symboolrondje en de hintregel', async () => {
    await toon();
    for (const [i, rij] of rijen().entries()) {
      const rondje = rij.querySelector('[data-testid="symboolrondje"]');
      expect(rondje, BESLUIT[i]![1]).not.toBeNull();
      expect(rondje?.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(rij.textContent).toContain(t(ONDERDELEN[i]!.uitleg));
    }
  });

  it.each(BESLUIT.map(([id]) => id))('opent het adres: %s', async (id) => {
    await toon();
    const rij = rijen()[BESLUIT.findIndex(([b]) => b === id)]!;
    await act(async () => rij.click());
    expect(router.push).toHaveBeenCalledWith(`/instellingen/${id}`);
  });

  // Verzoek Quinten 23-12-2026 op #1061: de blokken mogen niet tegen elkaar aan zitten, net als elders in de app.
  it('losse kaarten: elke rij is een eigen kaart met rand en hoek, met ruimte tussen de kaarten', async () => {
    await toon();
    const kaarten = rijen().map((r) => r.parentElement!);
    expect(new Set(kaarten).size, 'elke rij een eigen kaart').toBe(BESLUIT.length);
    for (const [i, kaart] of kaarten.entries()) {
      const stijl = getComputedStyle(kaart);
      expect(kaart.querySelectorAll('[role="button"], button'), BESLUIT[i]![1]).toHaveLength(1);
      expect(parseFloat(stijl.borderTopWidth), `rand ${BESLUIT[i]![1]}`).toBeGreaterThan(0);
      expect(parseFloat(stijl.borderTopLeftRadius), `hoek ${BESLUIT[i]![1]}`).toBeGreaterThan(0);
    }
    const lijst = kaarten[0]!.parentElement!;
    expect(kaarten.every((k) => k.parentElement === lijst)).toBe(true);
    expect(parseFloat(getComputedStyle(lijst).rowGap || getComputedStyle(lijst).gap), 'ruimte tussen').toBeGreaterThan(0);
  });
});
