import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { bundelHarnas } from './bundel';
import { CHROMIUM_VLAGGEN, lettertypeStijl } from './lettertype';
import { laadPlaywright } from './nep-app';

/**
 * De uitklaplijst met het toetsenbord en met een lange lijst, in een echte browser — QS8-1018.
 *
 * jsdom kent geen layout en geen focusvolgorde: dat de gekozen regel in beeld staat en dat Tab verdergaat waar je was,
 * is alleen hier te zien. Zonder Playwright ongemeten; met `BROWSER_TEST=1` faalt hij dan.
 *
 * IJKING: zie de tabel in `docs/decisions/2026-12-23-meer-dan-drie-keuzes-is-een-uitklaplijst.md`.
 */
interface Pagina {
  setContent: (html: string) => Promise<void>;
  addScriptTag: (o: { content: string }) => Promise<unknown>;
  waitForSelector: (s: string) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
  focus: (s: string) => Promise<void>;
  click: (s: string) => Promise<void>;
  evaluate: <T>(f: () => T) => Promise<T>;
  $$eval: <T>(s: string, f: (els: Element[]) => T) => Promise<T>;
  keyboard: { press: (k: string) => Promise<void> };
  close: () => Promise<void>;
}
interface Browser {
  newPage: () => Promise<Pagina>;
  close: () => Promise<void>;
}

const pw = laadPlaywright() as { chromium: { launch: (o: { args: string[] }) => Promise<Browser> } } | null;
const DAGEN = '[role=button][aria-label^="Dagen"], button[aria-label^="Dagen"]';
const UREN = '[role=button][aria-label^="Uren"], button[aria-label^="Uren"]';

describe.skipIf(pw === null)('uitklaplijst in een echte browser (QS8-1018)', () => {
  let script = '';
  let browser: Browser;
  let page: Pagina;

  const radios = () => page.$$eval('[role=radio]', (els) => els.length);
  const focus = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null);
  const druk = async (toets: string) => {
    await page.keyboard.press(toets);
    await page.waitForTimeout(150);
  };

  beforeAll(async () => {
    script = await bundelHarnas('keuzelijst');
    browser = await pw!.chromium.launch({ args: CHROMIUM_VLAGGEN });
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
  });
  beforeEach(async () => {
    await page?.close();
    page = await browser.newPage();
    await page.setContent(`<!doctype html><html><head>${lettertypeStijl()}</head><body style="margin:0"><div id="root"></div></body></html>`);
    await page.addScriptTag({ content: script });
    await page.waitForSelector(DAGEN);
  });

  it('spatie opent, Tab gaat de lijst in, spatie kiest, en de focus staat weer op het veld', async () => {
    await page.focus(DAGEN);
    await druk(' ');
    expect(await radios()).toBe(7);
    // De scrollbare lijst zelf kan in Chromium een tabstop zijn; de zeven dagen passen, dus hier niet.
    await druk('Tab');
    await druk(' ');
    expect(await radios()).toBe(0);
    expect(await focus()).toBe('Dagen: Optie 0');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  it('Escape sluit zonder te kiezen', async () => {
    await page.focus(DAGEN);
    await druk('Enter');
    await druk('Tab');
    await druk('Escape');
    expect(await radios()).toBe(0);
    expect(await focus()).toBe('Dagen: Optie 2');
  });

  it('zeven opties passen zonder scrollen; bij een lange lijst staat de gekozen regel in beeld', async () => {
    const stand = () =>
      page.$$eval('[role=radio][aria-checked=true]', ([regel]) => {
        const lijst = regel!.closest('[role=radiogroup]')!.parentElement!.parentElement!;
        const r = regel!.getBoundingClientRect();
        const l = lijst.getBoundingClientRect();
        return { scrolt: lijst.scrollHeight > lijst.clientHeight, inBeeld: r.top >= l.top && r.bottom <= l.bottom };
      });
    await page.click(DAGEN);
    await page.waitForTimeout(150);
    expect(await stand()).toStrictEqual({ scrolt: false, inBeeld: true });
    await page.click(DAGEN);
    await page.click(UREN);
    await page.waitForTimeout(150);
    expect(await stand()).toStrictEqual({ scrolt: true, inBeeld: true });
  });
});
