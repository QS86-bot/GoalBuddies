// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, router, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * Eerst de gezondheidsvraag, dan pas de AI — QS8-965, besluit h16 (a).
 *
 * ⚠️ De spy zit op de Supabase-client en niet op `vraagPlan()`: `@/modules/ai` is hier de echte. Zo telt elke weg van dit
 *    scherm naar de AI mee, ook een die iemand er later naast bouwt.
 *
 * IJKING: de tabel in `docs/decisions/2026-12-22-eerst-de-vraag-dan-de-ai.md`.
 */
const spies = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }));

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: (...a: unknown[]) => spies.rpc(...a),
    functions: { invoke: (...a: unknown[]) => spies.invoke(...a) },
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

const ZIN = 'Stoppen met drinken';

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

/** Kiest de laatste dag van volgende maand: altijd in de toekomst. */
async function kiesDatum(): Promise<void> {
  await tik(document.querySelector(`[aria-label^="${t('plan.wanneer')}"][role="button"]`), 'de datumknop');
  await tik(document.querySelector(`[aria-label="${t('datumkeuze.volgende_maand')}"]`), 'volgende maand');
  const dagen = [...document.querySelectorAll('[role="button"]')].filter((e) => /^\d{1,2}$/.test(e.textContent ?? ''));
  await tik(dagen.at(-1), 'een dag');
}

const antwoord = (label: string) =>
  tik([...document.querySelectorAll('[role="radio"]')].find((e) => e.textContent === label), `het antwoord ${label}`);

async function vulIn(): Promise<void> {
  await typ(ZIN);
  await kiesDatum();
}

async function ingevuld(): Promise<GerenderdScherm> {
  const s = await open();
  await vulIn();
  return s;
}

const naarDeAi = () => spies.rpc.mock.calls.length + spies.invoke.mock.calls.length;

beforeEach(async () => {
  const { AccessibilityInfo } = await import('react-native');
  // jsdom heeft geen matchMedia; zonder dit geeft de Wachtbalk bij het opruimen een fout.
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => {} } as never);
  Object.assign(router, { canGoBack: () => false });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  spies.rpc.mockReset().mockResolvedValue({ data: { ok: true, job_id: 'j-1' }, error: null });
  spies.invoke.mockReset().mockResolvedValue({ data: null, error: null });
});
afterEach(() => {
  ruimAllesOp();
  vi.useRealTimers();
});

describe('zonder antwoord gaat er niets naar de AI', () => {
  it('er is geen voorselectie, en geen enkele knop verstuurt iets', async () => {
    const s = await open();
    // Vóór het typen kijken: typen wist het antwoord, en verbergt dan een voorselectie.
    expect(document.querySelectorAll('[role="radio"][aria-checked="true"]')).toHaveLength(0);
    await vulIn();
    expect(s.isUitgeschakeld(t('plan.maak'))).toBe(true);

    // Ook langs de knop heen: elke knop één keer, uitgeschakeld of niet.
    for (const naam of s.knoppen().filter((n) => n !== '')) {
      const el = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find((e) => e.textContent === naam);
      if (el) await act(async () => el.click());
    }
    expect(naarDeAi()).toBe(0);
  });

  it('bij ja verstuurt het antwoord zelf niets, en de gewone knop is er niet', async () => {
    const s = await ingevuld();
    await antwoord(t('gevoelig.ja'));
    expect(s.knoppen()).not.toContain(t('plan.maak'));
    expect(s.tekst()).toContain('Anthropic');
    expect(naarDeAi()).toBe(0);
  });

  it('een andere zin vraagt een nieuw antwoord', async () => {
    const s = await ingevuld();
    await antwoord(t('gevoelig.nee'));
    expect(s.isUitgeschakeld(t('plan.maak'))).toBe(false);
    await typ('Van de alcohol af');
    expect(s.isUitgeschakeld(t('plan.maak'))).toBe(true);
    expect(document.querySelectorAll('[role="radio"][aria-checked="true"]')).toHaveLength(0);
  });
});

describe('met antwoord', () => {
  it('nee: de AI mag, en de job draagt dat antwoord', async () => {
    const s = await ingevuld();
    await antwoord(t('gevoelig.nee'));
    await s.klik(t('plan.maak'));
    expect(spies.rpc).toHaveBeenCalledTimes(1);
    expect(spies.rpc.mock.calls[0]![1]).toMatchObject({ p_kind: 'plan', p_input: { zin: ZIN, toestemming: 'niet_gevoelig' } });
  });

  it('liever niet telt als een gewoon doel: de AI mag zonder extra toestemming', async () => {
    const s = await ingevuld();
    await antwoord(t('gevoelig.liever_niet'));
    await s.klik(t('plan.maak'));
    expect(spies.rpc.mock.calls[0]![1]).toMatchObject({ p_input: { toestemming: 'niet_gevoelig' } });
  });

  it('ja met de eigen knop: de job draagt de toestemming', async () => {
    const s = await ingevuld();
    await antwoord(t('gevoelig.ja'));
    await s.klik(t('plan.toestemming_ja'));
    expect(spies.rpc).toHaveBeenCalledTimes(1);
    expect(spies.rpc.mock.calls[0]![1]).toMatchObject({ p_input: { toestemming: 'gevoelig_met_toestemming' } });
  });

  it('ja zonder toestemming: geen AI, en je gaat naar het formulier om het zelf in te vullen', async () => {
    const s = await ingevuld();
    await antwoord(t('gevoelig.ja'));
    await s.klik(t('plan.toestemming_nee'));
    expect(naarDeAi()).toBe(0);
    expect(router.push).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^\/doel\/nieuw\?/));
  });
});
