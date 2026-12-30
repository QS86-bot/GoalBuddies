import { createRequire } from 'node:module';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bundelHarnas } from './bundel';
import { CHROMIUM_VLAGGEN, LETTERTYPE, lettertypeStijl, wachtOpLettertype } from './lettertype';

/**
 * De titel van een paginakop breekt niet om plaats te maken voor de knoppen — QS8-1087, in een échte browser.
 *
 * ⚠️ **De belofte is een opmaak, en die bestaat alleen in een browser.** jsdom rekent geen regels uit.
 *
 * Drie gevallen; 362 breed is de inhoud van een scherm van 390:
 *   groep  de knoppen van Groep (klassementen, zoeken, "Nieuwe groep") naast "Je groepen", op 280, 300, 330 en 362 breed:
 *          de titel blijft op één regel, de knoppen staan rechts, en niets steekt uit. Waar ze niet passen (280), staan
 *          ze onder de titel. Meerdere breedtes omdat het harnaslettertype smaller is dan Inter: op 362 past hier alles,
 *          in de app niet;
 *   kort   één symboolknop past wél: die blijft naast de titel (QS8-1000), op dezelfde regel;
 *   lang   een titel die op zichzelf niet past, breekt nog steeds, en steekt ook niet uit.
 *
 * ⚠️ Het harnaslettertype is DejaVu Sans en niet Inter, dus de breedtes zijn niet die van de app. Wat getoetst wordt is
 *    de eigenschap, niet een maat; de afdrukken van de echte export staan in `docs/afdrukken/qs8-1087/`.
 *
 * ⚠️ Zonder Playwright is deze suite ongemeten, niet groen; met `BROWSER_TEST=1` faalt hij dan (zie spatiebalk).
 *
 * IJKING — met de hand, 30-12-2026, één mutatie tegelijk in `Paginakop.tsx`, tegen de commit:
 *   A  de stand vóór (main: `titel: { flex: 1 }`, geen `flexWrap`)  -> "groep" op 280, 300 en 330 rood en "onder de titel"
 *      rood (4 van 7); 362 blijft groen omdat alles daar in het harnaslettertype past
 *   B  alleen `flexWrap: 'wrap'` weg                                -> dezelfde 4 rood (de knoppen steken uit)
 *   C  `justifyContent: 'flex-end'` op `rechts` weg                 -> "groep" op alle vier de breedtes en "kort" rood
 *      (5 van 7): `rechts` groeit mee, dus zonder `flex-end` staan de knoppen links op hun regel
 *   (`marginLeft: 'auto'` deed hetzelfde, maar `tests/beloftes/geen-eigen-inspringing.test.ts` weigert een linkermarge.)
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
    console.warn('⚠ tests/browser/paginakop: ONGEMETEN — `playwright` is hier niet te laden');
    return null;
  }
}

const pw = laadPlaywright();

// ⚠️ Dezelfde breedtes als `BREEDTES` in het harnas; het harnas wordt gebundeld en niet geïmporteerd.

interface Meting {
  readonly regels: number;
  readonly titelOnder: number;
  readonly titelBoven: number;
  readonly vlakRechts: number;
  /** Per knop: boven, links en rechts. */
  readonly knoppen: readonly { readonly boven: number; readonly links: number; readonly rechts: number }[];
}

describe.skipIf(pw === null)('Paginakop in een echte browser (QS8-1087)', () => {
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    const script = await bundelHarnas('paginakop');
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

  const meet = (geval: string) =>
    page.evaluate((g: string): Meting => {
      const blok = document.querySelector(`[data-testid="geval-${g}"]`)!;
      const titel = blok.querySelector('[role="heading"]')!;
      // Het aantal regels van de titel: de hoogte van de tekst gedeeld door zijn regelhoogte.
      const tekst = document.createRange();
      tekst.selectNodeContents(titel);
      const regels = new Set([...tekst.getClientRects()].map((r) => Math.round(r.top))).size;
      const t = titel.getBoundingClientRect();
      return {
        regels,
        titelBoven: t.top,
        titelOnder: t.bottom,
        vlakRechts: blok.getBoundingClientRect().right,
        knoppen: [...blok.querySelectorAll('[role="button"]')].map((k) => {
          const r = k.getBoundingClientRect();
          return { boven: r.top, links: r.left, rechts: r.right };
        }),
      };
    }, geval);

  it.each([280, 300, 330, 362])('groep, %i breed: "Je groepen" op één regel, de knoppen rechts en binnen het vlak', async (b) => {
    const m = await meet(`groep-${b}`);
    expect(m.knoppen).toHaveLength(3);
    expect(m.regels).toBe(1);
    for (const k of m.knoppen) expect(k.rechts).toBeLessThanOrEqual(m.vlakRechts + 0.5);
    expect(Math.abs(Math.max(...m.knoppen.map((k) => k.rechts)) - m.vlakRechts)).toBeLessThanOrEqual(0.5);
  });

  it('groep: op de smalste breedte staan de knoppen onder de titel, niet ernaast', async () => {
    const m = await meet('groep-280');
    for (const k of m.knoppen) expect(k.boven).toBeGreaterThanOrEqual(m.titelOnder - 0.5);
  });

  it('kort: één symboolknop blijft naast de titel, op dezelfde regel', async () => {
    const m = await meet('kort');
    expect(m.regels).toBe(1);
    expect(m.knoppen).toHaveLength(1);
    expect(m.knoppen[0]!.boven).toBeLessThan(m.titelOnder);
    expect(Math.abs(m.knoppen[0]!.rechts - m.vlakRechts)).toBeLessThanOrEqual(0.5);
  });

  it('lang: een titel die op zichzelf niet past breekt nog steeds, en niets steekt uit', async () => {
    const m = await meet('lang');
    expect(m.regels).toBeGreaterThan(1);
    for (const k of m.knoppen) expect(k.rechts).toBeLessThanOrEqual(m.vlakRechts + 0.5);
  });
});
