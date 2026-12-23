// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { act, createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Meer dan drie keuzes is een uitklaplijst, via de `Choice` die elk scherm al gebruikt — QS8-1018.
 *
 * Toetsenbord, scrollen en focus staan in `tests/browser/keuzelijst.test.ts`.
 * IJKING: zie de tabel in `docs/decisions/2026-12-23-meer-dan-drie-keuzes-is-een-uitklaplijst.md`.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { Choice, GegroepeerdeKeuze, WeekStartKeuze } = await import('@/shared/ui');
const { categorieKeuzegroepen } = await import('@/modules/goals');

afterEach(() => ruimAllesOp());

const opties = (n: number) => Array.from({ length: n }, (_, i) => ({ waarde: `w${i}`, label: `Optie ${i}` }));
const radios = () => [...document.querySelectorAll<HTMLElement>('[role=radio]')];
const veld = () => document.querySelector<HTMLElement>('[aria-expanded]');
const klik = (el: HTMLElement | null | undefined) =>
  act(async () => {
    expect(el).toBeTruthy();
    el!.click();
  });

describe('Choice', () => {
  it('drie opties zijn knoppen, vier zijn een dichte lijst', async () => {
    await renderScherm(() => createElement(Choice<string>, { label: 'K', opties: opties(3), waarde: 'w0', onKies: vi.fn() }));
    expect([radios().length, veld()]).toStrictEqual([3, null]);
    ruimAllesOp();
    await renderScherm(() => createElement(Choice<string>, { label: 'K', opties: opties(4), waarde: 'w1', onKies: vi.fn() }));
    expect(radios()).toHaveLength(0);
    expect(veld()?.getAttribute('aria-label')).toBe('K: Optie 1');
    expect(veld()?.getAttribute('aria-expanded')).toBe('false');
  });

  it('openen, kiezen en sluiten geeft precies de waarde van die optie door, één keer', async () => {
    const onKies = vi.fn();
    function Proef() {
      const [waarde, setWaarde] = useState('w0');
      return createElement(Choice<string>, { label: 'K', opties: opties(7), waarde, onKies: (w) => (onKies(w), setWaarde(w)) });
    }
    await renderScherm(() => createElement(Proef));
    await klik(veld());
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toStrictEqual(['true', ...Array(6).fill('false')]);
    await klik(radios()[5]);
    expect(onKies.mock.calls).toStrictEqual([['w5']]);
    expect(radios()).toHaveLength(0);
    expect(veld()?.textContent).toBe('Optie 5');
  });

  it('niets gekozen: het veld zegt "Kies" en geen optie staat aan', async () => {
    await renderScherm(() => createElement(Choice<string>, { label: 'K', opties: opties(5), waarde: '', onKies: vi.fn() }));
    expect(veld()?.textContent).toBe('Kies');
    expect(veld()?.getAttribute('aria-label')).toBe('K: nog niets gekozen');
    await klik(veld());
    expect(radios().filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(0);
  });

  it('uitgeschakeld opent hij niet, en wordt hij het terwijl hij open is, dan gaat de lijst weg', async () => {
    let zet: (uit: boolean) => void = () => undefined;
    function Proef() {
      const [uit, setUit] = useState(true);
      zet = setUit;
      return createElement(Choice<string>, { label: 'K', opties: opties(5), waarde: 'w0', onKies: vi.fn(), disabled: uit });
    }
    await renderScherm(() => createElement(Proef));
    await klik(veld());
    expect(radios()).toHaveLength(0);
    await act(async () => zet(false));
    await klik(veld());
    expect(radios()).toHaveLength(5);
    await act(async () => zet(true));
    expect(radios()).toHaveLength(0);
  });

  it('zondag (0) is een gewone keuze en geen lege', async () => {
    await renderScherm(() => createElement(WeekStartKeuze, { waarde: 0, onKies: vi.fn() }));
    expect(veld()?.textContent?.toLowerCase()).toBe('zondag');
  });
});

it('GegroepeerdeKeuze houdt de drie families als groepen met hun eigen naam', async () => {
  const groepen = categorieKeuzegroepen();
  await renderScherm(() => createElement(GegroepeerdeKeuze<string>, { label: 'C', groepen, waarde: 'study', onKies: vi.fn() }));
  await klik(veld());
  const namen = [...document.querySelectorAll('[role=radiogroup]')].map((g) => g.getAttribute('aria-label'));
  expect(namen).toStrictEqual(groepen.map((g) => g.label));
  expect(radios()).toHaveLength(12);
});

it('alleen de profieltabs blijven knoppen boven drie keuzes', () => {
  const wortel = resolve(import.meta.dirname, '../..');
  const bestanden = ['app', 'src'].flatMap((map) =>
    readdirSync(join(wortel, map), { recursive: true, encoding: 'utf8' }).filter((p) => p.endsWith('.tsx')).map((p) => `${map}/${p}`),
  );
  const uitzonderingen = bestanden.filter((p) => !p.endsWith('/Choice.tsx') && /\baltijdKnoppen\b/.test(readFileSync(join(wortel, p), 'utf8')));
  expect(uitzonderingen).toStrictEqual(['app/mensen/[id].tsx']);
});
