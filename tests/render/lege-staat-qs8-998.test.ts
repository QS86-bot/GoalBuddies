// @vitest-environment jsdom
/**
 * Wat een lege staat laat zien, met en zonder groot rondje — QS8-998.
 *
 * IJKING, met de hand, 22-12-2026:
 *   `symbool={empty.symbool}` uit `AsyncView` → 'geeft het symbool door' rood
 *   `{action ? …}` uit `GroteLegeStaat` → 'houdt titel, uitleg en knop' rood
 *   `styles.groot` uit `Symboolrondje` → 'is 44 groot' rood
 */
import { createElement as h } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

const { AsyncView } = await import('../../src/shared/ui/AsyncView');

afterEach(() => ruimAllesOp());

const actie = vi.fn();
const toon = (symbool?: 'lijst') =>
  renderScherm(() =>
    h(AsyncView<string[]>, {
      loading: false,
      error: null,
      data: [],
      isEmpty: (d) => d.length === 0,
      empty: { symbool, title: 'Je lijst is leeg', body: 'Voeg iets toe.', action: { label: 'Toevoegen', onPress: actie } },
      children: () => null,
    }),
  );
const rondje = () => document.querySelector<HTMLElement>('[data-testid="symboolrondje"]');

it('geeft het symbool door: het rondje is 44 groot en weg voor een schermlezer', async () => {
  await toon('lijst');
  expect(rondje()?.getAttribute('aria-hidden')).toBe('true');
  expect(getComputedStyle(rondje()!).width).toBe('44px');
  expect(getComputedStyle(rondje()!).height).toBe('44px');
});

it('houdt titel, uitleg en knop, en de knop doet het', async () => {
  const scherm = await toon('lijst');
  expect(scherm.tekst()).toContain('Je lijst is leeg');
  expect(scherm.tekst()).toContain('Voeg iets toe.');
  await scherm.klik('Toevoegen');
  expect(actie).toHaveBeenCalledOnce();
});

it('blijft zonder symbool één regel', async () => {
  const scherm = await toon();
  expect(rondje()).toBeNull();
  expect(scherm.tekst()).toContain('Je lijst is leeg. Voeg iets toe.');
});
