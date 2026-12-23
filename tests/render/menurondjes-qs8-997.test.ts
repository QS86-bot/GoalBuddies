// @vitest-environment jsdom
/**
 * De belofte van QS8-997: elke bestemming van het menu draagt een rondje, en dat verandert niets aan hoe hij heet.
 *
 * ⚠️ Gemeten aan het DOM en over `MENU_BESTEMMINGEN`: een nieuwe bestemming zonder symbool is hier rood.
 *
 * IJKING, met de hand, 22-12-2026:
 *   de rij 'tab.lijst' uit `MENUSYMBOLEN` → 'draagt bij elke bestemming' rood
 *   `<Menurondje>` uit `MenuKop` → 'toont in de dichte kop' rood
 */
import { act, createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routePad, ruimAllesOp } from './scherm';

vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { Taakbalk } = await import('@/shared/ui');
const { MENU_BESTEMMINGEN } = await import('@/shared/ui/tabbladen');

const toon = async (pad: string) => {
  routePad.pad = pad;
  await renderScherm(() => createElement(UiterlijkProvider, null, createElement(Taakbalk)));
};
const kop = () => document.querySelector<HTMLElement>('button[aria-expanded]')!;
const rondjes = (e: Element) => [...e.querySelectorAll('[data-testid="symboolrondje"]')];

afterEach(() => ruimAllesOp());

it('draagt bij elke bestemming precies één rondje, onzichtbaar voor een schermlezer', async () => {
  await toon('/');
  await act(async () => kop().click());
  const links = [...document.querySelectorAll<HTMLElement>('a, [role="link"]')];
  expect(links.map((e) => e.textContent)).toEqual(MENU_BESTEMMINGEN.map((b) => t(b.sleutel)));
  for (const link of links) {
    expect(rondjes(link), link.textContent ?? '').toHaveLength(1);
    expect(rondjes(link)[0]!.getAttribute('aria-hidden')).toBe('true');
  }
});

it('toont in de dichte kop het rondje van de huidige pagina', async () => {
  await toon('/groep');
  expect(kop().getAttribute('aria-expanded')).toBe('false');
  expect(rondjes(kop())).toHaveLength(1);
});

it('toont geen rondje op een pagina die bij geen bestemming hoort', async () => {
  await toon('/beoordelen');
  expect(kop().textContent).toBe(t('tab.navigatie'));
  expect(rondjes(kop())).toHaveLength(0);
});
