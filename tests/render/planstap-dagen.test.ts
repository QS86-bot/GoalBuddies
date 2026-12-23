// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, routeParams, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * De gekozen dagen bereiken élke stap van het weekplan — QS8-990, besluiten V1, V2 en V4.
 *
 * ⚠️ De database weigert een stap zonder dagen op een ritme-doel (0390). Vraagt een van deze knoppen er niet om, dan
 *    kan de gebruiker daar niets meer bewaren; geeft hij ze niet door, dan telt de week geen dagen. Geen van beide is
 *    te zien aan de datalaag alleen.
 *
 * IJKING: zie de tabel in `docs/decisions/2026-12-22-een-planstap-draagt-zijn-eigen-dagen.md`.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const stand = vi.hoisted(() => ({ ritme: 'times_per_week', stappen: [] as readonly object[] }));
const api = vi.hoisted(() => ({
  maakWeekdoel: vi.fn(),
  maakWeekplan: vi.fn(),
  stelWeekplanstapBij: vi.fn(),
}));

vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
}));
vi.mock('@/modules/goals', async (orig) => ({
  ...(await orig<object>()),
  ...api,
  fetchDoel: async () => ({ id: 'g-1', title: 'Halve marathon', target_date: '2027-06-01', ritme: stand.ritme }),
  fetchMijlpalen: async () => [{ id: 'm-1', title: 'Vijf kilometer', description: null, target_date: null }],
  fetchInterview: async () => null,
  fetchWeekplan: async () => stand.stappen,
  // Batch M: de AiPoort van QS8-1007 vraagt het antwoord over gevoeligheid; nee laat de knop direct staan.
  fetchGevoeligheid: async () => 'nee',
}));
vi.mock('@/modules/ai', async (orig) => ({
  ...(await orig<object>()),
  vraagWeekdoelen: async () => ({ ok: true, waarde: { jobId: 'j-1', hergebruikt: true } }),
  // Batch M: de start van een wachtende job (QS8-1004) leest de database; hier is de job al klaar.
  startAlsHijWacht: async () => undefined,
  fetchJob: async () => ({
    status: 'done',
    output: {
      weekly_goals: ['Eerste stap', 'Tweede stap', 'Derde stap'].map((title) => ({
        title,
        floor_text: 'Een rondje',
        ceiling_text: 'Het hele schema',
      })),
    },
  }),
}));

const MELDING = 'Kies op hoeveel dagen je hieraan werkt.';
const HEEL_PLAN = 'Zet het hele plan klaar';
const VOEG_TOE = 'Voeg toe als weekdoel';

/** "Geen plafond" — QS8-991. */
const PLAFONDVRAAG = 'Op hoeveel dagen ga je voor?';
const VLOERVRAAG = 'Hoeveel dagen wil je minstens halen?';
const VLOER_NODIG = 'Kies hoeveel dagen je minstens wilt halen.';
const GEVOLG =
  'Vanaf 3 dagen telt je week mee en loopt je reeks door. Zonder plafond levert de week 1 punt op, ook als je meer dagen afvinkt.';

/** Kiest `optie` in de keuze met dit label. Boven drie opties is dat een uitklaplijst, die eerst open moet (QS8-1018). */
async function kies(label: string, optie: string) {
  const zoek = () =>
    [...document.querySelectorAll<HTMLElement>('[role="radiogroup"]')].find((g) => g.getAttribute('aria-label')?.startsWith(label));
  if (!zoek()) {
    const veld = [...document.querySelectorAll<HTMLElement>('[role="button"][aria-expanded="false"]')].find((k) =>
      k.getAttribute('aria-label')?.startsWith(label),
    );
    if (veld) await act(async () => veld.click());
  }
  const groep = zoek();
  if (!groep) throw new Error(`Geen keuzelijst "${label}".`);
  const knop = [...groep.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent === optie);
  if (!knop) throw new Error(`Geen optie "${optie}" bij "${label}".`);
  await act(async () => knop.click());
}

async function knopMet(label: string) {
  const knop = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
    (k) => k.getAttribute('aria-label') === label,
  );
  if (!knop) throw new Error(`Geen knop met het label "${label}".`);
  await act(async () => knop.click());
}

async function metVoorstellen(ritme: string): Promise<GerenderdScherm> {
  stand.ritme = ritme;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { default: Coach } = await import('../../app/doel/weekdoelen/[id]');
  const scherm = await renderScherm(Coach);
  await scherm.klik('Genereer weekstappen');
  await act(async () => vi.advanceTimersByTimeAsync(2500));
  expect(scherm.tekst()).toContain('Derde stap');
  return scherm;
}

const dagen = (floor_days: number | null, ceiling_days: number | null) => ({ floor_days, ceiling_days });

