import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CHROMIUM_VLAGGEN } from './lettertype';
import { bootsSupabaseNa, IK, isProfiel, laadPlaywright, startServer, zoekExport, type Browser, type Context } from './nep-app';

/**
 * Een antwoord wijzigen op de samenvatting van de vragenlijst houdt je daar — QS8-1036.
 *
 * ⚠️ **Op de echte export, met de echte navigator en het echte `useVragenlijst`.** De rendertest
 *    (`tests/render/vragenlijst-samenvatting-wijzigen.test.ts`) toetst het component; hier staat de naad: de route,
 *    de stap en het bewaren samen. Vóór QS8-1036 zette een tik op een antwoord de stap terug naar zijn vraag, en dan
 *    stond hier "Stap 1 van 10" in plaats van de samenvatting.
 *
 * ⚠️ **En pas "Bewaren en verder" schrijft** (V4 (a)): tot die knop gaat er geen PATCH naar `profiles`, en daarna
 *    één met wat er op de samenvatting gewijzigd is.
 *
 * Zonder verse export meet hij niets en zegt hij dat; met `VRAGENLIJST_EXPORT` gezet werpt hij dan.
 *
 * IJKING — met de hand, 23-12-2026: in `Samenvatting.tsx` de `onKies` van de tijdregel vervangen door
 *   `() => onWijzig(TIJD)` en opnieuw gebouwd → 'de route en de samenvatting blijven staan' rood (de kop weg, de
 *   stapteller in beeld). Teruggezet en opnieuw gebouwd → groen.
 */

const EXPORT = zoekExport('VRAGENLIJST_EXPORT', process.env.VRAGENLIJST_EXPORT);
const pw = EXPORT === null ? null : laadPlaywright();

/** Een profiel met alle vijf de vragen beantwoord: dan begint de vragenlijst bij de samenvatting. */
const PROFIEL = {
  id: IK,
  display_name: 'NAAM-A',
  avatar_url: null,
  tz: 'Europe/Amsterdam',
  week_start_day: 1,
  locale: 'nl',
  created_at: '2026-01-01T00:00:00Z',
  onboarded_at: '2026-01-01T00:00:00Z',
  wants_own_goal: true,
  focus_areas: ['fitness'],
  minutes_per_day: 15,
  when_i_do_it: 'morning',
  what_breaks_it: ['forget'],
  feeling: 'calm',
  feeling_own: null,
};

interface Plek { first: () => Plek; click: (o?: { timeout?: number }) => Promise<void>; count: () => Promise<number>; waitFor: (o: { timeout: number }) => Promise<void> }
interface Pagina {
  goto: (url: string, o?: { waitUntil?: string }) => Promise<unknown>;
  url: () => string;
  getByText: (t: string | RegExp, o?: { exact: boolean }) => Plek;
  getByRole: (rol: string, o: { name: string | RegExp; exact?: boolean }) => Plek;
  waitForTimeout: (ms: number) => Promise<void>;
}
interface Verzoek { url: () => string; method: () => string; postData: () => string | null; headers: () => Record<string, string> }
interface Route { request: () => Verzoek; fallback: () => Promise<void>; fulfill: (o: { status: number; headers: Record<string, string>; body?: string }) => Promise<void> }
interface MetRoute { route: (p: string, f: (r: Route) => Promise<void>) => Promise<void>; newPage: () => Promise<Pagina>; close: () => Promise<void> }

const KOP = 'Dit heb je me verteld';
const VRAGENLIJSTKOLOMMEN = ['focus_areas', 'minutes_per_day', 'when_i_do_it', 'what_breaks_it', 'feeling', 'feeling_own'];

describe.skipIf(pw === null)('vragenlijst: wijzigen op de samenvatting (QS8-1036)', () => {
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

  it('de route en de samenvatting blijven staan, en pas "Bewaren en verder" schrijft', { timeout: 60_000 }, async () => {
    const echt = await browser.newContext({ locale: 'nl-NL', viewport: { width: 390, height: 900 } });
    const context = echt as unknown as MetRoute;
    const schrijfacties: string[] = [];
    try {
      await bootsSupabaseNa(echt as Context, basis, () => null);
      // Later geregistreerd gaat voor: het profiel met antwoorden, en elke schrijfactie op `profiles` onthouden.
      await context.route('**/rest/v1/**', async (r) => {
        const v = r.request();
        const json = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
        if (v.method() === 'PATCH' && v.url().includes('/rest/v1/profiles')) {
          // Alleen wat de vragenlijst schrijft; de app zet daarnaast zelf de tijdzone van het apparaat.
          if (VRAGENLIJSTKOLOMMEN.some((k) => (v.postData() ?? '').includes(`"${k}"`))) schrijfacties.push(v.postData() ?? '');
          return r.fulfill({ status: 200, headers: json, body: JSON.stringify([{ id: IK }]) });
        }
        if (v.method() === 'GET' && isProfiel(v.url())) {
          const enkel = (v.headers()['accept'] ?? '').includes('pgrst.object');
          return r.fulfill({ status: 200, headers: json, body: JSON.stringify(enkel ? PROFIEL : [PROFIEL]) });
        }
        return r.fallback();
      });

      const p = await context.newPage();
      await p.goto(`${basis}/onboarding/vragenlijst`, { waitUntil: 'load' });
      await p.getByText(KOP).first().waitFor({ timeout: 15_000 });
      const pad = new URL(p.url()).pathname;

      // Focus: openen, een gebied erbij vinken.
      await p.getByRole('button', { name: /^Waar wil je je op richten\?: / }).first().click();
      await p.getByRole('checkbox', { name: 'Voeding', exact: true }).first().click();
      // Tijd: openen en een andere keuze.
      await p.getByRole('button', { name: /^Hoeveel tijd kun je eerlijk geven\?: / }).first().click();
      await p.getByRole('radio', { name: 'Een uur of meer', exact: true }).first().click();
      await p.waitForTimeout(300);

      expect(new URL(p.url()).pathname, 'de route veranderde').toBe(pad);
      expect(await p.getByText(KOP).count(), 'de samenvatting is weg').toBe(1);
      expect(await p.getByText(/^Vraag \d+ van \d+$/).count(), 'er staat weer een vraag').toBe(0);
      expect(schrijfacties, 'er werd al bewaard vóór "Bewaren en verder"').toEqual([]);

      await p.getByRole('button', { name: 'Bewaren en verder', exact: true }).first().click();
      for (let i = 0; i < 50 && schrijfacties.length === 0; i++) await p.waitForTimeout(100);
      const eerste = JSON.parse(schrijfacties[0] ?? '{}') as { focus_areas?: string[]; minutes_per_day?: number };
      expect(eerste.focus_areas).toEqual(['fitness', 'nutrition']);
      expect(eerste.minutes_per_day).toBe(60);
    } finally {
      await context.close();
    }
  });
});
