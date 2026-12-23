// @vitest-environment jsdom
import { act, type ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MET_TOESTEMMING } from '@/shared/aitoestemming';
import { t } from '@/shared/i18n';

import { renderScherm, routeParams, router, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * De Doelcoach en de weekdoelen vragen eerst, en dan pas gaat er iets naar de AI — QS8-974.
 *
 * ⚠️ De echte schermen met de echte `@/modules/ai`; de spy zit op de Supabase-client. Zo telt elke weg naar de AI mee, ook een die
 *    iemand er later naast bouwt. Dat de server hetzelfde weigert, staat in `tests/beloftes/doelcoach-toestemming.test.ts`.
 *
 * IJKING: de tabel in `docs/decisions/2026-12-22-de-doelcoach-en-de-weekdoelen-vragen-het-ook.md`.
 */
const stand = vi.hoisted(() => ({
  rpc: vi.fn(),
  invoke: vi.fn(),
  antwoord: null as string | null,
  leesfout: false,
  job: null as Record<string, unknown> | null,
}));

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: (...a: unknown[]) => stand.rpc(...a),
    functions: { invoke: (...a: unknown[]) => stand.invoke(...a) },
    from: (tabel: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            if (tabel === 'ai_jobs') return { data: stand.job, error: null };
            if (tabel !== 'doel_gevoeligheid') throw new Error(`Onverwachte tabel: ${tabel}`);
            if (stand.leesfout) return { data: null, error: new Error('kapot') };
            return { data: stand.antwoord === null ? null : { antwoord: stand.antwoord }, error: null };
          },
        }),
      }),
      upsert: async (rij: { antwoord: string }) => {
        stand.antwoord = rij.antwoord;
        return { error: null };
      },
    }),
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', () => {
  const profiel = { tz: 'Europe/Amsterdam', week_start_day: 1 };
  return {
    useSession: () => ({ userId: 'u-1' }),
    useProfiel: () => ({ profiel, loading: false }),
    userClock: () => ({ tz: 'Europe/Amsterdam', weekStartDay: 1 }),
  };
});
vi.mock('@/modules/goals', async (orig) => ({
  ...(await orig<object>()),
  fetchDoel: async () => ({ id: DOEL, title: TITEL, target_date: '2027-06-01', milestones_total: 0 }),
  fetchInterview: async () => null,
  fetchMijlpalen: async () => [{ id: 'm-1', title: 'Een maand', target_date: null }],
}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const DOEL = '11111111-1111-4111-8111-111111111111';
const TITEL = 'Stoppen met drinken';

const SCHERMEN = [
  {
    naam: 'de Doelcoach',
    kind: 'milestones',
    laad: async () => (await import('../../app/doel/coach/[id]')).default as ComponentType,
    knop: () => t('coach.genereer'),
    opnieuw: () => t('coach.opnieuw'),
    klaar: { milestones: [{ title: 'Een week zonder', target_date: '2027-01-15' }] },
  },
  {
    naam: 'de weekdoelen',
    kind: 'weekly_goals',
    laad: async () => (await import('../../app/doel/weekdoelen/[id]')).default as ComponentType,
    knop: () => t('weekcoach.genereer'),
    opnieuw: () => t('weekcoach.opnieuw'),
    klaar: { weekly_goals: [{ title: 'Een week zonder', floor_text: 'Drie dagen', ceiling_text: 'Zeven dagen' }] },
  },
];

const naarDeAi = () => stand.rpc.mock.calls.length + stand.invoke.mock.calls.length;
const knoppen = () => [...document.querySelectorAll<HTMLElement>('[role="button"]')];

async function kies(label: string): Promise<void> {
  const el = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((e) => e.textContent === label);
  if (!el) throw new Error(`Geen antwoord: ${label}`);
  await act(async () => el.click());
}

beforeEach(async () => {
  const { AccessibilityInfo } = await import('react-native');
  // jsdom heeft geen matchMedia; zonder dit geeft de Wachtbalk bij het opruimen een fout.
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => {} } as never);
  Object.assign(router, { canGoBack: () => false });
  Object.assign(routeParams, { id: DOEL, mijlpaal: 'm-1' });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  Object.assign(stand, { antwoord: null, leesfout: false, job: null });
  stand.rpc.mockReset().mockResolvedValue({ data: { ok: true, job_id: 'j-1' }, error: null });
  stand.invoke.mockReset().mockResolvedValue({ data: null, error: null });
});
afterEach(() => {
  ruimAllesOp();
  vi.useRealTimers();
});

