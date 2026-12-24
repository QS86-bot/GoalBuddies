import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { nl } from '../../src/shared/i18n/nl';
import { CHROMIUM_VLAGGEN } from './lettertype';
import { ANDER, beeldenMet, bootsSupabaseNa, IK, isGroepenlijst, isProfiel, isWachtrij, laadPlaywright, startServer, wisselStil, zoekExport, type Antwoord, type Browser, type Pagina } from './nep-app';

/**
 * Na een accountwissel ziet B niets van A, ook geen flits — QS8-961.
 *
 * ⚠️ **De wissel is hier de stille: het tabblad krijgt geen uitlogbericht.** Bij een gewone uitlog
 *    haalt de routewacht de schermen weg en is er minder te zien. Hier blijft alles gemount en
 *    verandert alleen het user-id, en daar moet de belofte op rusten.
 *
 * ⚠️ Elk geval wacht eerst op iets van B. "Niets van A" is ook waar op een leeg scherm.
 */

const EXPORT = zoekExport('ACCOUNTWISSEL_EXPORT', process.env.ACCOUNTWISSEL_EXPORT);
const pw = EXPORT === null ? null : laadPlaywright();

/** Een antwoord dat blijft liggen tot de test het loslaat. */
function vastgehouden(): { wacht: Promise<null>; laatLos: () => void } {
  let laatLos = (): void => undefined;
  const wacht = new Promise<null>((klaar) => {
    laatLos = () => klaar(null);
  });
  return { wacht, laatLos };
}

describe.skipIf(pw === null)('de sessie wordt die van een ander account', () => {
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

  async function met(pad: string, antwoord: Antwoord, doe: (p: Pagina) => Promise<void>): Promise<void> {
    const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: 1280, height: 900 } });
    try {
      await bootsSupabaseNa(context, basis, antwoord);
      const pagina = await context.newPage();
      await pagina.goto(`${basis}${pad}`, { waitUntil: 'load' });
      await doe(pagina);
    } finally {
      await context.close();
    }
  }
  const zie = (p: Pagina, tekst: string) => p.getByText(tekst).filter({ visible: true }).first().waitFor({ timeout: 15_000 });

  it('Profiel toont de naam van A niet terwijl het profiel van B nog laadt', { timeout: 60_000 }, async () => {
    const vanB = vastgehouden();
    await met('/profiel', (url, wie) => (wie === ANDER && isProfiel(url) ? vanB.wacht : null), async (p) => {
      await zie(p, 'NAAM-A');
      await wisselStil(p);
      await p.waitForTimeout(1_500);
      vanB.laatLos();
      await zie(p, 'NAAM-B');
      expect(await beeldenMet(p, 'NAAM-A')).toBe(0);
    });
  });

  it('mislukt het profiel van B, dan zegt Vandaag dat, en rekent niet verder met dat van A', { timeout: 60_000 }, async () => {
    await met('/', (url, wie) => (wie === ANDER && isProfiel(url) ? 500 : null), async (p) => {
      await zie(p, nl['vandaag.eerste_titel']);
      await wisselStil(p);
      await zie(p, nl['vandaag.deel_mislukt']);
      expect(await beeldenMet(p, nl['vandaag.eerste_titel'])).toBe(0);
    });
  });

  // Een scherm in de stapel en een tabblad: die hangen aan twee verschillende navigators.
  it.each([
    { scherm: 'Beoordelen', pad: '/beoordelen', hoort: isWachtrij, vanA: 'WEEKDOEL-VAN-A', vanB: 'WEEKDOEL-VAN-B' },
    { scherm: 'Groep', pad: '/groep', hoort: isGroepenlijst, vanA: 'GROEP-VAN-A', vanB: 'GROEP-VAN-B' },
  ])('$scherm begint opnieuw en toont wat van B is', { timeout: 60_000 }, async ({ pad, hoort, vanA, vanB }) => {
    const laadt = vastgehouden();
    await met(pad, (url, wie) => (wie === ANDER && hoort(url) ? laadt.wacht : null), async (p) => {
      await zie(p, vanA);
      await wisselStil(p);
      await p.waitForTimeout(1_000);
      laadt.laatLos();
      await zie(p, vanB);
      expect(await beeldenMet(p, vanA)).toBe(0);
    });
  });

  it.each([
    { wat: 'de wachtrij', pad: '/beoordelen', hoort: isWachtrij, vanA: 'WEEKDOEL-VAN-A', vanB: 'WEEKDOEL-VAN-B' },
    { wat: 'het profiel', pad: '/profiel', hoort: isProfiel, vanA: 'NAAM-A', vanB: 'NAAM-B' },
  ])('een antwoord op $wat van A dat na de wissel binnenkomt, wordt weggegooid', { timeout: 60_000 }, async ({ pad, hoort, vanA, vanB }) => {
    const laat = vastgehouden();
    let gevraagd = 0;
    const antwoord: Antwoord = (url, wie) => {
      if (wie !== IK || !hoort(url)) return null;
      gevraagd += 1;
      return laat.wacht;
    };
    await met(pad, antwoord, async (p) => {
      for (let i = 0; i < 100 && gevraagd === 0; i++) await p.waitForTimeout(100);
      expect(gevraagd, 'A heeft niets gevraagd, dus er is geen laat antwoord').toBeGreaterThan(0);
      await wisselStil(p);
      await zie(p, vanB);
      laat.laatLos();
      await p.waitForTimeout(1_500);
      expect(await beeldenMet(p, vanA)).toBe(0);
      await zie(p, vanB);
    });
  });
});
