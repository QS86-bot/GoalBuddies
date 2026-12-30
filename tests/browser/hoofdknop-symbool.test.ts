import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { nl } from '../../src/shared/i18n/nl';
import { contrastRatio } from '../../src/shared/theme/contrast';
import { MODI, UITERLIJK_IDS, uiterlijk, type Modus, type UiterlijkId } from '../../src/shared/theme/uiterlijken';

import { CHROMIUM_VLAGGEN } from './lettertype';
import { bootsSupabaseNa, laadPlaywright, startServer, zoekExport, type Browser, type Pagina } from './nep-app';

/**
 * Het symbool op de gevulde hoofdknop is te zien, in elk uiterlijk, donker en licht — QS8-1088, op de echte export.
 *
 * ⚠️ **Dit is een meting op pixels, en dat is met opzet.** De fout was geen kleur maar een tekenvolgorde: de vulling
 *    van uiterlijk C (`Knopvulling`, `position: absolute`) lag óver de kale `<svg>` van het plusteken. Een toets op
 *    de kleur van de lijn was groen gebleven (die was wit op blauw), en `elementFromPoint` ook (de vulling heeft
 *    `pointer-events: none`). Het harnas kan het evenmin: daar is `react-native-svg` een lege stub. Alleen wat er
 *    getekend wordt, zegt of het symbool er staat.
 *
 * De toets: in het vak van het symbool liggen pixels in de kleur `knopTekst`, en die kleur haalt ten minste 3:1
 * (WCAG 1.4.11, grafisch onderdeel) tegen de vulling in een hoek van dat vak. Dat de tekstkleur 4,5 haalt op beide
 * uiteinden van het verloop, toetst `src/shared/theme/knop.test.ts` al op de tokens; dit is de naad met het scherm.
 *
 * ⚠️ Op schaal 2: op schaal 1 is een lijn van 1,5 px vrijwel alleen antialiasing, en lagen er in A en B (waar het
 *    symbool wél zichtbaar was) maar 4 pixels binnen de afstand. Op schaal 2 zijn het er 88 tot 90 per geval.
 *
 * IJKING, met de hand, 30-12-2026, per grendel:
 * - zonder de `View` om het symbool in `Inhoud()` (`Pictogramknop.tsx`): rood in alle tien C-gevallen op
 *   "lijnpixels" (0 van de 1296), groen in de vier A- en B-gevallen, waar geen verloop is;
 * - `knopTekst: '#4a86f0'` in `baaiLicht` (`uiterlijken.ts`): alleen C-baai licht rood, op "contrast" (1,50),
 *   de lijnpixels bleven er.
 */

const EXPORT = zoekExport('HOOFDKNOP_EXPORT', process.env.HOOFDKNOP_EXPORT);
const pw = EXPORT === null ? null : laadPlaywright();

/** Hoe `gebruikersvoorkeuren` een uiterlijk opslaat (`src/modules/uiterlijk/voorkeur.ts`). */
function voorkeurVan(id: UiterlijkId, modus: Modus): Record<string, unknown> {
  const stijl = id === 'A' ? 'a' : id === 'B' ? 'b' : 'c';
  const kleurvariant = id.startsWith('C-') ? id.slice(2) : 'geen';
  return { stijl, kleurvariant, weergave: modus, dichtheid: 'ruim', emoji: true, bijgewerkt_op: '2026-12-01T00:00:00Z' };
}

type Rgb = readonly [number, number, number];
const hex = ([r, g, b]: Rgb) => `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
const vanHex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as unknown as Rgb;
const afstand = (a: Rgb, b: Rgb) => Math.max(...a.map((x, i) => Math.abs(x - b[i]!)));

interface MetAfdruk { screenshot: (o: { clip: { x: number; y: number; width: number; height: number } }) => Promise<Buffer> }

/** De pixels van het vak van het symbool, ontleed in de browser zelf: geen PNG-pakket nodig. */
async function pixelsVanSymbool(p: Pagina, knopnaam: string): Promise<{ pixels: Rgb[]; hoek: Rgb }> {
  const vak = await p.evaluate((naam) => {
    const knop = [...document.querySelectorAll('[role=button]')].find((b) => b.getAttribute('aria-label') === naam && b.querySelector('svg'));
    const r = knop?.querySelector('svg')?.getBoundingClientRect();
    return r === undefined ? null : { x: r.x, y: r.y, width: r.width, height: r.height };
  }, knopnaam);
  expect(vak, `geen knop "${knopnaam}" met een symbool`).not.toBeNull();
  const png = await (p as unknown as MetAfdruk).screenshot({ clip: vak! });
  const pixels = await p.evaluate(async (b64) => {
    const beeld = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const doek = new OffscreenCanvas(beeld.width, beeld.height);
    const ctx = doek.getContext('2d')!;
    ctx.drawImage(beeld, 0, 0);
    const d = ctx.getImageData(0, 0, beeld.width, beeld.height).data;
    const uit: number[][] = [];
    for (let i = 0; i < d.length; i += 4) uit.push([d[i]!, d[i + 1]!, d[i + 2]!]);
    return uit;
  }, png.toString('base64'));
  return { pixels: pixels as unknown as Rgb[], hoek: pixels[0] as unknown as Rgb };
}

const GEVALLEN = UITERLIJK_IDS.flatMap((id) => MODI.map((modus) => ({ id, modus })));

describe.skipIf(pw === null)('het symbool op de gevulde hoofdknop', () => {
  let browser: Browser;
  let server: Server;
  let basis: string;

  beforeAll(async () => {
    server = startServer(EXPORT!);
    await new Promise<void>((klaar) => server.once('listening', () => klaar()));
    basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    browser = await pw!.chromium.launch({ args: CHROMIUM_VLAGGEN });
  });
  afterAll(async () => {
    await browser?.close();
    server?.closeAllConnections();
    server?.close();
  });

  it.each(GEVALLEN)('"Nieuwe groep" in $id $modus: het plusteken staat er en haalt 3:1', { timeout: 40_000 }, async ({ id, modus }) => {
    const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: modus === 'donker' ? 'dark' : 'light' });
    try {
      await bootsSupabaseNa(context, basis, () => null, (url) => (url.includes('gebruikersvoorkeuren') ? [voorkeurVan(id, modus)] : null));
      const p = await context.newPage();
      await p.goto(`${basis}/groep`, { waitUntil: 'load' });
      const naam = nl['groepen.nieuw'];
      await p.getByRole('button', { name: naam, exact: true }).first().waitFor({ timeout: 15_000 });
      // Het uiterlijk komt uit een verzoek ná het eerste beeld; wacht tot het toegepast is.
      await p.waitForTimeout(1_500);

      const lijn = vanHex(uiterlijk(id, modus).colors.knopTekst);
      const { pixels, hoek } = await pixelsVanSymbool(p, naam);
      const lijnpixels = pixels.filter((px) => afstand(px, lijn) <= 40).length;
      expect(lijnpixels, `lijnpixels in de kleur ${hex(lijn)} (hoek ${hex(hoek)})`).toBeGreaterThanOrEqual(8);
      expect(contrastRatio(hex(lijn), hex(hoek)), `contrast ${hex(lijn)} op ${hex(hoek)}`).toBeGreaterThanOrEqual(3);
    } finally {
      await context.close();
    }
  });
});
