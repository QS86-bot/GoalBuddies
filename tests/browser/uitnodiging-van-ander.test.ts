import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CHROMIUM_VLAGGEN } from './lettertype';
import { ANDER, bootsSupabaseNa, IK, isToetreding, laadPlaywright, nepsessie, startServer, wisselStil, zoekExport, type Browser, type Pagina } from './nep-app';

/**
 * De link die A opende, maakt B geen lid — QS8-964.
 *
 * A opent een uitnodiging en doet niets. Daarna start de app opnieuw op hetzelfde apparaat, met
 * de sessie van B, binnen 24 uur. Gemeten wordt wat de server krijgt: één verzoek om lid te worden
 * is er één te veel, ook als het scherm er goed uitziet.
 *
 * ⚠️ Elk geval tikt daarna op Deelnemen. Zonder die helft is "er kwam geen verzoek" ook waar als
 *    de teller niets ziet.
 */

const EXPORT = zoekExport('UITNODIGING_EXPORT', process.env.UITNODIGING_EXPORT);
const pw = EXPORT === null ? null : laadPlaywright();
const CODE = 'VYHC2X9GSRVH';
const GROEP = 'GROEP-UIT-DE-LINK';
const VAN_ANDER = 'geopend met een ander account';

describe.skipIf(pw === null)('een bewaarde uitnodiging en een ander account', () => {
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

  const zie = (p: Pagina, tekst: string) => p.getByText(tekst).filter({ visible: true }).first().waitFor({ timeout: 15_000 });
  /** Wie er vanaf nu ingelogd is op dit apparaat; `'null'` is niemand. */
  const logIn = (p: Pagina, sessie: string) => p.evaluate((s) => localStorage.setItem('test-sessie', s), sessie);

  it.each([
    { wie: 'A', eerst: nepsessie(IK), melding: 1 },
    { wie: 'iemand zonder sessie', eerst: 'null', melding: 0 },
  ])('geopend door $wie: B ziet alleen het scherm, en wordt pas lid na een eigen tik', { timeout: 60_000 }, async ({ eerst, melding }) => {
    const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: 1280, height: 900 } });
    const toetredingen: string[] = [];
    try {
      await bootsSupabaseNa(context, basis, (url, wie) => {
        if (isToetreding(url)) toetredingen.push(wie);
        return null;
      });
      const eerste = await context.newPage();
      await eerste.goto(`${basis}/uitnodiging/bestaat-niet`, { waitUntil: 'load' });
      await logIn(eerste, eerst);
      await eerste.goto(`${basis}/uitnodiging/${CODE}`, { waitUntil: 'load' });
      await zie(eerste, GROEP);
      await logIn(eerste, nepsessie(ANDER));
      await eerste.goto('about:blank');

      const app = await context.newPage();
      await app.goto(basis, { waitUntil: 'load' });
      await zie(app, GROEP);
      await app.waitForTimeout(1_500);
      expect(toetredingen, 'er is iemand lid geworden zonder te tikken').toEqual([]);
      expect(await app.getByText(VAN_ANDER).filter({ visible: true }).count()).toBe(melding);

      await app.getByRole('button', { name: 'Deelnemen aan deze groep', exact: true }).click();
      await app.waitForTimeout(1_000);
      expect(toetredingen).toEqual([ANDER]);
    } finally {
      await context.close();
    }
  });

  it('wisselt het account terwijl het scherm openstaat, dan blijft het de link van A', { timeout: 60_000 }, async () => {
    const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: 1280, height: 900 } });
    const toetredingen: string[] = [];
    try {
      await bootsSupabaseNa(context, basis, (url, wie) => {
        if (isToetreding(url)) toetredingen.push(wie);
        return null;
      });
      const p = await context.newPage();
      await p.goto(`${basis}/uitnodiging/${CODE}`, { waitUntil: 'load' });
      await zie(p, 'NAAM-A');
      await wisselStil(p);
      await zie(p, 'NAAM-B');
      await zie(p, VAN_ANDER);
      expect(toetredingen).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