describe.each(SCHERMEN)('$naam', ({ kind, laad, knop, opnieuw, klaar }) => {
  const open = async (): Promise<GerenderdScherm> => {
    const s = await renderScherm(await laad());
    await s.wacht();
    await s.wacht();
    return s;
  };
  const verstuurd = () => stand.rpc.mock.calls.map(([, a]) => a as { p_kind: string; p_input: Record<string, unknown> });

  it('zonder antwoord staat de vraag er zonder voorselectie, en geen enkele knop verstuurt iets', async () => {
    const s = await open();
    expect(document.querySelectorAll('[role="radio"]')).toHaveLength(3);
    expect(document.querySelectorAll('[role="radio"][aria-checked="true"]')).toHaveLength(0);
    expect(s.knoppen()).not.toContain(knop());

    // Ook langs de knop heen: elke knop één keer, uitgeschakeld of niet.
    for (const el of knoppen()) await act(async () => el.click());
    expect(naarDeAi()).toBe(0);
  });

  it('beantwoorden bewaart het antwoord en verstuurt zelf niets', async () => {
    const s = await open();
    await kies(t('gevoelig.nee'));
    await s.klik(t('gevoelig.bewaren'));
    await s.wacht();
    expect(stand.antwoord).toBe('nee');
    expect(naarDeAi()).toBe(0);
    expect(s.knoppen()).toContain(knop());
  });

  it.each(['nee', 'liever_niet'])('"%s": titel, antwoord en wijzigen staan erbij, en de gewone knop werkt', async (antwoord) => {
    stand.antwoord = antwoord;
    const s = await open();
    expect(s.tekst()).toContain(TITEL);
    expect(s.tekst()).toContain(t(`gevoelig.gegeven_${antwoord as 'nee'}`));
    expect(s.knoppen()).toContain(t('gevoelig.wijzigen'));
    await s.klik(knop());
    expect(verstuurd()).toEqual([expect.objectContaining({ p_kind: kind })]);
    expect(verstuurd()[0]!.p_input).not.toHaveProperty('toestemming');
  });

  it('"ja": geen gewone knop, wel wat er naar wie gaat, en alleen de eigen knop verstuurt', async () => {
    stand.antwoord = 'ja';
    const s = await open();
    expect(s.knoppen()).not.toContain(knop());
    expect(s.tekst()).toContain('Anthropic');
    expect(naarDeAi()).toBe(0);
    await s.klik(t('aipoort.ja'));
    expect(verstuurd()).toEqual([expect.objectContaining({ p_kind: kind })]);
    expect(verstuurd()[0]!.p_input).toMatchObject({ doel: TITEL, toestemming: MET_TOESTEMMING });
  });

  it('van "nee" naar "ja" wijzigen haalt de gewone knop meteen weg', async () => {
    stand.antwoord = 'nee';
    const s = await open();
    await s.klik(t('gevoelig.wijzigen'));
    await kies(t('gevoelig.ja'));
    stand.leesfout = true; // Ook als een nieuwe lezing mislukt of op zich laat wachten.
    await s.klik(t('gevoelig.bewaren'));
    expect(s.knoppen()).not.toContain(knop());
    expect(s.knoppen()).toContain(t('aipoort.ja'));
    expect(naarDeAi()).toBe(0);
  });

  it('"ja" en dan nee zeggen: geen AI, en terug naar het doel', async () => {
    stand.antwoord = 'ja';
    const s = await open();
    await s.klik(t('aipoort.nee'));
    expect(naarDeAi()).toBe(0);
    expect(router.replace).toHaveBeenCalledWith(`/doel/${DOEL}`);
  });

  it.each([
    ['een geslaagd antwoord', () => ({ id: 'j-1', status: 'done', output: klaar, error: null })],
    ['een mislukking', () => ({ id: 'j-1', status: 'failed', output: null, error: 'Mislukt.' })],
  ])('Opnieuw na %s vraagt de toestemming opnieuw', async (_naam, job) => {
    stand.antwoord = 'ja';
    stand.job = job();
    const s = await open();
    await s.klik(t('aipoort.ja'));
    await act(async () => void (await vi.advanceTimersByTimeAsync(2100)));
    const vorige = naarDeAi();
    const el = knoppen().find((k) => k.textContent === opnieuw() || k.getAttribute('aria-label') === opnieuw());
    if (!el) throw new Error('Geen knop Opnieuw.');
    await act(async () => el.click());
    await s.wacht();
    expect(naarDeAi()).toBe(vorige);
    expect(s.knoppen()).toContain(t('aipoort.ja'));
  });

  it('een leesfout is geen nee: geen AI-knop, wel opnieuw proberen', async () => {
    stand.leesfout = true;
    const s = await open();
    expect(s.knoppen()).not.toContain(knop());
    expect(s.knoppen()).not.toContain(t('aipoort.ja'));
    stand.leesfout = false;
    stand.antwoord = 'nee';
    const weer = knoppen().find((k) => k.getAttribute('aria-label') === t('laden.opnieuw'));
    if (!weer) throw new Error('Geen knop om het laden opnieuw te proberen.');
    await act(async () => weer.click());
    await s.wacht();
    expect(s.knoppen()).toContain(knop());
    expect(naarDeAi()).toBe(0);
  });
});
