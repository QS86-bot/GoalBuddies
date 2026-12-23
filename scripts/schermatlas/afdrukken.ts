import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import type { Browser, BrowserContext, Page } from 'playwright';

import { nl } from '../../src/shared/i18n/nl';
import { startServer } from '../../tests/browser/nep-app';

import { ID } from './ids';
import { bootsNa, type Dataset, type Stand } from './nepserver';
import { metVoorkeur, nieuw, actief, onboarding } from './werelden';
import { routes, type Scherm } from './routes';

/**
 * De afdruklus van de schermatlas — QS8-1043. Ingang en uitleg: `scripts/schermatlas.mjs`.
 */

export type UiterlijkKeuze = 'B' | 'C-baai';
export type Modus = 'licht' | 'donker';
export interface Variant { readonly uiterlijk: UiterlijkKeuze; readonly modus: Modus; readonly breedte: 390 | 1280 }

/** Welke wereld en welke stand van de server een afdruk toont. */
export type Staat = 'actief' | 'nieuw' | 'laadt' | 'fout' | 'actief-toelichting' | 'actief-uitklap' | 'zonder-sessie' | `onboarding-${number}`;

export interface Afdruk {
  readonly sleutel: string;
  readonly route: string;
  readonly adres: string;
  readonly bron: string;
  readonly staat: Staat;
  readonly variant: Variant;
  readonly bestand: string;
  /** Waar de pagina na het laden stond: wijkt dat af van `adres`, dan stuurde de app door. */
  readonly landde: string;
  readonly fouten: readonly string[];
  readonly vangnet: boolean;
}

export interface Opties {
  readonly export: string;
  readonly uit: string;
  readonly alleen: RegExp | null;
  readonly parallel: number;
  readonly varianten: readonly Variant[];
}

/** 23-12-2026 09:30 in Amsterdam, een woensdag: elke run ziet dezelfde dag, zodat twee versies te vergelijken zijn. */
export const NU = new Date('2026-12-23T08:30:00Z');

const HOOGTE = { 390: 844, 1280: 800 } as const;
const MAX_HOOGTE = 7000;

/** Wacht tot de nagebootste verzoeken stil zijn, en de lettertypen er zijn. */
async function wachtOpRust(p: Page, staat: Staat): Promise<void> {
  if (staat === 'laadt') {
    await p.waitForTimeout(2500);
    return;
  }
  await p.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
  await p.evaluate(() => document.fonts.ready.then(() => undefined));
  await p.waitForTimeout(700);
}

/** De hoogte van de inhoud: React Native Web scrolt in een eigen element, niet in het document. */
function inhoudshoogte(p: Page): Promise<number> {
  return p.evaluate(() => {
    let hoogste = document.documentElement.scrollHeight;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
      const stijl = getComputedStyle(el);
      if (!/(auto|scroll)/.test(stijl.overflowY) || el.clientHeight < 200) continue;
      if (el.scrollHeight > el.clientHeight) hoogste = Math.max(hoogste, el.scrollHeight + (window.innerHeight - el.clientHeight));
    }
    return hoogste;
  });
}

/**
 * Drukt de pagina af over de volle hoogte van de inhoud en bewaart het beeld onder zijn eigen inhoud: twee gelijke
 * beelden zijn één bestand. Zo komt een laadstaat die op twintig schermen hetzelfde is één keer in de atlas, en
 * draagt een scherm dat tussen twee runs niet veranderde dezelfde naam (de vergelijking in `index-html.ts`).
 */
async function druk(p: Page, variant: Variant, map: string): Promise<string> {
  const hoogte = Math.min(MAX_HOOGTE, Math.max(HOOGTE[variant.breedte], await inhoudshoogte(p)));
  await p.setViewportSize({ width: variant.breedte, height: hoogte });
  await p.waitForTimeout(300);
  const beeld = await p.screenshot({ type: 'jpeg', quality: 72, animations: 'disabled' });
  await p.setViewportSize({ width: variant.breedte, height: HOOGTE[variant.breedte] });
  const naam = `${createHash('sha256').update(beeld).digest('hex').slice(0, 16)}.jpg`;
  if (!existsSync(join(map, naam))) writeFileSync(join(map, naam), beeld);
  return naam;
}

export const variantNaam = (v: Variant): string => `${v.uiterlijk}-${v.modus}-${v.breedte}`;

async function vangnetZichtbaar(p: Page): Promise<boolean> {
  return (await p.getByText(nl['vangnet.kop'], { exact: true }).filter({ visible: true }).count()) > 0;
}

interface Werk { readonly variant: Variant; readonly staat: Staat; readonly schermen: readonly Scherm[] }

async function nieuweContext(browser: Browser, basis: string, werk: Werk): Promise<BrowserContext> {
  const context = await browser.newContext({
    locale: 'nl-NL',
    timezoneId: 'Europe/Amsterdam',
    viewport: { width: werk.variant.breedte, height: HOOGTE[werk.variant.breedte] },
    deviceScaleFactor: 2,
    colorScheme: werk.variant.modus === 'licht' ? 'light' : 'dark',
  });
  // ⚠️ `install` + `resume` en niet `setFixedTime`: de klok begint op `NU` en loopt dan gewoon door. 📏 Met een
  //    stilstaande `Date.now()` bleef de opkomst van de kaarten op Vandaag (RN Animated rekent met `Date.now()`)
  //    voorgoed op doorzichtigheid 0, en stond er een lege pagina in de atlas.
  await context.clock.install({ time: NU });
  await context.clock.resume();
  const { data, stand, sessie } = wereldVoor(werk);
  await bootsNa(context, basis, metVoorkeur(data, werk.variant), stand, sessie);
  return context;
}

function wereldVoor(werk: Werk): { data: Dataset; stand: Stand; sessie: string | null } {
  const stand: Stand = werk.staat === 'laadt' ? 'laadt' : werk.staat === 'fout' ? 'fout' : 'gewoon';
  if (werk.staat === 'zonder-sessie') return { data: nieuw(), stand, sessie: null };
  if (werk.staat.startsWith('onboarding')) return { data: onboarding(), stand, sessie: ID.ik };
  return { data: werk.staat === 'nieuw' ? nieuw() : actief(), stand, sessie: ID.ik };
}

export { druk, wachtOpRust, vangnetZichtbaar, nieuweContext, routes };
export type { Werk };

/** Alle varianten die de opdracht vraagt: twee uiterlijken, twee modi, twee breedtes. */
export function alleVarianten(): Variant[] {
  const uit: Variant[] = [];
  for (const uiterlijk of ['B', 'C-baai'] as const) {
    for (const modus of ['licht', 'donker'] as const) {
      uit.push({ uiterlijk, modus, breedte: 390 }, { uiterlijk, modus, breedte: 1280 });
    }
  }
  return uit;
}

/** Start de server op de export en geeft zijn adres. */
export async function serveer(map: string): Promise<{ basis: string; stop: () => void }> {
  const server = startServer(map);
  await new Promise<void>((klaar) => server.once('listening', () => klaar()));
  const basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { basis, stop: () => { server.closeAllConnections(); server.close(); } };
}

export function schrijfManifest(uit: string, afdrukken: readonly Afdruk[], extra: Record<string, unknown>): void {
  mkdirSync(uit, { recursive: true });
  writeFileSync(join(uit, 'manifest.json'), `${JSON.stringify({ ...extra, afdrukken }, null, 1)}\n`);
}
