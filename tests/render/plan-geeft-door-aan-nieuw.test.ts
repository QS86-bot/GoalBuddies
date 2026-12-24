// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, routeParams, router, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * De belofte van QS8-946: **wat je op `/doel/plan` typte, staat op `/doel/nieuw` al ingevuld.**
 *
 * ⚠️ Beide echte schermen, met het echte adres ertussen. De twee helften los toetsen kan groen blijven terwijl
 *    de doorgifte ontbreekt; zo is deze fout ontstaan.
 *
 * ⚠️ De router zelf is hier een mock (zie `scherm.ts`): het adres wordt met `URL` uit elkaar gehaald.
 *
 * IJKING: zie de tabel in `docs/decisions/2026-12-22-de-voorzet-van-plan-naar-nieuw.md`.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const stand = vi.hoisted(() => ({
  profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } as { tz: string; week_start_day: number } | null,
}));
const maakDoel = vi.hoisted(() => vi.fn());
const zetGevoeligheid = vi.hoisted(() => vi.fn());

vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useProfiel: () => ({
    profiel: stand.profiel,
    loading: stand.profiel === null,
    error: null,
    herlaad: () => undefined,
  }),
  useSession: () => ({ userId: 'u-1' }),
}));
vi.mock('@/modules/goals', async (orig) => ({ ...(await orig<object>()), maakDoel, zetGevoeligheid }));
vi.mock('@/modules/ai', async (orig) => ({
  ...(await orig<object>()),
  vraagPlan: async () => ({ ok: false, melding: 'De Doelcoach is er even niet.' }),
}));

const ZIN = 'Fit & sterk: 100% een halve marathon';
const PROFIEL = { tz: 'Europe/Amsterdam', week_start_day: 1 };

const veld = (label: string) =>
  document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[aria-label="${label}"]`)!;

async function typ(el: HTMLInputElement | HTMLTextAreaElement, waarde: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto.prototype, 'value')!.set!.call(el, waarde);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function klikLabel(label: string) {
  const knop = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
    (k) => k.getAttribute('aria-label') === label,
  );
  if (!knop) throw new Error(`Geen knop met het label "${label}".`);
  await act(async () => knop.click());
}

/** De gezondheidsvraag, op allebei de schermen zonder voorselectie (QS8-965 en QS8-955). */
async function kiesNee() {
  const nee = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((k) => k.textContent === 'Nee');
  if (!nee) throw new Error('Geen antwoord "Nee" op de gezondheidsvraag.');
  await act(async () => nee.click());
}

/** Wat de router doet: het adres van de laatste `push` wordt de route van het volgende scherm. */
async function volgAdres(): Promise<GerenderdScherm> {
  const adres = new URL(router.push.mock.lastCall![0] as string, 'https://voorbeeld.test');
  ruimAllesOp();
  expect(adres.pathname).toBe('/doel/nieuw');
  Object.assign(routeParams, Object.fromEntries(adres.searchParams));
  return opNieuw();
}

async function opNieuw(): Promise<GerenderdScherm> {
  const { default: Nieuw } = await import('../../app/doel/nieuw');
  return renderScherm(Nieuw);
}

async function vanPlanNaarNieuw(): Promise<GerenderdScherm> {
  const { default: Plan } = await import('../../app/doel/plan');
  const plan = await renderScherm(Plan);

  await typ(veld('Zeg het in één zin'), ZIN);
  await klikLabel('Wanneer wil je het bereikt hebben?: nog geen datum');
  await klikLabel('31-12-2026');
  // Sinds QS8-965 is de AI-knop er pas na een antwoord op de gezondheidsvraag.
  await kiesNee();
  await plan.klik('Maak mijn plan');
  await plan.klik('Zelf invullen');
  return volgAdres();
}

beforeEach(async () => {
  // jsdom kent geen `matchMedia`, en dan geeft react-native-web geen abonnement terug (de wachtbalk vraagt erom).
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T09:00:00Z') });
  stand.profiel = PROFIEL;
  maakDoel.mockReset().mockResolvedValue({ ok: true, waarde: { id: 'g-1' } });
  zetGevoeligheid.mockReset().mockResolvedValue({ ok: true, waarde: null });
});
afterEach(() => {
  ruimAllesOp();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Zelf invullen neemt mee wat je al typte (QS8-946)', () => {
  it('titel en datum staan ingevuld, en worden zo bewaard', async () => {
    const nieuw = await vanPlanNaarNieuw();

    expect(veld('Wat wil je bereiken?').value).toBe(ZIN);
    expect(nieuw.tekst()).toContain('31-12-2026');

    // ⚠️ K30 (QS8-1068): dit formulier stelt de gezondheidsvraag niet meer en bewaart dus geen antwoord. Het antwoord
    //    van /doel/plan komt ook niet mee: de vraag komt bij het delen met een groep.
    expect(nieuw.tekst()).not.toContain('Gaat dit doel over je gezondheid of een verslaving?');
    await nieuw.klik('Doel aanmaken');
    expect(maakDoel.mock.lastCall![1]).toMatchObject({ title: ZIN, target_date: '2026-12-31' });
    expect(zetGevoeligheid).not.toHaveBeenCalled();
  });

  it('wat je op het formulier wijzigt, wint van de voorzet, ook leeggemaakt', async () => {
    const nieuw = await vanPlanNaarNieuw();
    await typ(veld('Wat wil je bereiken?'), '');
    expect(veld('Wat wil je bereiken?').value).toBe('');

    await typ(veld('Wat wil je bereiken?'), 'Iets anders');
    await nieuw.klik('Doel aanmaken');
    expect(maakDoel.mock.lastCall![1]).toMatchObject({ title: 'Iets anders' });
  });

  it('na een herlading komt het profiel later, en dan staat de datum er alsnog', async () => {
    Object.assign(routeParams, { titel: ZIN, datum: '2026-12-31' });
    stand.profiel = null;
    const nieuw = await opNieuw();
    // Zonder profiel is er nog geen formulier (QS8-950, `MetProfiel`).
    expect(veld('Wat wil je bereiken?')).toBeNull();

    stand.profiel = PROFIEL;
    await nieuw.herrender();
    expect(veld('Wat wil je bereiken?').value).toBe(ZIN);
    expect(nieuw.tekst()).toContain('31-12-2026');
  });

  it('zonder parameters is het formulier leeg, zoals altijd', async () => {
    const nieuw = await opNieuw();
    expect(veld('Wat wil je bereiken?').value).toBe('');
    expect(nieuw.tekst()).toContain('Kies een datum');
  });
});
