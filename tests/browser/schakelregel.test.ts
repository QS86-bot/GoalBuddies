import { createRequire } from 'node:module';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bundelHarnas } from './bundel';
import { CHROMIUM_VLAGGEN, LETTERTYPE, lettertypeStijl, wachtOpLettertype } from './lettertype';

/**
 * De schakelaar staat rechts, op de eerste regel van zijn tekst — QS8-1030, in een échte browser.
 *
 * ⚠️ **De belofte is een plek op het scherm, en die bestaat alleen in een browser.** jsdom rekent geen opmaak uit:
 *    een test daar bewijst alleen dat de stijl erop staat, niet dat de schakelaar op de eerste regel uitkomt.
 *
 * Drie eisen, per letterstijl van de eerste regel, in een blok van 320:
 *   1. de baan staat tegen de rechterrand van de rij;
 *   2. de tekst houdt op vóór het tikvlak: hij loopt niet onder de schakelaar door;
 *   3. het midden van de baan staat op het midden van de eerste regel (binnen 1 px), ook bij tekst van meer regels.
 * En het tikvlak blijft 52 × 32.
 *
 * ⚠️ Zonder Playwright is deze suite ongemeten, niet groen; met `BROWSER_TEST=1` faalt hij dan (zie spatiebalk).
 *
 * IJKING — met de hand, 23-12-2026, één mutatie tegelijk in `Schakelregel.tsx`. De uitslag is wat er werkelijk omviel:
 *   A  `alignItems: 'flex-start'` -> `'center'` in de rij       -> eis 3 rood, alle drie (3 van 10)
 *   B  de hoogte van het vak weg                                -> eis 3 rood, alle drie (3 van 10)
 *   C  `flexDirection: 'row'` weg (schakelaar onder de tekst)   -> eis 1, 2 en 3 rood, alle drie (9 van 10)
 *   D  `flex: 1` weg uit de tekstkolom                         -> eis 1 rood, alle drie, en eis 3 bij caption (4 van 10)
 */

type Rect = { x: number; y: number; width: number; height: number };
type Pw = { chromium: { launch: (o?: { args?: string[] }) => Promise<Browser> } };
type Browser = { newPage: () => Promise<Page>; close: () => Promise<void> };
type Page = {
  setContent: (html: string) => Promise<void>;
  addScriptTag: (o: { content: string }) => Promise<unknown>;
  waitForSelector: (s: string) => Promise<unknown>;
  evaluate: <T, A = undefined>(f: (arg: A) => T, arg?: A) => Promise<Awaited<T>>;
};

function laadPlaywright(): Pw | null {
  try {
    return createRequire(import.meta.url)('playwright') as Pw;
  } catch {
    if (process.env.BROWSER_TEST === '1') throw new Error('BROWSER_TEST=1 maar `playwright` is niet te laden');
    console.warn('⚠ tests/browser/schakelregel: ONGEMETEN — `playwright` is hier niet te laden');
    return null;
  }
}

const pw = laadPlaywright();

interface Meting {
  readonly rij: Rect;
  readonly tekst: Rect;
  readonly tikvlak: Rect;
  readonly baan: Rect;
  readonly eersteTop: number;
  readonly eersteRegel: number;
}

describe.skipIf(pw === null)('Schakelregel in een echte browser (QS8-1030)', () => {
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    const script = await bundelHarnas('schakelregel');
    browser = await pw!.chromium.launch({ args: CHROMIUM_VLAGGEN });
    page = await browser.newPage();
    await page.setContent(
      `<!doctype html><html><head>${lettertypeStijl()}</head><body style="margin:0"><div id="root"></div></body></html>`,
    );
    await page.addScriptTag({ content: script });
    await page.waitForSelector('[role=switch]');
    expect(await page.evaluate(wachtOpLettertype, LETTERTYPE)).toBe(true);
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
  });

  const meet = (geval: string) =>
    page.evaluate((g: string): Meting => {
      const blok = document.querySelector(`[data-testid="geval-${g}"]`)!;
      const r = (sel: string) => {
        const b = blok.querySelector(sel)!.getBoundingClientRect();
        return { x: b.x, y: b.y, width: b.width, height: b.height };
      };
      const eerste = blok.querySelector('[data-testid="eerste"]')!;
      return {
        rij: r('[data-testid="schakelregel"]'),
        tekst: r('[data-testid="schakelregel-tekst"]'),
        tikvlak: r('[role=switch]'),
        baan: r('[role=switch] > div'),
        eersteTop: eerste.getBoundingClientRect().y,
        eersteRegel: parseFloat(getComputedStyle(eerste).lineHeight),
      };
    }, geval);

  it.each(['sectiekop', 'body', 'caption'])('%s: de baan staat tegen de rechterrand van de rij', async (g) => {
    const m = await meet(g);
    expect(Math.abs(m.baan.x + m.baan.width - (m.rij.x + m.rij.width))).toBeLessThanOrEqual(0.5);
  });

  it.each(['sectiekop', 'body', 'caption'])('%s: de tekst houdt op vóór het tikvlak', async (g) => {
    const m = await meet(g);
    expect(m.tekst.x + m.tekst.width).toBeLessThanOrEqual(m.tikvlak.x + 0.5);
  });

  it.each(['sectiekop', 'body', 'caption'])('%s: de baan staat op het midden van de eerste regel', async (g) => {
    const m = await meet(g);
    // De tekst loopt over meer regels: anders bewijst "midden van de eerste regel" niets tegen "midden van het blok".
    expect(m.tekst.height).toBeGreaterThan(m.eersteRegel * 1.5);
    expect(Math.abs(m.baan.y + m.baan.height / 2 - (m.eersteTop + m.eersteRegel / 2))).toBeLessThanOrEqual(1);
  });

  it('het tikvlak blijft 52 × 32', async () => {
    const m = await meet('body');
    expect([m.tikvlak.width, m.tikvlak.height]).toEqual([52, 32]);
  });
});
