import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Browser, Page } from 'playwright';

import { nl } from '../../src/shared/i18n/nl';

import {
  alleVarianten,
  druk,
  nieuweContext,
  routes,
  schrijfManifest,
  serveer,
  vangnetZichtbaar,
  variantNaam,
  wachtOpRust,
  type Afdruk,
  type Opties,
  type Staat,
  type Werk,
} from './afdrukken';
import type { Scherm } from './routes';

/**
 * Wat er per variant gedrukt wordt, en in welke volgorde — QS8-1043. Ingang en uitleg: `scripts/schermatlas.mjs`.
 */

/** Routes die zonder sessie bedoeld zijn: met een sessie stuurt de app ze door. */
const ZONDER_SESSIE = new Set(['/aanmelden', '/uitnodiging/[code]', '/proefplan']);

interface Ronde { readonly page: Page; readonly werk: Werk; readonly basis: string; readonly uit: string; readonly afdrukken: Afdruk[] }

async function leg(r: Ronde, scherm: Scherm, staat: Staat, fouten: string[]): Promise<void> {
  const bestand = await druk(r.page, r.werk.variant, join(r.uit, 'afdrukken'));
  r.afdrukken.push({
    sleutel: scherm.sleutel,
    route: scherm.route,
    adres: scherm.adres,
    bron: scherm.bron,
    staat,
    variant: r.werk.variant,
    bestand: `afdrukken/${bestand}`,
    landde: new URL(r.page.url()).pathname,
    fouten: [...fouten],
    vangnet: await vangnetZichtbaar(r.page),
  });
}

/** Klikt het eerste zichtbare element dat aan `kies` voldoet; `false` als er geen is. */
async function open(p: Page, kies: string): Promise<boolean> {
  const plek = p.locator(kies).filter({ visible: true }).first();
  if ((await plek.count()) === 0) return false;
  await plek.click({ timeout: 3000 }).catch(() => undefined);
  await p.waitForTimeout(600);
  return true;
}

/** De open toestanden: de eerste Toelichting, en de eerste uitklaplijst of meer-knop. */
async function openToestanden(r: Ronde, scherm: Scherm, fouten: string[]): Promise<void> {
  if (await open(r.page, '[data-testid="toelichting"] [role="button"]')) await leg(r, scherm, 'actief-toelichting', fouten);
  await r.page.goto(`${r.basis}${scherm.adres}`, { waitUntil: 'load' });
  await wachtOpRust(r.page, 'actief');
  if (await open(r.page, '[aria-expanded="false"]')) await leg(r, scherm, 'actief-uitklap', fouten);
}

async function scherm(r: Ronde, s: Scherm): Promise<void> {
  const fouten: string[] = [];
  const luister = (e: Error) => fouten.push(e.message);
  r.page.on('pageerror', luister);
  try {
    await r.page.goto(`${r.basis}${s.adres}`, { waitUntil: 'load' });
    await wachtOpRust(r.page, r.werk.staat);
    await leg(r, s, r.werk.staat, fouten);
    if (r.werk.staat === 'actief') await openToestanden(r, s, fouten);
  } catch (fout) {
    process.stderr.write(`⚠ schermatlas: ${s.adres} (${r.werk.staat}, ${variantNaam(r.werk.variant)}): ${String(fout)}\n`);
  } finally {
    r.page.off('pageerror', luister);
  }
}

/** Routes die alleen een account zonder afgeronde onboarding ziet: de onboardingreeks drukt ze af. */
const ALLEEN_ONBOARDING = new Set(['/onboarding/uitleg', '/onboarding/profiel']);

/** De knop van de uitleg: "Verder", en op de laatste stap "Aan de slag". */
const VERDER = new RegExp(`^(${nl['onboarding.verder']}|${nl['onboarding.aan_de_slag']})$`);

