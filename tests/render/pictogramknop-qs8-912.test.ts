// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De belofte van QS8-912, de gedeelde knop: **een symbool blijft bedienbaar** — het label komt uit de catalogus, is
 * op web de tooltip, en een knop met een stand (microfoon, oog) zegt zijn stand ook zonder kleur. De variant met
 * tekst draagt de tekst zichtbaar; de gebieden zelf staan in `tests/beloftes/pictogramknoppen-qs8-912.test.ts`.
 *
 * IJKING — met de hand, 14-12-2026:
 *   A  de `useEffect` met `setAttribute('title', …)` weghalen → 'de tooltip is het label' rood
 *   B  `keuzeAria` uit `Pictogramknop` weghalen → 'een knop met een stand zegt zijn stand' rood
 *   C  de `tekst`-tak weghalen → 'de variant met tekst toont de tekst' rood
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

afterEach(() => ruimAllesOp());

async function toon(props: Record<string, unknown>) {
  const { Pictogramknop } = await import('@/shared/ui/Pictogramknop');
  await renderScherm(() => createElement(Pictogramknop, { glyph: 'close', onPress: () => {}, accessibilityLabel: 'Sluiten', ...props }));
  return document.querySelector<HTMLElement>('[role="button"]')!;
}

describe('Pictogramknop (QS8-912)', () => {
  it('de tooltip is het label', async () => {
    const knop = await toon({});
    expect(knop.getAttribute('aria-label')).toBe('Sluiten');
    expect(knop.getAttribute('title')).toBe('Sluiten');
  });

  it('zonder tekst staat er geen zichtbare tekst in de knop', async () => {
    expect((await toon({})).textContent).toBe('');
  });

  it('de variant met tekst toont de tekst, en het label blijft zoals de aanroeper het geeft', async () => {
    const knop = await toon({ tekst: 'Wissen', accessibilityLabel: 'Datum wissen' });
    expect(knop.textContent).toBe('Wissen');
    expect(knop.getAttribute('aria-label')).toBe('Datum wissen');
  });

  it('een knop met een stand zegt zijn stand', async () => {
    expect((await toon({ gekozen: true })).getAttribute('aria-pressed')).toBe('true');
    ruimAllesOp();
    expect((await toon({ gekozen: false })).getAttribute('aria-pressed')).toBe('false');
  });

  it('een knop zonder stand heeft geen aria-pressed', async () => {
    expect((await toon({})).hasAttribute('aria-pressed')).toBe(false);
  });

  it('bezig is een stand voor native (QS8-803): op web komt er geen aria-busy en geen aria-pressed', async () => {
    const knop = await toon({ bezig: true });
    expect(knop.hasAttribute('aria-busy')).toBe(false);
    expect(knop.hasAttribute('aria-pressed')).toBe(false);
  });

  it('laden toont een spinner in plaats van het symbool en neemt geen tik aan', async () => {
    const druk = vi.fn();
    const knop = await toon({ laden: true, onPress: druk });
    knop.click();
    expect(druk).not.toHaveBeenCalled();
    expect(knop.getAttribute('aria-disabled')).toBe('true');
    expect(knop.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('een knop in de laadstand licht niet meer op bij hover', async () => {
    const bron = (await import('node:fs')).readFileSync('src/shared/ui/Pictogramknop.tsx', 'utf8');
    expect(bron).toContain('actief: !(disabled || laden) && hover');
  });

  it('een uitgeschakelde knop doet niets', async () => {
    const druk = vi.fn();
    const knop = await toon({ disabled: true, onPress: druk });
    knop.click();
    expect(druk).not.toHaveBeenCalled();
  });
});
