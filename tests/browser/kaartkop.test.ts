import { createRequire } from 'node:module';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bundelHarnas } from './bundel';
import { CHROMIUM_VLAGGEN, LETTERTYPE, lettertypeStijl, wachtOpLettertype } from './lettertype';

/**
 * Een kaartkop staat op de x van de tekst eronder — QS8-1034, besluit (a), in een échte browser.
 *
 * ⚠️ **De belofte is een plek op het scherm, en die bestaat alleen in een browser.** jsdom rekent geen opmaak uit.
 *
 * Zonder rondje staan kop, hulptekst en de tekst eronder op één x: de lege inspringing van 19 (36 op een aanraakscherm)
 * vóór de kop is weg. Met een rondje blijft het zoals QS8-996 het zette: het rondje op de x van de tekst eronder, de kop
 * en de hulptekst 36 verder. Vier vormen: met hulptekst, kaal, met lange hulptekst en met een i (`toelichting`).
 *
 * ⚠️ Zonder Playwright is deze suite ongemeten, niet groen; met `BROWSER_TEST=1` faalt hij dan (zie spatiebalk).
 *
 * IJKING — met de hand, 23-12-2026, één mutatie tegelijk in `Sectie.tsx`. De uitslag is wat er werkelijk omviel:
 *   A  de stand vóór (main @ f41a70b7: zonder rondje `sectieInspringing(…)`) -> alle zes "zonder rondje" rood (6 van 10)
 *   B  met rondje `inspringing.grof` -> 0                                   -> "met rondje" rood bij hulp en link (2 van 10);
 *      de kop zelf zet `MetSymbool`, dus kaal en toelichting blijven terecht groen: daar is geen hulptekst die verschuift
 */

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
    console.warn('⚠ tests/browser/kaartkop: ONGEMETEN — `playwright` is hier niet te laden');
    return null;
  }
}

const pw = laadPlaywright();
const GEVALLEN = ['hulp', 'kaal', 'link', 'toelichting'] as const;

interface Meting {
  /** De linkerrand van de eerste letter van de kop. */
  readonly kop: number;
  readonly hulp: number | null;
  readonly eronder: number;
  readonly rondje: number | null;
}

describe.skipIf(pw === null)('Kaartkop in een echte browser (QS8-1034)', () => {
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    const script = await bundelHarnas('kaartkop');
    browser = await pw!.chromium.launch({ args: CHROMIUM_VLAGGEN });
    page = await browser.newPage();
    await page.setContent(
      `<!doctype html><html><head>${lettertypeStijl()}</head><body style="margin:0"><div id="root"></div></body></html>`,
    );
    await page.addScriptTag({ content: script });
    await page.waitForSelector('[data-testid=vlak]');
    expect(await page.evaluate(wachtOpLettertype, LETTERTYPE)).toBe(true);
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
  });

  const meet = (soort: 'zonder' | 'met', geval: string) =>
    page.evaluate(
      ([s, g]: readonly [string, string]): Meting => {
        const blok = document.querySelector(`[data-testid="${s}"] [data-testid="geval-${g}"]`)!;
        // De x van de eerste letter, en niet van het vak: een vak kan breder zijn dan zijn tekst of zelf ingesprongen.
        const letterX = (el: Element | null): number | null => {
          if (el === null) return null;
          const loper = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const knoop = loper.nextNode();
          if (knoop === null) return null;
          const bereik = document.createRange();
          bereik.selectNodeContents(knoop);
          return bereik.getBoundingClientRect().x;
        };
        const kop = blok.querySelector('[data-testid="sectie-kop"], [data-testid="toelichting"]');
        const rondje = blok.querySelector('[data-testid="symboolrondje"]');
        return {
          kop: letterX(kop)!,
          hulp: letterX(blok.querySelector('[data-testid="sectie-hulp"]')),
          eronder: letterX(blok.querySelector('[data-testid="eronder"]'))!,
          rondje: rondje === null ? null : rondje.getBoundingClientRect().x,
        };
      },
      [soort, geval] as const,
    );

  it.each(GEVALLEN)('zonder rondje (%s): de kop staat op de x van de tekst eronder', async (g) => {
    const m = await meet('zonder', g);
    expect(m.rondje).toBeNull();
    expect(Math.abs(m.kop - m.eronder)).toBeLessThanOrEqual(0.5);
  });

  it.each(['hulp', 'link'])('zonder rondje (%s): de hulptekst staat op diezelfde x', async (g) => {
    const m = await meet('zonder', g);
    expect(m.hulp).not.toBeNull();
    expect(Math.abs(m.hulp! - m.eronder)).toBeLessThanOrEqual(0.5);
  });

  it.each(GEVALLEN)('met rondje (%s): het rondje op de x van de tekst, de kop 36 verder', async (g) => {
    const m = await meet('met', g);
    expect(m.rondje).not.toBeNull();
    expect(Math.abs(m.rondje! - m.eronder)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(m.kop - (m.eronder + 36))).toBeLessThanOrEqual(0.5);
    if (m.hulp !== null) expect(Math.abs(m.hulp - m.kop)).toBeLessThanOrEqual(0.5);
  });
});
