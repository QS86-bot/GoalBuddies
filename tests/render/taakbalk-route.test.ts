// @vitest-environment jsdom
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { act, createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import { MENU_BESTEMMINGEN } from '@/shared/ui/tabbladen';

import { renderScherm, routePad, ruimAllesOp } from './scherm';

/**
 * De naad tussen route en menu: wat licht er op, in welke volgorde, en waar gaat de knop heen — QS8-899.
 *
 * ⚠️ **De belofte is gemeten aan het DOM**: router-pad -> `tabbladen.ts` -> `Taakbalk` -> `aria-current`.
 *    `schermingang:controle` bewijst hier niets (zie `tests/beloftes/menu-instellingen.test.ts`).
 *
 * IJKING — met de hand, 14-12-2026:
 *   a  `INSTELLINGEN_ITEM` uit `MENU_BESTEMMINGEN` halen -> rood: 'volgorde', 'licht op'
 *   d  `Taakbalk` weer over `TABBLADEN` laten lopen -> rood: 'volgorde', 'licht op' (AC1 blijft groen)
 *   f  `usePathname` in het harnas vast op '/' -> rood: 'licht op'
 *   g  (QS8-1037, 23-12-2026) een `<Text accessibilityRole="header">Dagelijks</Text>` terug boven de items in
 *      `Taakbalk` -> rood: 'geen groepskop'
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { Taakbalk } = await import('@/shared/ui');
const { ONDERDEEL_IDS } = await import('@/schermen/instellingen/onderdelen');

const toon = (pad: string) => {
  routePad.pad = pad;
  return renderScherm(() => createElement(UiterlijkProvider, null, createElement(Taakbalk)));
};
const opendMenu = async () => {
  const kop = document.querySelector<HTMLElement>('button[aria-expanded]');
  if (kop?.getAttribute('aria-expanded') === 'false') await act(async () => kop.click());
};
const links = () => [...document.querySelectorAll<HTMLElement>('a, [role="link"]')];
const actieveLabels = () =>
  links()
    .filter((e) => e.getAttribute('aria-current') === 'page')
    .map((e) => e.textContent);
const volgorde = () => links().map((e) => e.textContent);

afterEach(() => ruimAllesOp());

describe('Taakbalk: wat licht er op', () => {
  it.each(ONDERDEEL_IDS)('op /instellingen/%s licht alleen Instellingen op', async (id) => {
    await toon(`/instellingen/${id}`);
    await opendMenu();
    expect(actieveLabels()).toEqual([t('tab.instellingen')]);
    const profiel = links().find((e) => e.textContent === t('tab.profiel'));
    expect(profiel?.getAttribute('aria-current')).toBeNull();
  });

  it('op /instellingen zelf ook', async () => {
    await toon('/instellingen');
    await opendMenu();
    expect(actieveLabels()).toEqual([t('tab.instellingen')]);
  });

  it('op /profiel licht Profiel op en Instellingen niet', async () => {
    await toon('/profiel');
    await opendMenu();
    expect(actieveLabels()).toEqual([t('tab.profiel')]);
  });
});

describe('Taakbalk: volgorde en bestemming', () => {
  it('Instellingen komt direct na Profiel en is het laatste item', async () => {
    await toon('/');
    await opendMenu();
    const namen = volgorde();
    expect(namen.at(-1)).toBe(t('tab.instellingen'));
    expect(namen.indexOf(t('tab.instellingen'))).toBe(namen.indexOf(t('tab.profiel')) + 1);
  });

  it('de knop gaat naar /instellingen en die route bestaat', async () => {
    await toon('/');
    await opendMenu();
    const knop = links().find((e) => e.textContent === t('tab.instellingen'));
    expect(knop?.getAttribute('data-testid')).toBe('href:/instellingen');
    expect(existsSync(join(__dirname, '../../app/instellingen/index.tsx'))).toBe(true);
  });

  it('de ingeklapte kop noemt Instellingen op een scherm eronder', async () => {
    await toon('/instellingen/taal');
    const kop = document.querySelector<HTMLElement>('button[aria-expanded]');
    expect(kop?.getAttribute('aria-label')).toContain(t('tab.instellingen'));
    expect(kop?.getAttribute('aria-label')).not.toContain(t('tab.profiel'));
  });
});

describe('Taakbalk: geen groepskoppen (QS8-1037)', () => {
  it.each([390, 1280])('op %i breed staat er geen kop en geen "Dagelijks" of "Jij" in het menu', async (breedte) => {
    // react-native-web leest de breedte uit `documentElement.clientWidth` (zie instellingenpanelen.test.ts).
    Object.defineProperty(document.documentElement, 'clientWidth', { value: breedte, configurable: true });
    window.dispatchEvent(new Event('resize'));
    await toon('/');
    await opendMenu();
    const menu = document.querySelector<HTMLElement>('[role="navigation"]');
    expect(menu).not.toBeNull();
    expect(menu!.querySelectorAll('[role="heading"], h1, h2, h3, h4, h5, h6')).toHaveLength(0);
    expect(menu!.textContent).not.toMatch(/Dagelijks|DAGELIJKS|\bJij\b|JIJ/);
    expect(volgorde()).toEqual(MENU_BESTEMMINGEN.map((tab) => t(tab.sleutel)));
    delete (document.documentElement as { clientWidth?: number }).clientWidth;
  });
});
