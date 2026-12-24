// @vitest-environment jsdom
/**
 * Een onderbalk met pictogram en label, een zijbalk vanaf 900, en tabs van 44 — K01, QS8-1062 (besluit Quinten
 * 24-12-2026). Vervangt `menu-inklappen`, `menu-start-dicht` en `menurondjes-qs8-997`: het inklapmenu is weg.
 *
 * ⚠️ Gemeten aan het DOM. `react-native-svg` is hier leeg (zie `scherm.ts`), dus een pictogram is te herkennen aan
 *    zijn `testID`; hoe het eruitziet en waar de balk op het glas staat, kan jsdom niet zien.
 *
 * IJKING, met de hand, 24-12-2026:
 *   `(onderbalk ? 0 : insets.bottom)` in `Screen.tsx` terug naar `insets.bottom` -> rood: 'telt de onderrand één keer
 *   op 390 breed' (de andere zeven bleven groen)
 *   `minHeight: RAAKMAAT_TAB` in `Taakbalk.tsx` naar `32` -> rood: 'elk minstens 44 hoog', op 390 en op 900
 */
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import { space } from '@/shared/theme/tokens';

import { renderScherm, routePad, ruimAllesOp } from './scherm';

const ONDER = 34;

vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
// `doMock` en niet `mock`: die van `scherm.ts` geeft overal nul, en deze moet daarna komen.
vi.doMock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children?: unknown }) => children ?? null,
  useSafeAreaInsets: () => ({ top: 0, bottom: ONDER, left: 0, right: 0 }),
}));

const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { Screen, Taakbalk } = await import('@/shared/ui');
const { MENU_BESTEMMINGEN } = await import('@/shared/ui/tabbladen');

function zetBreedte(breedte: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { value: breedte, configurable: true });
  window.dispatchEvent(new Event('resize'));
}
const toon = (kind: () => ReturnType<typeof createElement>, pad = '/') => {
  routePad.pad = pad;
  return renderScherm(() => createElement(UiterlijkProvider, null, kind()));
};
const balk = () => document.querySelector<HTMLElement>('[role="navigation"]');
const tabs = () => [...(balk()?.querySelectorAll<HTMLElement>('a, [role="link"]') ?? [])];
const stijl = (e: Element) => window.getComputedStyle(e);
const scherm = () =>
  createElement(Screen, { title: 'T' } as Parameters<typeof Screen>[0], createElement('div', { id: 'inhoud' }));
/** De `paddingBottom` van de inhoud van de ScrollView: de eerste voorouder van de inhoud die er een heeft van >= 3 schillen. */
function scrollOnderrand(): number {
  let e: HTMLElement | null = document.getElementById('inhoud');
  while (e !== null) {
    const px = parseFloat(stijl(e).paddingBottom || '0');
    if (px >= space.shell * 3) return px;
    e = e.parentElement;
  }
  throw new Error('geen scrollende inhoud met onderrand gevonden');
}

afterEach(() => {
  ruimAllesOp();
  delete (document.documentElement as { clientWidth?: number }).clientWidth;
});

describe.each([
  { breedte: 390, richting: 'row' },
  { breedte: 900, richting: 'column' },
])('de navigatie op $breedte breed', ({ breedte, richting }) => {
  it('toont alle vijf tabs zonder tik, met label en pictogram', async () => {
    zetBreedte(breedte);
    await toon(() => createElement(Taakbalk));
    expect(tabs().map((e) => e.textContent)).toEqual(MENU_BESTEMMINGEN.map((b) => t(b.sleutel)));
    for (const [i, tab] of tabs().entries()) {
      const teken = tab.querySelectorAll('[data-testid^="navpictogram-"]');
      expect(teken, tab.textContent ?? '').toHaveLength(1);
      expect(teken[0]!.getAttribute('data-testid')).toBe(`navpictogram-${MENU_BESTEMMINGEN[i]!.pictogram}`);
      expect(teken[0]!.getAttribute('aria-hidden')).toBe('true');
    }
    expect(document.querySelector('[aria-expanded]')).toBeNull();
  });

  it(`zet de tabs in een ${richting}, elk minstens 44 hoog`, async () => {
    zetBreedte(breedte);
    await toon(() => createElement(Taakbalk));
    expect(stijl(balk()!).flexDirection).toBe(richting);
    expect(tabs()).toHaveLength(5);
    for (const tab of tabs()) expect(parseFloat(stijl(tab).minHeight)).toBeGreaterThanOrEqual(44);
  });
});

describe('de onderrand van het toestel', () => {
  it('telt de onderrand één keer op 390 breed: in de balk, niet in de inhoud', async () => {
    zetBreedte(390);
    await toon(scherm);
    expect(parseFloat(stijl(balk()!).paddingBottom)).toBe(ONDER);
    expect(scrollOnderrand()).toBe(space.shell * 3);
  });

  it('zet de balk na de inhoud', async () => {
    zetBreedte(390);
    await toon(scherm);
    const na = document.getElementById('inhoud')!.compareDocumentPosition(balk()!);
    expect(na & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('laat de inhoud hem houden met de kolom links', async () => {
    zetBreedte(1280);
    await toon(scherm);
    expect(scrollOnderrand()).toBe(space.shell * 3 + ONDER);
    expect(parseFloat(stijl(balk()!).paddingBottom || '0')).not.toBe(ONDER);
  });

  it('en op een scherm zonder balk', async () => {
    zetBreedte(390);
    await toon(scherm, '/aanmelden');
    expect(balk()).toBeNull();
    expect(scrollOnderrand()).toBe(space.shell * 3 + ONDER);
  });
});
