import { mkdirSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { nl } from '../../src/shared/i18n/nl';

import { CHROMIUM_VLAGGEN } from './lettertype';
import { bootsSupabaseNa, laadPlaywright, startServer, zoekExport, type Browser, type Pagina } from './nep-app';

/**
 * Terug vanuit Instellingen brengt je naar waar je via het menu vandaan kwam — QS8-905, op de echte export. Sinds
 * QS8-1038 loopt die weg via Profiel (zie `ROUTES`).
 *
 * 📏 **Live gemeten door U (23-12-2026):** Doelen, via het menu naar Instellingen, terug, en je stond op `/`.
 *    De menuknop navigeerde met `replace`: tussen twee tabbladen is dat juist (een tabwissel is geen stap), maar
 *    Instellingen staat buiten de tabbladen, in de stapel erboven, en daar wiste `replace` het tabblad waar je
 *    vandaan kwam. `canGoBack()` was dan onwaar en de knop viel terug op Vandaag. De keuze staat in
 *    `src/shared/ui/menunavigatie.ts`; deze test is de naad met de echte navigator.
 *
 * Met `MENU_AFDRUKKEN=<map>` maakt hij bij elke stap een afdruk, in uiterlijk B licht en C-baai donker.
 *
 * 📏 ROOD OP MAIN, 23-12-2026: deze test op een export van `d2f3bfc6` -> 8 van 8 rood op 390 en 1280, elke keer op de
 *    laatste terugstap (de url werd `/` in plaats van `/doelen`, `/groep` of `/profiel`). Met de reparatie 8 van 8
 *    groen. De grendel op de keuze zelf staat in `tests/beloftes/menu-navigatie.test.ts`.
 */

const EXPORT = zoekExport('MENU_EXPORT', process.env.MENU_EXPORT);
const pw = EXPORT === null ? null : laadPlaywright();
const AFDRUKKEN = process.env.MENU_AFDRUKKEN;

const UITERLIJKEN = [
  { naam: 'B-licht', rij: { stijl: 'b', kleurvariant: 'geen', weergave: 'licht' } },
  { naam: 'C-baai-donker', rij: { stijl: 'c', kleurvariant: 'baai', weergave: 'donker' } },
] as const;

interface Route {
  readonly naam: string;
  /** Stappen: `menu:<sleutel>` tikt in het menu, `rij:<tekst>` op een rij, `terug` op de terugknop. Elk met de url erna. */
  readonly stappen: readonly (readonly [string, string])[];
}

/**
 * Sinds QS8-1038 staat Instellingen niet meer in het menu: de onderdelen hangen onder Profiel, en een rij opent
 * `/instellingen/<id>` boven op de stapel. Dezelfde belofte als QS8-905, langs de weg die er nu is: menu, rij,
 * terug, en je staat weer waar je via het menu kwam.
 */
const ROUTES: readonly Route[] = [
  {
    naam: 'Doelen -> Profiel -> Meldingen -> terug',
    stappen: [
      ['menu:tab.profiel', '/profiel'],
      [`rij:${nl['instellingen.meldingen_titel']}`, '/instellingen/meldingen'],
      ['terug', '/profiel'],
    ],
  },
  {
    naam: 'Doelen -> Groep -> Profiel -> Account -> terug',
    stappen: [
      ['menu:tab.groep', '/groep'],
      ['menu:tab.profiel', '/profiel'],
      [`rij:${nl['instellingen.account_titel']}`, '/instellingen/account'],
      ['terug', '/profiel'],
    ],
  },
  {
    naam: 'Doelen -> Profiel -> Over jou -> terug -> Taal en tijd -> terug',
    stappen: [
      ['menu:tab.profiel', '/profiel'],
      [`rij:${nl['instellingen.overjou_titel']}`, '/instellingen/over-jou'],
      ['terug', '/profiel'],
      [`rij:${nl['instellingen.voorkeuren_titel']}`, '/instellingen/voorkeuren'],
      ['terug', '/profiel'],
    ],
  },
  {
    naam: 'Doelen -> Profiel -> Privacy -> menu Doelen',
    stappen: [
      ['menu:tab.profiel', '/profiel'],
      [`rij:${nl['instellingen.privacy_titel']}`, '/instellingen/privacy'],
      ['menu:tab.doelen', '/doelen'],
    ],
  },
];

const GEVALLEN = [390, 1280].flatMap((breedte) => ROUTES.map((route) => ({ breedte, route })));

async function stap(p: Pagina, wat: string): Promise<void> {
  if (wat === 'terug') {
    // De terugknop van een onderdeel draagt de naam van Profiel (`instellingenTerug`, QS8-1038), anders "Terug". De
    // stapel houdt het vorige scherm gemount, met zijn eigen knop: de bovenste staat als laatste in de DOM.
    const kaal = p.getByRole('button', { name: nl['nav.terug'], exact: true }).filter({ visible: true });
    const metNaam = p.getByRole('button', { name: nl['profiel.titel'], exact: true }).filter({ visible: true });
    await ((await metNaam.count()) > 0 ? metNaam : kaal).last().click();
    return;
  }
  const [soort, waarde] = wat.split(/:(.*)/s) as [string, string];
  if (soort === 'menu') {
    const naam = nl[waarde as keyof typeof nl];
    const link = p.getByRole('link', { name: naam, exact: true }).filter({ visible: true });
    // Smal is het menu een uitklaprij (QS8-705): eerst openen.
    if ((await link.count()) === 0) {
      await p.getByRole('button', { name: `${nl['tab.navigatie']}:`, exact: false }).filter({ visible: true }).first().click();
    }
    await link.first().click();
    return;
  }
  await p.getByText(waarde, { exact: true }).filter({ visible: true }).first().click();
}

async function wachtOpPad(p: Pagina, pad: string): Promise<string> {
  for (let i = 0; i < 50 && new URL(p.url()).pathname !== pad; i++) await p.waitForTimeout(100);
  return new URL(p.url()).pathname;
}

describe.skipIf(pw === null)('terug na een stap via het menu', () => {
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

  it.each(GEVALLEN)('$route.naam op $breedte breed', { timeout: 90_000 }, async ({ breedte, route }) => {
    for (const uiterlijk of AFDRUKKEN === undefined ? UITERLIJKEN.slice(0, 1) : UITERLIJKEN) {
      const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: breedte, height: 900 } });
      try {
        await bootsSupabaseNa(context, basis, () => null);
        await zetUiterlijk(context, uiterlijk.rij);
        const p = await context.newPage();
        const fouten: string[] = [];
        p.on('pageerror', (e) => fouten.push(e.message));
        await p.goto(`${basis}/doelen`, { waitUntil: 'load' });
        await p.getByText(nl['tab.doelen'], { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 15_000 });
        const map = AFDRUKKEN === undefined ? null : join(AFDRUKKEN, `${breedte}-${uiterlijk.naam}-${route.naam.replace(/[^a-z]+/gi, '_')}`);
        if (map !== null) mkdirSync(map, { recursive: true });
        if (map !== null) await p.screenshot({ path: join(map, '0-doelen.png') });
        let i = 1;
        for (const [wat, verwacht] of route.stappen) {
          await stap(p, wat);
          expect(await wachtOpPad(p, verwacht), `na "${wat}"`).toBe(verwacht);
          await p.waitForTimeout(300);
          if (map !== null) await p.screenshot({ path: join(map, `${i++}-${wat.replace(/[^a-z]+/gi, '_')}.png`) });
        }
        expect(fouten).toEqual([]);
      } finally {
        await context.close();
      }
    }
  });
});

/** Het uiterlijk komt uit `gebruikersvoorkeuren`; een latere route gaat bij Playwright vóór die van het harnas. */
async function zetUiterlijk(
  context: Parameters<typeof bootsSupabaseNa>[0],
  rij: { readonly stijl: string; readonly kleurvariant: string; readonly weergave: string },
): Promise<void> {
  const body = JSON.stringify({ ...rij, dichtheid: 'ruim', emoji: true, bijgewerkt_op: '2026-12-23T00:00:00Z' });
  await context.route('**/gebruikersvoorkeuren**', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body });
  });
}
