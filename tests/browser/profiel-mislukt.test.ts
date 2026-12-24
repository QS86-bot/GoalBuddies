import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { nl } from '../../src/shared/i18n/nl';

import { CHROMIUM_VLAGGEN } from './lettertype';
import { bootsSupabaseNa, isProfiel, laadPlaywright, startServer, zoekExport, type Antwoord, type Browser, type Pagina } from './nep-app';

/**
 * Laadt het profiel niet, dan zegt elk scherm dat ervan afhangt dat — QS8-950.
 *
 * ⚠️ **Op de echte export en niet op `MetProfiel` alleen.** Het onderdeel kan kloppen
 *    terwijl een scherm het vergeet; dat is precies hoe Vandaag aan een spinner zonder
 *    einde kwam. Komt er een scherm bij dat zonder profiel niets kan, zet het hier bij.
 */

const FOUT = nl['onboarding.profiel_leeg_titel'];
// Vandaag bundelt (K28): daar staat de ene zin van het scherm en niet die van `MetProfiel`.
const FOUT_VANDAAG = nl['vandaag.deel_mislukt'];
const IDEE = '44444444-4444-4444-8444-444444444444';

/** Schermen die zonder profiel niet verder kunnen. `eigen`: tekst die er zonder profiel nooit mag staan. */
const SCHERMEN = [
  { pad: '/', eigen: nl['vandaag.eerste_titel'] },
  { pad: '/overzicht', eigen: null },
  { pad: '/statistiek', eigen: null },
  { pad: '/prestaties', eigen: null },
  { pad: '/doel/nieuw', eigen: 'Doel aanmaken' },
  { pad: '/doel/plan', eigen: null },
  { pad: `/doel/belofte/${IDEE}`, eigen: null },
] as const;

const EXPORT = zoekExport('PROFIEL_EXPORT', process.env.PROFIEL_EXPORT);
const pw = EXPORT === null ? null : laadPlaywright();

describe.skipIf(pw === null)('het profiel laadt niet', () => {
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
  const aantal = (p: Pagina, tekst: string) => p.getByText(tekst).filter({ visible: true }).count();
  const draait = (p: Pagina) => p.getByRole('progressbar').filter({ visible: true }).count();
  // De laatste: op Prestaties heeft de XP-kaart erboven een eigen knop met dezelfde naam.
  const herlaad = (p: Pagina) => p.getByRole('button', { name: 'Opnieuw proberen', exact: true }).filter({ visible: true }).last();

  it.each(SCHERMEN)('$pad: een foutstaat met herlaadknop, die ook herstelt', { timeout: 40_000 }, async ({ pad, eigen }) => {
    let stuk = true;
    const fout = pad === '/' ? FOUT_VANDAAG : FOUT;
    await met(pad, (url) => (stuk && isProfiel(url) ? 500 : null), async (p) => {
      await p.getByText(fout).filter({ visible: true }).first().waitFor({ timeout: 10_000 });
      await p.waitForTimeout(500);
      expect(await draait(p), 'er draait nog een spinner').toBe(0);
      if (eigen !== null) expect(await aantal(p, eigen), `"${eigen}" zonder profiel`).toBe(0);

      stuk = false;
      await herlaad(p).click({ timeout: 5_000 });
      for (let i = 0; i < 50 && (await aantal(p, fout)) + (await draait(p)) > 0; i++) await p.waitForTimeout(100);
      expect(await aantal(p, fout), 'de herlaadknop herstelde niets').toBe(0);
      expect(await draait(p)).toBe(0);
    });
  });

  // ⚠️ Vijftien seconden is de timeout van `src/lib/supabase.ts`. Wordt een verlopen verzoek weer
  //    herhaald, dan duurt dit 67 s en is deze toets rood.
  it('/: geeft het profiel geen antwoord, dan eerst een spinner en na de timeout de foutstaat', { timeout: 60_000 }, async () => {
    await met('/', (url) => (isProfiel(url) ? 'hangt' : null), async (p) => {
      await p.waitForTimeout(3_000);
      expect(await draait(p)).toBeGreaterThan(0);
      expect(await aantal(p, nl['vandaag.eerste_titel'])).toBe(0);
      await p.getByText(FOUT_VANDAAG).filter({ visible: true }).first().waitFor({ timeout: 20_000 });
      expect(await draait(p)).toBe(0);
      expect(await herlaad(p).count()).toBe(1);
    });
  });

  it('/groep heeft het profiel niet nodig en blijft gewoon werken', { timeout: 30_000 }, async () => {
    await met('/groep', (url) => (isProfiel(url) ? 500 : null), async (p) => {
      await p.getByText('GROEP-VAN-A').filter({ visible: true }).first().waitFor({ timeout: 10_000 });
      expect((await aantal(p, FOUT)) + (await aantal(p, FOUT_VANDAAG))).toBe(0);
    });
  });
});
