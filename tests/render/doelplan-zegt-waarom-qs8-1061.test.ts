// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * /doel/plan: een uitgeschakelde knop zegt waarom, en de verplichte datum heeft geen wisknop — QS8-1061, punt 9 en 10.
 *
 * ⚠️ De opstelling is die van `doelplan-vraagt-eerst.test.ts`: de echte `@/modules/ai` met een nep-Supabase eronder.
 */
vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: vi.fn(),
    functions: { invoke: vi.fn() },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 }, loading: false }),
  userClock: () => ({ tz: 'Europe/Amsterdam', weekStartDay: 1 }),
}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

async function open(): Promise<GerenderdScherm> {
  const { default: Scherm } = await import('../../app/doel/plan');
  return renderScherm(Scherm);
}

async function typ(tekst: string): Promise<void> {
  const veld = document.querySelector('textarea');
  if (veld === null) throw new Error('Geen tekstveld.');
  const zet = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  await act(async () => {
    zet.call(veld, tekst);
    veld.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function tik(el: Element | undefined | null, wat: string): Promise<void> {
  if (!el) throw new Error(`Niet gevonden: ${wat}`);
  await act(async () => (el as HTMLElement).click());
}

async function kiesDatum(): Promise<void> {
  await tik(document.querySelector(`[aria-label^="${t('plan.wanneer')}"][role="button"]`), 'de datumknop');
  await tik(document.querySelector(`[aria-label="${t('datumkeuze.volgende_maand')}"]`), 'volgende maand');
  const dagen = [...document.querySelectorAll('[role="button"]')].filter((e) => /^\d{1,2}$/.test(e.textContent ?? ''));
  await tik(dagen.at(-1), 'een dag');
}

const tekst = () => document.body.textContent ?? '';
const redenen = ['plan.ontbreekt_zin', 'plan.ontbreekt_datum', 'gevoelig.kies_eerst'] as const;
const getoond = () => redenen.filter((k) => tekst().includes(t(k)));

afterEach(ruimAllesOp);

describe('/doel/plan zegt waarom "Maak mijn plan" uit staat', () => {
  it('noemt telkens alleen de eerste stap die ontbreekt, en niets meer als alles er is', async () => {
    await open();
    expect(getoond()).toEqual(['plan.ontbreekt_zin']);

    await typ('ab');
    expect(getoond()).toEqual(['plan.ontbreekt_zin']);

    await typ('Een marathon lopen');
    expect(getoond()).toEqual(['plan.ontbreekt_datum']);

    await kiesDatum();
    expect(getoond()).toEqual(['gevoelig.kies_eerst']);

    await tik(
      [...document.querySelectorAll('[role="radio"]')].find((e) => e.textContent === t('gevoelig.nee')),
      'het antwoord nee',
    );
    expect(getoond()).toEqual([]);
  });

  // ⚠️ De wisknop staat in het geopende kalenderpaneel, en dat sluit na een keuze. Dus: kiezen, opnieuw openen, kijken.
  //    Een eerste versie keek na het sluiten en bleef groen met `optioneel` terug (ijking QS8-1061, P10).
  it('de verplichte datum heeft geen wisknop, ook niet als er een datum staat', async () => {
    await open();
    await typ('Een marathon lopen');
    await kiesDatum();
    await tik(document.querySelector(`[aria-label^="${t('plan.wanneer')}"][role="button"]`), 'de datumknop');
    expect(document.querySelector(`[aria-label="${t('datumkeuze.volgende_maand')}"]`)).not.toBeNull();
    expect(document.querySelector(`[aria-label="${t('datumkeuze.wissen')}"]`)).toBeNull();
  });
});
