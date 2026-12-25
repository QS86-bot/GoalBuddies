// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Het vinkje bij een gekozen optie (K57) en het verloop van C op scherm en kopbalk (K59) — QS8-1064.
 *
 * ⚠️ **De belofte is wat er in de DOM staat.** Het verloop en het pictogram zijn hier een element met hun kleuren of
 *    naam erop, zodat de toets leest wat er getekend wordt in plaats van welke props een component meekrijgt.
 *
 * IJKING — met de hand (24-12-2026), elke mutatie apart en daarna teruggezet:
 *   A  het vinkje weg uit `Choice.tsx`                   -> alleen de K57-toets rood
 *   B  het vinkje achter het label in `Choice.tsx`       -> alleen de K57-toets rood
 *   C  `<Kopbalk />` weg uit `Screen.tsx`                -> de tien C-rijen rood; A, B en K57 groen
 *   D  `Screen.tsx` tekent altijd de vlakke `View`        -> idem
 */
vi.mock('expo-linear-gradient', async () => {
  const { createElement: h } = await import('react');
  return {
    LinearGradient: ({ colors, children }: { colors: readonly string[]; children?: unknown }) =>
      h('div', { 'data-verloop': colors.join(',') }, children as never),
  };
});
vi.mock('@/shared/ui/Lijnpictogram', async () => {
  const { createElement: h } = await import('react');
  return { Lijnpictogram: ({ naam }: { naam: string }) => h('span', { 'data-lijn': naam }) };
});
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { ThemeProvider } = await import('@/shared/theme');
const { MODI, UITERLIJK_IDS, uiterlijk } = await import('@/shared/theme/uiterlijken');
const { STANDAARD_THEMAKEUZE } = await import('@/shared/theme/themes');
const { Choice, Screen } = await import('@/shared/ui');

type Themakeuze = typeof STANDAARD_THEMAKEUZE;

function keuzeVoor(id: string, modus: 'donker' | 'licht'): Themakeuze {
  const [stijl, variant] = id.split('-') as [string, string | undefined];
  return {
    ...STANDAARD_THEMAKEUZE,
    stijl: stijl.toLowerCase() as Themakeuze['stijl'],
    kleurvariant: (variant ?? 'geen') as Themakeuze['kleurvariant'],
    weergave: modus,
  };
}

const noop = () => undefined;
const verlopen = () => [...document.querySelectorAll('[data-verloop]')].map((e) => e.getAttribute('data-verloop'));

afterEach(() => ruimAllesOp());

describe('K57: een gekozen keuzeknop heeft een vinkje vóór de tekst', () => {
  it('alleen de gekozen optie, en het vinkje staat vóór het label', async () => {
    const opties = [{ waarde: 'a', label: 'Beschermd' }, { waarde: 'b', label: 'Open' }];
    await renderScherm(() =>
      createElement(ThemeProvider, { keuze: STANDAARD_THEMAKEUZE } as never, createElement(Choice<string>, { label: 'Zichtbaarheid', opties, waarde: 'a', onKies: noop })),
    );
    const [gekozen, ander] = [...document.querySelectorAll('[role=radio]')];
    expect(gekozen!.querySelector('[data-lijn="check"]')).not.toBeNull();
    expect(ander!.querySelector('[data-lijn]')).toBeNull();
    expect(gekozen!.firstElementChild?.getAttribute('data-lijn')).toBe('check');
  });
});

describe.each(UITERLIJK_IDS.flatMap((id) => MODI.map((m) => [id, m] as const)))('K59: %s (%s)', (id, modus) => {
  it('het scherm draagt het achtergrondverloop en de kop het accentverloop, alleen in C', async () => {
    await renderScherm(() => createElement(ThemeProvider, { keuze: keuzeVoor(id, modus) } as never, createElement(Screen, { title: 'Vandaag' } as never, null)));
    const v = uiterlijk(id, modus).verloop;
    expect(verlopen().sort()).toEqual(v === null ? [] : [v.achtergrond.join(','), v.accent.join(',')].sort());
  });
});
