// @vitest-environment jsdom
/**
 * De ring op de naad — QS8-999: wat het component laat zien en tekent, met de echte catalogus.
 *
 * ⚠️ Niet via `./scherm`: die maakt van `react-native-svg` een lege tekening, en "0% heeft geen vulling" is
 *    juist een uitspraak over wat er getekend wordt. Hier wordt elke `Circle` een `<circle>`.
 */
import { act, createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const RN_WEB = 'react-native-web';
vi.mock('react-native', async () => await import(/* @vite-ignore */ RN_WEB));
vi.mock('react-native-svg', async () => {
  const { createElement: h } = await import('react');
  return {
    default: ({ children }: { children?: ReactNode }) => h('svg', null, children),
    Circle: ({ strokeDasharray }: { strokeDasharray?: string }) => h('circle', { 'data-streep': strokeDasharray }),
  };
});

const { MilestoneProgress } = await import('@/shared/ui/MilestoneProgress');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const houder = document.createElement('div');
let wortel = createRoot(houder);

async function toon(done: number, total: number): Promise<HTMLElement> {
  wortel = createRoot(houder);
  await act(async () => wortel.render(createElement(MilestoneProgress, { done, total })));
  return houder;
}

afterEach(async () => {
  await act(async () => wortel.unmount());
});

describe('MilestoneProgress', () => {
  it('toont het percentage naar beneden afgerond, met de aantallen ernaast', async () => {
    const dom = await toon(2, 3);
    expect(dom.textContent).toBe('66%2 van 3 mijlpalen');
    expect(dom.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('66');
    expect(dom.querySelectorAll('circle[data-streep]')).toHaveLength(1);
  });

  it('tekent bij 0% alleen het spoor', async () => {
    const dom = await toon(0, 3);
    expect(dom.textContent).toBe('0%0 van 3 mijlpalen');
    expect(dom.querySelectorAll('circle')).toHaveLength(1);
    expect(dom.querySelectorAll('circle[data-streep]')).toHaveLength(0);
  });

  it('zegt bij een doel zonder mijlpalen dat er geen zijn', async () => {
    const dom = await toon(0, 0);
    expect(dom.textContent).toBe('0%Nog geen mijlpalen');
    expect(dom.querySelectorAll('circle')).toHaveLength(1);
  });
});
