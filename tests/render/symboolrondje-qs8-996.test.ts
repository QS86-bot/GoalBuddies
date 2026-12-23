// @vitest-environment jsdom
/**
 * De belofte van QS8-996: een kaarttitel draagt een rondje dat **alleen versiering** is, en elke kaart uit de tabel van
 * Quinten heeft er ook echt een.
 *
 * ⚠️ Twee helften. De render-helft bewijst wat een schermlezer en een oog krijgen; de bronhelft dat een symbool niet
 *    stil van zijn kaart valt (een rij in de tabel die niemand gebruikt) en dat oranje alleen staat waar iets op jou wacht.
 *
 * IJKING, met de hand, 22-12-2026:
 *   `aria-hidden` uit `Symboolrondje` → 'is weg voor een schermlezer' rood
 *   `inspringing.grof` in `Sectie` terug naar `sectieInspringing(…)` → 'zet kop en uitleg op één x' rood
 *   `symbool="hulp"` uit `app/doel/[id].tsx` → 'elke rij staat op een kaart' rood met `hulp`
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';

import { renderScherm, ruimAllesOp } from './scherm';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { KAARTSYMBOLEN } from '../../src/shared/ui/kaartsymbolen';

const WORTEL = process.cwd();

afterEach(async () => {
  await ruimAllesOp();
});

async function sectie(symbool?: 'deadline'): Promise<HTMLElement> {
  const { Sectie } = await import('../../src/shared/ui/Sectie');
  await renderScherm(() => h(Sectie, { kop: 'Deadline', symbool, hulp: 'Uitleg' }));
  return document.body;
}

const opId = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe('het rondje bij een kop', () => {
  it('is weg voor een schermlezer, en de kop blijft een kop', async () => {
    const c = await sectie('deadline');
    const rondje = opId(c, 'symboolrondje');
    expect(rondje).not.toBeNull();
    expect(rondje?.getAttribute('aria-hidden')).toBe('true');
    const kop = c.querySelector('[role="heading"], h1, h2, h3');
    expect(kop?.textContent).toBe('Deadline');
    expect(kop?.contains(rondje)).toBe(false);
  });

  it('zet kop en uitleg op één x: het vak van 36 is het rondje van 30 plus 6 ruimte', async () => {
    const c = await sectie('deadline');
    const rondje = getComputedStyle(opId(c, 'symboolrondje')!);
    const rij = getComputedStyle(opId(c, 'symboolrondje')!.parentElement!);
    expect(parseFloat(rondje.width) + parseFloat(rij.columnGap || rij.gap)).toBe(36);
    expect(parseFloat(getComputedStyle(opId(c, 'sectie-kop')!).paddingLeft || '0')).toBe(0);
    const uitleg = opId(c, 'sectie-hulp');
    expect(uitleg).not.toBeNull();
    expect(getComputedStyle(uitleg!).paddingLeft).toBe('36px');
  });

  it('is er niet zonder symbool', async () => {
    expect(opId(await sectie(), 'symboolrondje')).toBeNull();
  });
});

function bronnen(map: string): string[] {
  return readdirSync(join(WORTEL, map), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => zonderCommentaar(readFileSync(join(WORTEL, map, f), 'utf8')));
}

describe('de tabel', () => {
  const gebruikt = new Set([...bronnen('app'), ...bronnen('src')].flatMap((b) => [...b.matchAll(/symbool="(\w+)"/g)].map((m) => m[1])));

  it('elke rij staat op een kaart', () => {
    expect(Object.keys(KAARTSYMBOLEN).filter((naam) => !gebruikt.has(naam))).toEqual([]);
  });

  it('elk symbool bestaat in de lettertekenset', () => {
    const glyphs = createRequire(join(process.cwd(), 'package.json'))(
      '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json',
    ) as Record<string, number>;
    expect(Object.values(KAARTSYMBOLEN).filter(({ glyph }) => !(glyph in glyphs))).toEqual([]);
  });

  it('is oranje alleen waar iets op jou wacht', () => {
    const oranje = Object.entries(KAARTSYMBOLEN).filter(([, { toon }]) => toon === 'oranje');
    expect(oranje.map(([naam]) => naam).sort()).toEqual(['beoordelen', 'meerTijd']);
  });
});