/** De onboarding van begin tot eind: elke stap van de uitleg, dan het profiel. */
async function onboardingReeks(r: Ronde, schermen: readonly Scherm[]): Promise<void> {
  const uitleg = schermen.find((s) => s.route === '/onboarding/uitleg');
  const profiel = schermen.find((s) => s.route === '/onboarding/profiel');
  if (uitleg === undefined || profiel === undefined) return;
  await r.page.goto(`${r.basis}${uitleg.adres}`, { waitUntil: 'load' });
  let stap = 1;
  for (; stap <= 8 && r.page.url().includes('/onboarding/uitleg'); stap += 1) {
    await wachtOpRust(r.page, 'actief');
    await leg(r, uitleg, `onboarding-${stap}`, []);
    await r.page.getByText(VERDER).first().click({ timeout: 3000 }).catch(() => undefined);
  }
  await wachtOpRust(r.page, 'actief');
  await leg(r, profiel, `onboarding-${stap}`, []);
}

async function draaiWerk(browser: Browser, basis: string, uit: string, werk: Werk, afdrukken: Afdruk[]): Promise<void> {
  const context = await nieuweContext(browser, basis, werk);
  try {
    const page = await context.newPage();
    const r: Ronde = { page, werk, basis, uit, afdrukken };
    if (werk.staat.startsWith('onboarding')) {
      await onboardingReeks(r, werk.schermen);
      return;
    }
    for (const s of werk.schermen) await scherm(r, s);
  } finally {
    await context.close();
  }
}

function werkVoor(schermen: readonly Scherm[], opties: Opties): Werk[] {
  const met = schermen.filter((s) => !ZONDER_SESSIE.has(s.route) && !ALLEEN_ONBOARDING.has(s.route));
  const zonder = schermen.filter((s) => ZONDER_SESSIE.has(s.route));
  const uit: Werk[] = [];
  for (const variant of opties.varianten) {
    for (const staat of ['actief', 'nieuw', 'laadt', 'fout'] as const) uit.push({ variant, staat, schermen: met });
    uit.push({ variant, staat: 'zonder-sessie', schermen: zonder }, { variant, staat: 'onboarding-0', schermen });
  }
  return uit;
}

/** Draait de hele atlas en schrijft `manifest.json` naast de afdrukken. */
export async function draaiAtlas(browser: Browser, wortel: string, opties: Opties): Promise<Afdruk[]> {
  const schermen = routes(wortel).filter((s) => opties.alleen === null || opties.alleen.test(s.adres));
  mkdirSync(join(opties.uit, 'afdrukken'), { recursive: true });
  const { basis, stop } = await serveer(opties.export);
  const afdrukken: Afdruk[] = [];
  const rij = werkVoor(schermen, opties);
  try {
    const lopers = Array.from({ length: opties.parallel }, async () => {
      for (let werk = rij.shift(); werk !== undefined; werk = rij.shift()) {
        await draaiWerk(browser, basis, opties.uit, werk, afdrukken);
        process.stdout.write(`  ${werk.staat} ${variantNaam(werk.variant)} klaar (${afdrukken.length} afdrukken)\n`);
      }
    });
    await Promise.all(lopers);
  } finally {
    stop();
  }
  return afdrukken;
}

export { alleVarianten, schrijfManifest };

/**
 * Hulp bij het vullen van de wereld: opent één adres als actieve gebruiker (B, licht, 390) en schrijft elk verzoek
 * aan de nagebootste Supabase op, met wat er terugkwam, plus elke paginafout en waar de pagina eindigde.
 */
export async function toonVerzoeken(browser: Browser, opties: Opties, adres: string): Promise<void> {
  const { basis, stop } = await serveer(opties.export);
  const werk: Werk = { variant: opties.varianten[0]!, staat: 'actief', schermen: [] };
  const context = await nieuweContext(browser, basis, werk);
  try {
    const p = await context.newPage();
    p.on('pageerror', (e) => process.stdout.write(`FOUT ${e.message}\n`));
    p.on('response', async (r) => {
      if (r.url().startsWith(basis)) return;
      const tekst = await r.text().catch(() => '');
      const verzoek = r.request();
      process.stdout.write(`${verzoek.method()} ${decodeURIComponent(r.url()).replace(/^https?:\/\/[^/]+/, '')} ${verzoek.postData() ?? ''}\n  -> ${tekst.slice(0, 160)}\n`);
    });
    await p.goto(`${basis}${adres}`, { waitUntil: 'load' });
    await wachtOpRust(p, 'actief');
    process.stdout.write(`EINDE op ${new URL(p.url()).pathname}${(await vangnetZichtbaar(p)) ? ' (vangnet zichtbaar)' : ''}\n`);
  } finally {
    await context.close();
    stop();
  }
}
