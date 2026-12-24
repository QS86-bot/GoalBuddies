import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { nl } from '../../src/shared/i18n/nl';

import { CHROMIUM_VLAGGEN } from './lettertype';
import { bootsSupabaseNa, laadPlaywright, startServer, zoekExport, type Browser, type Pagina } from './nep-app';

/**
 * Vandaag en Profiel laden schrijft het profiel niet bij een gelijke tijdzone, en hooguit één
 * keer bij een andere — QS8-1080.
 *
 * ⚠️ **Op de echte export, met volle paginaladingen.** De gemeten fout zat precies daar: het
 *    geheugen van de tijdzonesync was een `useRef`, die bij elke lading leeg is, en drie ladingen
 *    gaven drie keer `PATCH /rest/v1/profiles`. Een test zonder volle lading ziet dat niet.
 *
 * ⚠️ **De nagebootste Supabase neemt een schrijfactie niet over**: `mijn_profiel` blijft
 *    `Europe/Amsterdam` geven. Dat is hier de strengste vorm, want dan blijft de voorwaarde om te
 *    schrijven bij elke lading waar en houdt alleen het sessiegeheugen het tegen.
 *
 * ⚠️ De taal (`locale`) heeft geen sync: er schrijft bij het laden niets een `locale`. De tweede
 *    helft van elk geval toetst dat, zodat een nieuwe taalsync hier rood wordt en niet stil
 *    meeschrijft.
 */

const EXPORT = zoekExport('PROFIELSCHRIJVEN_EXPORT', process.env.PROFIELSCHRIJVEN_EXPORT);
const pw = EXPORT === null ? null : laadPlaywright();

const LADINGEN = [
  { pad: '/', tekst: nl['vandaag.eerste_titel'] },
  { pad: '/profiel', tekst: 'NAAM-A' },
  { pad: '/', tekst: nl['vandaag.eerste_titel'] },
] as const;

describe.skipIf(pw === null)('het profiel schrijven bij het laden van Vandaag en Profiel', () => {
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

  /** De lichamen van elke `PATCH /rest/v1/profiles` over drie volle ladingen in één tabblad. */
  async function schrijfactiesBij(apparaat: string): Promise<string[]> {
    const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: 1280, height: 900 }, timezoneId: apparaat });
    const lichamen: string[] = [];
    try {
      context.on('request', (v) => {
        if (v.method() === 'PATCH' && /\/rest\/v1\/profiles\b/.test(v.url())) lichamen.push(v.postData() ?? '');
      });
      await bootsSupabaseNa(context, basis, () => null);
      const pagina = await context.newPage();
      for (const { pad, tekst } of LADINGEN) {
        await pagina.goto(`${basis}${pad}`, { waitUntil: 'load' });
        await zie(pagina, tekst);
        // Het effect schrijft ná het laden van het profiel; geef het de tijd om dat te doen.
        await pagina.waitForTimeout(1_500);
      }
    } finally {
      await context.close();
    }
    return lichamen;
  }

  it('schrijft niets als de tijdzone van het apparaat gelijk is aan die van het profiel', { timeout: 90_000 }, async () => {
    expect(await schrijfactiesBij('Europe/Amsterdam')).toEqual([]);
  });

  it('schrijft een andere tijdzone precies één keer, en nooit een taal', { timeout: 90_000 }, async () => {
    const lichamen = await schrijfactiesBij('America/New_York');
    expect(lichamen.map((l) => JSON.parse(l) as unknown)).toEqual([{ tz: 'America/New_York' }]);
  });
});