beforeEach(async () => {
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  Object.assign(routeParams, { id: 'g-1', mijlpaal: 'm-1' });
  api.maakWeekdoel.mockReset().mockResolvedValue({ ok: true, waarde: { id: 'w-1' } });
  api.maakWeekplan.mockReset().mockResolvedValue({ ok: true, waarde: [] });
});
afterEach(() => {
  ruimAllesOp();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('de dagkeuze op het weekcoachscherm', () => {
  it('geeft één keuze aan stap 1 én aan de rest van het plan', async () => {
    const scherm = await metVoorstellen('times_per_week');
    await kies('Op hoeveel dagen ga je voor?', '5 dagen');
    await kies('En op je slechtste week?', '3 dagen');
    await scherm.klik(HEEL_PLAN);

    expect(api.maakWeekdoel.mock.lastCall![1]).toMatchObject({ title: 'Eerste stap', ...dagen(3, 5) });
    expect(api.maakWeekplan.mock.lastCall![2]).toEqual([
      expect.objectContaining({ title: 'Tweede stap', ...dagen(3, 5) }),
      expect.objectContaining({ title: 'Derde stap', ...dagen(3, 5) }),
    ]);
  });

  it('geeft dezelfde dagen aan een losse stap', async () => {
    const scherm = await metVoorstellen('times_per_week');
    await kies('Op hoeveel dagen ga je voor?', '4 dagen');
    await scherm.klik(VOEG_TOE);
    expect(api.maakWeekdoel.mock.lastCall![1]).toMatchObject({ title: 'Eerste stap', ...dagen(null, 4) });
  });

  it.each([HEEL_PLAN, VOEG_TOE])('bewaart zonder keuze niets en zegt wat er mist: %s', async (knop) => {
    const scherm = await metVoorstellen('times_per_week');
    expect(scherm.tekst()).not.toContain(MELDING);

    await scherm.klik(knop);
    expect(scherm.tekst()).toContain(MELDING);
    expect(api.maakWeekdoel).not.toHaveBeenCalled();
    expect(api.maakWeekplan).not.toHaveBeenCalled();

    await kies('Op hoeveel dagen ga je voor?', '4 dagen');
    expect(scherm.tekst()).not.toContain(MELDING);
  });

  it('zonder plafond: vraagt de vloer, zegt wat hij oplevert en geeft hem aan het hele plan (QS8-991)', async () => {
    const scherm = await metVoorstellen('times_per_week');
    await kies(PLAFONDVRAAG, 'Geen plafond');
    expect(scherm.tekst()).not.toContain('En op je slechtste week?');

    await scherm.klik(HEEL_PLAN);
    expect(scherm.tekst()).toContain(VLOER_NODIG);
    expect(api.maakWeekdoel).not.toHaveBeenCalled();

    await kies(VLOERVRAAG, '3 dagen');
    expect(scherm.tekst()).toContain(GEVOLG);
    expect(scherm.tekst()).not.toContain(VLOER_NODIG);
    await scherm.klik(HEEL_PLAN);
    expect(api.maakWeekdoel.mock.lastCall![1]).toMatchObject(dagen(3, null));
    expect(api.maakWeekplan.mock.lastCall![2]).toEqual([
      expect.objectContaining(dagen(3, null)),
      expect.objectContaining(dagen(3, null)),
    ]);
  });

  it('elke dag is zeven: geen plafondvraag, wel een vloer', async () => {
    const scherm = await metVoorstellen('daily');
    expect(scherm.tekst()).not.toContain('Op hoeveel dagen ga je voor?');
    await kies('En op je slechtste week?', '4 dagen');
    await scherm.klik(HEEL_PLAN);
    expect(api.maakWeekdoel.mock.lastCall![1]).toMatchObject(dagen(4, 7));
  });

  it('een doel zonder ritme vraagt niets en stuurt lege dagen', async () => {
    const scherm = await metVoorstellen('weekly');
    expect(document.querySelectorAll('[role="radiogroup"]')).toHaveLength(0);
    await scherm.klik(HEEL_PLAN);
    expect(api.maakWeekdoel.mock.lastCall![1]).toMatchObject(dagen(null, null));
    expect(api.maakWeekplan.mock.lastCall![2][0]).toMatchObject(dagen(null, null));
  });
});

describe('het potlood bij een geplande stap', () => {
  const STAP = { goal_id: 'g-1', milestone_id: null, floor_text: 'Een rondje', ceiling_text: null };

  async function openPlan(ritme: string) {
    const { Weekplan } = await import('../../app/doel/[id]');
    const doel = { id: 'g-1', title: 'Doel', ritme };
    const scherm = await renderScherm(() => createElement(Weekplan, { doel: doel as never, klok: null, onKlaar: () => {} }));
    await scherm.wacht();
    return scherm;
  }
  const potlood = (titel: string) => knopMet(`Stel "${titel}" bij`);

  beforeEach(() => {
    stand.stappen = [
      { ...STAP, id: 's-a', title: 'Stap A', ...dagen(3, 5) },
      { ...STAP, id: 's-b', title: 'Stap B', ...dagen(null, 1) },
    ];
    api.stelWeekplanstapBij.mockReset().mockResolvedValue({ ok: true, waarde: true });
  });

  it('toont de dagen bij de stap, met en zonder vloer', async () => {
    const scherm = await openPlan('times_per_week');
    expect(scherm.tekst()).toContain('Plafond: 5 dagen, vloer: 3 dagen');
    expect(scherm.tekst()).toContain('Plafond: 1 dag');
  });

  it('een titelcorrectie laat de dagen staan', async () => {
    const scherm = await openPlan('times_per_week');
    await potlood('Stap A');
    await scherm.klik('Bewaren');
    expect(api.stelWeekplanstapBij).toHaveBeenCalledWith('s-a', expect.objectContaining(dagen(3, 5)));
  });

  it('bewaart andere dagen voor deze ene stap', async () => {
    const scherm = await openPlan('times_per_week');
    await potlood('Stap A');
    await kies('Op hoeveel dagen ga je voor?', '4 dagen');
    await kies('En op je slechtste week?', '2 dagen');
    await scherm.klik('Bewaren');
    expect(api.stelWeekplanstapBij).toHaveBeenCalledWith('s-a', expect.objectContaining(dagen(2, 4)));
  });

  it('wisselen van potlood neemt de velden van de vorige stap niet mee', async () => {
    const scherm = await openPlan('times_per_week');
    await potlood('Stap A');
    await potlood('Stap B');
    await scherm.klik('Bewaren');
    expect(api.stelWeekplanstapBij).toHaveBeenCalledWith('s-b', expect.objectContaining({ title: 'Stap B', ...dagen(null, 1) }));
  });

  it('een stap zonder plafond toont zijn vloer en houdt hem bij een titelcorrectie (QS8-991)', async () => {
    stand.stappen = [{ ...STAP, id: 's-a', title: 'Stap A', ...dagen(3, null) }];
    const scherm = await openPlan('times_per_week');
    expect(scherm.tekst()).toContain('Vloer: 3 dagen, geen plafond');

    await potlood('Stap A');
    expect(scherm.tekst()).toContain(GEVOLG);
    await scherm.klik('Bewaren');
    expect(api.stelWeekplanstapBij).toHaveBeenCalledWith('s-a', expect.objectContaining(dagen(3, null)));
  });

  it('vraagt om dagen bij een stap van vóór deze regel', async () => {
    stand.stappen = [{ ...STAP, id: 's-a', title: 'Stap A', ...dagen(null, null) }];
    const scherm = await openPlan('times_per_week');
    await potlood('Stap A');
    await scherm.klik('Bewaren');
    expect(scherm.tekst()).toContain(MELDING);
    expect(api.stelWeekplanstapBij).not.toHaveBeenCalled();
  });

  it('een doel zonder ritme vraagt niets en laat staan wat er stond', async () => {
    const scherm = await openPlan('weekly');
    await potlood('Stap A');
    expect(document.querySelectorAll('[role="radiogroup"]')).toHaveLength(0);
    await scherm.klik('Bewaren');
    expect(api.stelWeekplanstapBij).toHaveBeenCalledWith('s-a', expect.objectContaining(dagen(3, 5)));
  });
});

/** ⚠️ Hier is geen keuze wél goed: dat blijft een gewone week. Alleen "Geen plafond" vraagt een vloer. */
describe('Weekdoel toevoegen — QS8-991', () => {
  async function openFormulier(ritme: string) {
    const { WeekdoelToevoegen } = await import('../../app/doel/[id]');
    const doel = { id: 'g-1', title: 'Doel', ritme };
    const klok = { weekStartDay: 1, tz: 'Europe/Amsterdam' };
    const scherm = await renderScherm(() =>
      createElement(WeekdoelToevoegen, { doel: doel as never, klok: klok as never, onKlaar: () => {} }),
    );
    await knopMet('Weekdoel toevoegen');
    const titel = document.querySelector<HTMLInputElement>('input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(titel, 'Hardlopen');
      titel.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return scherm;
  }

  it('bewaart "Geen plafond" pas met een vloer', async () => {
    const scherm = await openFormulier('times_per_week');
    await kies(PLAFONDVRAAG, 'Geen plafond');
    await scherm.klik('Toevoegen');
    expect(scherm.tekst()).toContain(VLOER_NODIG);
    expect(api.maakWeekdoel).not.toHaveBeenCalled();

    await kies(VLOERVRAAG, '3 dagen');
    expect(scherm.tekst()).not.toContain(VLOER_NODIG);
    expect(scherm.tekst()).toContain(GEVOLG);
    await scherm.klik('Toevoegen');
    expect(api.maakWeekdoel.mock.lastCall![1]).toMatchObject(dagen(3, null));
  });

  it('bewaart zonder dagkeuze een gewone week', async () => {
    const scherm = await openFormulier('times_per_week');
    await scherm.klik('Toevoegen');
    expect(scherm.tekst()).not.toContain(MELDING);
    expect(api.maakWeekdoel.mock.lastCall![1]).toMatchObject(dagen(null, null));
  });
});
