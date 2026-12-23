// @vitest-environment jsdom
/**
 * De zachte opkomst op de naad — QS8-1002: een echte `Card` binnen `Opkomst`, met de voorkeur van het toestel.
 *
 * ⚠️ `matchMedia` wordt vóór het laden van react-native-web gezet, want die leest de query bij het laden.
 *
 * ⚠️ `NODE_ENV` staat tijdens dat laden niet op `test`: react-native-web vervangt `Animated` dan door een nepversie
 *    die meteen op de eindstand springt, en dan is "er is geen animatie" altijd waar.
 */
import { act, createElement, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const toestel = vi.hoisted(() => {
  const stand = { minderBeweging: false, nodeEnv: process.env.NODE_ENV };
  process.env.NODE_ENV = 'development';
  Object.assign(window, {
    matchMedia: (query: string) => ({
      get matches() {
        return query.includes('reduce') && stand.minderBeweging;
      },
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }),
  });
  return stand;
});

const RN_WEB = 'react-native-web';
vi.mock('react-native', async () => await import(/* @vite-ignore */ RN_WEB));

const { Card } = await import('@/shared/ui/Card');
const { Opkomst, vergeetOpkomst } = await import('@/shared/ui/Opkomst');

process.env.NODE_ENV = toestel.nodeEnv;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let houder: HTMLDivElement;
let wortel: Root;

const Kaart = Card as (p: { testID: string; children?: ReactNode }) => ReactElement;
const kaart = () => createElement(Kaart, { testID: 'buiten' }, createElement(Kaart, { testID: 'binnen' }));
const stijl = (id: string) => houder.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.style;

async function toon(inOpkomst = true): Promise<void> {
  wortel = createRoot(houder);
  await act(async () => wortel.render(inOpkomst ? createElement(Opkomst, null, kaart()) : kaart()));
}
const wacht = (ms: number) => act(async () => void (await new Promise((klaar) => setTimeout(klaar, ms))));

beforeEach(() => {
  houder = document.createElement('div');
  document.body.append(houder);
  toestel.minderBeweging = false;
  vergeetOpkomst();
});

afterEach(async () => {
  await act(async () => wortel.unmount());
  houder.remove();
});

describe('de opkomst van de kaarten', () => {
  it('begint onzichtbaar en eindigt zichtbaar op zijn plek', async () => {
    await toon();
    expect(Number(stijl('buiten').opacity)).toBeLessThan(1);
    await wacht(600);
    expect(stijl('buiten').opacity).toBe('1');
    expect(stijl('buiten').transform).toBe('translateY(0px)');
  });

  it('staat er bij "minder beweging" meteen', async () => {
    toestel.minderBeweging = true;
    await toon();
    expect(stijl('buiten').opacity).toBe('1');
    expect(stijl('buiten').transform).toBe('translateY(0px)');
  });

  it('laat een kaart in een kaart niet apart opkomen', async () => {
    await toon();
    expect(stijl('binnen').opacity).toBe('');
    expect(stijl('binnen').transform).toBe('');
  });

  it('gebeurt alleen bij het eerste bezoek', async () => {
    await toon();
    await act(async () => wortel.unmount());
    await toon();
    expect(stijl('buiten').opacity).toBe('');
  });

  it('gebeurt nergens zonder `Opkomst`', async () => {
    await toon(false);
    expect(stijl('buiten').opacity).toBe('');
    expect(stijl('buiten').transform).toBe('');
  });
});
