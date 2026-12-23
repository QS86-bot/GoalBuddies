import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ONDERDEEL_IDS, vindOnderdeel } from '../../src/schermen/instellingen/onderdelen';
import { nl } from '../../src/shared/i18n/nl';

import { CHROMIUM_VLAGGEN } from './lettertype';
import { bootsSupabaseNa, laadPlaywright, startServer, zoekExport, type Browser } from './nep-app';

/**
 * Elk onderdeel van Instellingen blijft staan als je het rechtstreeks opent — QS8-1033, op de echte export.
 *
 * ⚠️ **De fout zat in het harnas en niet in de app**, en juist daarom hoort deze test erbij. 📏 Met het oude
 *    nepprofiel (zonder `reminder_time`) viel alleen `/instellingen/meldingen` om: `tijdVoorInvoer(undefined)` gooide
 *    en de app landde op `/`. Met een echte profielrij op de lokale stack bleef hij staan. Een nagebootste sessie die
 *    iets geeft wat een echte gebruiker nooit krijgt, meldt een fout die er niet is; `tests/beloftes/nepprofiel.test.ts`
 *    houdt het profiel gelijk aan `mijn_profiel`, en deze test laat zien dat het geheel dan klopt.
 *
 * ⚠️ De lijst komt uit `ONDERDEEL_IDS`: een nieuw onderdeel staat hier vanzelf in.
 *
 * IJKING, met de hand, 23-12-2026: `reminder_time: null` weg uit `nepprofiel()` -> "meldingen" rood op 1280 en op
 * 400 (de url werd `/`), de andere tien groen.
 */

const EXPORT = zoekExport('INSTELLINGEN_EXPORT', process.env.INSTELLINGEN_EXPORT);
const pw = EXPORT === null ? null : laadPlaywright();
const GEVALLEN = [1280, 400].flatMap((breedte) => ONDERDEEL_IDS.map((onderdeel) => ({ breedte, onderdeel })));

describe.skipIf(pw === null)('een onderdeel van Instellingen rechtstreeks geopend', () => {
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

  it.each(GEVALLEN)('$onderdeel op $breedte breed blijft staan', { timeout: 40_000 }, async ({ breedte, onderdeel }) => {
    const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: breedte, height: 900 } });
    try {
      await bootsSupabaseNa(context, basis, () => null);
      const p = await context.newPage();
      const fouten: string[] = [];
      p.on('pageerror', (e) => fouten.push(e.message));
      const pad = `/instellingen/${onderdeel}`;
      await p.goto(`${basis}${pad}`, { waitUntil: 'load' });
      // Smal is dit de titel van het scherm, breed de rij in de lijst: allebei pas als de app draait.
      await p.getByText(nl[vindOnderdeel(onderdeel)!.titel], { exact: true }).first().waitFor({ timeout: 15_000 });
      // De sprong van QS8-1033 kwam ná het laden van het profiel; wacht dus tot de verzoeken binnen zijn.
      await p.waitForTimeout(2_000);
      expect(new URL(p.url()).pathname, 'de app sprong weg van het onderdeel').toBe(pad);
      expect(await p.getByText(nl['vangnet.kop'], { exact: true }).filter({ visible: true }).count()).toBe(0);
      expect(fouten).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
