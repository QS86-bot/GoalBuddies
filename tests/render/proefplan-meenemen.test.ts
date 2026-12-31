// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { focus, renderScherm, routeParams, router, ruimAllesOp } from './scherm';

/**
 * Van de proeftool naar een doel op het account — QS8-952.
 *
 * ⚠️ De naad is de hele weg, en alleen de Supabase-client is nagemaakt. De beloftes: vóór de tik op de bewaarknop gaat er
 *    niets de deur uit, de gezondheidsvraag gaat eraan vooraf, de sleutel komt in de aanmelding terecht en nergens anders,
 *    en het plan wordt een gewoon doel waarna het van de server verdwijnt.
 *
 * ⚠️ De sleutel leeft in modulegeheugen. `vi.resetModules()` hieronder is dus de herlaadknop van de browser.
 */
const IK = '00000000-0000-4000-a000-000000000001';
const DOEL = '00000000-0000-4000-a000-0000000000d1';
const SLEUTEL = 'ab'.repeat(32);
const ZIN = 'Minder roken dan nu';
const PLAN = {
  id: '00000000-0000-4000-a000-0000000000a1',
  doel: ZIN,
  dagen: 3,
  drukte: 'rustig',
  ervaring: 'gewend',
  verloopt_op: '2026-12-28T10:00:00+00:00',
};

const db = vi.hoisted(() => ({
  ingelogd: false,
  antwoorden: {} as Record<string, unknown>,
  rpc: vi.fn(),
  signUp: vi.fn(),
  inserts: [] as { tabel: string; rij: unknown }[],
  faalOp: null as string | null,
  meld: vi.fn(),
}));

function keten(tabel: string, rij: unknown) {
  db.inserts.push({ tabel, rij });
  const fout = db.faalOp === tabel ? { message: 'kapot', code: '42501' } : null;
  const uit = { data: fout ? null : tabel === 'goals' ? { id: DOEL } : tabel === 'weekly_goals' ? { id: 'w-1' } : [], error: fout };
  const k: Record<string, unknown> = { select: () => k, single: () => Promise.resolve(uit) };
  k.then = (ok: (u: unknown) => unknown, nee?: (e: unknown) => unknown) => Promise.resolve(uit).then(ok, nee);
  return k;
}

/** Een lezing zonder rijen, hoe hij ook gefilterd is. */
const leeg: Record<string, unknown> = {
  then: (ok: (u: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok),
  maybeSingle: async () => ({ data: null, error: null }),
};
for (const stap of ['eq', 'order', 'limit', 'is']) leeg[stap] = () => leeg;

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: (...a: unknown[]) => db.rpc(...a),
    auth: { signUp: (...a: unknown[]) => db.signUp(...a) },
    from: (tabel: string) => ({ insert: (rij: unknown) => keten(tabel, rij), select: () => leeg }),
  }),
}));
vi.mock('@/lib/env', () => ({ clientEnv: () => ({ appUrl: 'https://app.test' }) }));
vi.mock('@/lib/observability', () => ({ reportError: (...a: unknown[]) => db.meld(...a) }));
vi.mock('@/modules/auth', async () => {
  const { signUpWithEmail } = await vi.importActual<typeof import('@/modules/auth/api')>('../../src/modules/auth/api');
  const modus = await vi.importActual<object>('../../src/modules/auth/aanmeldmodus');
  return {
    ...modus,
    signUpWithEmail,
    signInWithEmail: vi.fn(),
    signInWithOAuth: vi.fn(),
    oauthProviders: () => [],
    useLinksignaal: () => false,
    useSession: () => ({ userId: db.ingelogd ? IK : null, session: db.ingelogd ? {} : null, loading: false }),
    useProfiel: () => ({ profiel: db.ingelogd ? { id: IK, tz: 'Europe/Amsterdam', week_start_day: 1 } : null, loading: false }),
    userClock: () => ({ tz: 'Europe/Amsterdam', weekStartDay: 1 }),
  };
});
vi.mock('@/modules/organisaties', () => ({ bewaarWerkcode: vi.fn() }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

async function typ(veld: Element | null | undefined, tekst: string) {
  if (!veld) throw new Error('Geen veld.');
  const soort = veld instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  const zet = Object.getOwnPropertyDescriptor(soort.prototype, 'value')!.set!;
  await act(async () => {
    zet.call(veld, tekst);
    veld.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function kies(label: string) {
  const el = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((e) => e.textContent === label);
  if (!el) throw new Error(`Geen keuze ${label}`);
  await act(async () => el.click());
}

async function proefscherm() {
  const { default: Scherm } = await import('../../app/proefplan');
  const s = await renderScherm(Scherm);
  await typ(document.querySelector('input, textarea'), ZIN);
  return s;
}

const aanroepen = (naam: string) => db.rpc.mock.calls.filter((c) => c[0] === naam);

beforeEach(async () => {
  vi.resetModules();
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => {} } as never);
  Object.assign(router, { canGoBack: () => false });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T10:00:00Z')); // een maandag
  db.ingelogd = false;
  db.inserts = [];
  db.faalOp = null;
  db.antwoorden = { bewaar_proefplan: { ok: true, sleutel: SLEUTEL }, mijn_proefplan: PLAN, wis_mijn_proefplan: null };
  db.rpc.mockReset().mockImplementation(async (naam: string) => ({ data: db.antwoorden[naam] ?? null, error: null }));
  db.signUp.mockReset().mockResolvedValue({ data: {}, error: null });
  db.meld.mockReset();
});
afterEach(() => {
  ruimAllesOp();
  vi.useRealTimers();
});

describe('bewaren op de proeftool', () => {
  it('stuurt niets vóór een antwoord op de gezondheidsvraag, en het antwoord zelf stuurt ook niets', async () => {
    const s = await proefscherm();
    expect(document.querySelectorAll('[role="radio"][aria-checked="true"]').length).toBeLessThanOrEqual(3);
    expect(s.isUitgeschakeld(t('proefplan.mee_knop'))).toBe(true);
    await s.klik(t('proefplan.mee_knop')).catch(() => undefined);
    await kies(t('gevoelig.ja'));
    expect(s.tekst()).toContain(t('proefplan.mee_toestemming'));
    expect(s.knoppen()).not.toContain(t('proefplan.mee_knop'));
    await kies(t('gevoelig.nee'));
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['gevoelig.nee', 'proefplan.mee_knop'],
    ['gevoelig.ja', 'proefplan.mee_knop_ja'],
  ] as const)('na %s bewaart de knop het plan, zonder dat antwoord', async (antwoord, knop) => {
    const s = await proefscherm();
    await kies(t(antwoord));
    await s.klik(t(knop));
    expect(aanroepen('bewaar_proefplan')).toHaveLength(1);
    const args = aanroepen('bewaar_proefplan')[0]![1] as Record<string, unknown>;
    expect(Object.keys(args).sort()).toEqual(['p_dagen', 'p_doel', 'p_drukte', 'p_ervaring']);
    expect(args.p_doel).toBe(ZIN);
    expect(router.push.mock.calls).toEqual([[(await import('@/modules/auth')).ROUTE_AANMELDEN]]);
    expect(JSON.stringify([localStorage.length, sessionStorage.length, document.cookie])).toBe('[0,0,""]');
  });

  it('bewaart één keer bij dubbel tikken', async () => {
    const s = await proefscherm();
    await kies(t('gevoelig.nee'));
    await act(async () => {
      void s.klik(t('proefplan.mee_knop'));
      void s.klik(t('proefplan.mee_knop')).catch(() => undefined);
    });
    await s.wacht();
    expect(aanroepen('bewaar_proefplan')).toHaveLength(1);
  });

  it('"zonder dit plan" trekt een eerder bewaard plan in, en de sleutel gaat niet mee', async () => {
    const s = await proefscherm();
    await s.klik(t('proefplan.mee_zonder'));
    expect(db.rpc).not.toHaveBeenCalled();
    await kies(t('gevoelig.ja'));
    await s.klik(t('proefplan.mee_knop_ja'));
    await s.klik(t('proefplan.mee_zonder'));
    expect(aanroepen('wis_proefplan')).toEqual([['wis_proefplan', { p_sleutel: SLEUTEL }]]);
    expect((await import('@/modules/goals')).proefplanSleutel()).toBeNull();
  });

  it('een tweede keer bewaren trekt het eerste plan in', async () => {
    const s = await proefscherm();
    await kies(t('gevoelig.nee'));
    await s.klik(t('proefplan.mee_knop'));
    await s.klik(t('proefplan.mee_knop'));
    expect(db.rpc.mock.calls.map((c) => c[0])).toEqual(['bewaar_proefplan', 'wis_proefplan', 'bewaar_proefplan']);
  });

  it('een ander plan vraagt een nieuw antwoord', async () => {
    const s = await proefscherm();
    await kies(t('gevoelig.nee'));
    await typ(document.querySelector('input, textarea'), 'Van de alcohol af');
    expect(s.isUitgeschakeld(t('proefplan.mee_knop'))).toBe(true);
  });

  it.each([
    [{ ok: false, reason: 'vol' }, 'proefplan.mee_vol'],
    [{ ok: false, reason: 'ongeldig' }, 'proefplan.mee_mislukt'],
    ['onzin', 'proefplan.mee_mislukt'],
  ] as const)('blijft bij %j staan met een melding', async (antwoord, melding) => {
    db.antwoorden.bewaar_proefplan = antwoord;
    const s = await proefscherm();
    await kies(t('gevoelig.nee'));
    await s.klik(t('proefplan.mee_knop'));
    expect(s.tekst()).toContain(t(melding));
    expect(router.push).not.toHaveBeenCalled();
    // ⚠️ `String()`: `JSON.stringify()` maakt van een Error `{}` en ziet de tekst dus nooit.
    const gemeld = db.meld.mock.calls.flat().map(String).join('|');
    expect(gemeld).not.toContain(ZIN);
    // Een volle rem raakt elke bezoeker, dus die horen we te zien.
    if (melding === 'proefplan.mee_vol') expect(gemeld).toContain('proefplan.rem');
  });
});

describe('aanmelden', () => {
  async function meldAan() {
    // Dezelfde parameters als waarmee de knop hierheen stuurt.
    const { ROUTE_AANMELDEN } = await import('@/modules/auth');
    Object.assign(routeParams, Object.fromEntries(new URLSearchParams(ROUTE_AANMELDEN.split('?')[1])));
    const { default: Aanmelden } = await import('../../app/aanmelden');
    const s = await renderScherm(Aanmelden);
    return {
      s,
      verstuur: async () => {
        const [mail, wachtwoord] = [...document.querySelectorAll('input')];
        await typ(mail, 'iemand@example.com');
        await typ(wachtwoord, 'een-lang-wachtwoord-1');
        await s.klik(t('aanmelden.knop_nieuw'));
      },
    };
  }

  it('geeft de sleutel mee in de aanmelding', async () => {
    const proef = await proefscherm();
    await kies(t('gevoelig.nee'));
    await proef.klik(t('proefplan.mee_knop'));
    ruimAllesOp();
    const { s, verstuur } = await meldAan();
    expect(s.tekst()).toContain(t('proefplan.aanmelden_kop'));
    await verstuur();
    expect(db.signUp).toHaveBeenCalledTimes(1);
    expect(db.signUp.mock.calls[0]![0]).toMatchObject({ options: { data: { proefplan: SLEUTEL } } });
    expect(JSON.stringify(db.signUp.mock.calls)).not.toContain(ZIN);
  });

  it('zonder bewaard plan belooft het scherm niets en gaat er niets extra mee', async () => {
    const { s, verstuur } = await meldAan();
    expect(s.tekst()).not.toContain(t('proefplan.aanmelden_kop'));
    await verstuur();
    // Alleen de terugkeer van de bevestigingslink (QS8-1099), geen `data`.
    expect(db.signUp.mock.calls[0]![0].options).toEqual({ emailRedirectTo: 'https://app.test/?link=aanmelding' });
  });
});

describe('op het account', () => {
  const rij = (tabel: string) => db.inserts.filter((i) => i.tabel === tabel).map((i) => i.rij);
  const kaart = async () => {
    const { useProefplankaart } = await import('@/schermen/proefplan');
    const Proefplankaart = () => useProefplankaart();
    const s = await renderScherm(Proefplankaart);
    await s.wacht();
    return s;
  };
  const open = async () => {
    const { default: Scherm } = await import('../../app/doel/proefplan');
    const s = await renderScherm(Scherm);
    await s.wacht();
    return s;
  };
  beforeEach(() => {
    db.ingelogd = true;
    focus.aan = true;
  });

  it('de kaart op Vandaag opent het plan, en is weg zodra het plan weg is', async () => {
    const s = await kaart();
    expect(s.tekst()).toContain(ZIN);
    await s.klik(t('proefplan.wacht_knop'));
    expect(router.push).toHaveBeenCalledWith('/doel/proefplan');
    db.antwoorden.mijn_proefplan = null;
    await focus.opnieuw();
    await s.wacht();
    expect(s.tekst()).not.toContain(ZIN);
  });

  it('een volgende gebruiker van dezelfde pagina erft de sleutel niet', async () => {
    const { bewaarProefplan, fetchMijnProefplan, proefplanSleutel } = await import('@/modules/goals');
    await bewaarProefplan({ doel: ZIN, dagenPerWeek: 3, drukte: 'rustig', ervaring: 'nieuw' });
    expect(proefplanSleutel()).toBe(SLEUTEL);
    await fetchMijnProefplan();
    expect(proefplanSleutel()).toBeNull();
  });

  it('een fout bij het opnieuw laden geeft geen kaart meer', async () => {
    const s = await kaart();
    expect(s.tekst()).toContain(ZIN);
    db.rpc.mockResolvedValue({ data: null, error: { message: 'stuk' } });
    await focus.opnieuw();
    await s.wacht();
    expect(s.tekst()).toBe('');
    expect(db.meld).toHaveBeenCalled();
  });

  it('één knop maakt een doel, het weekdoel van nu en drie weekstappen, en wist daarna het plan', async () => {
    const s = await open();
    await s.klik(t('proefplan.over_maak'));
    expect(rij('goals')).toMatchObject([{ title: ZIN, owner_id: IK, target_date: '2027-01-18' }]);
    expect(rij('weekly_goals')).toMatchObject([{ goal_id: DOEL, cycle_start_date: '2026-12-21', milestone_id: null }]);
    const stappen = rij('weekly_plan_steps')[0] as { ai_generated: boolean; floor_text: string }[];
    expect(stappen).toHaveLength(3);
    expect(stappen.every((x) => x.ai_generated === false && x.floor_text !== '')).toBe(true);
    expect(aanroepen('wis_mijn_proefplan')).toHaveLength(1);
    expect(String(router.replace.mock.calls[0]?.[0])).toContain(DOEL);
  });

  it('lukt het wissen niet, dan probeert het scherm het één keer opnieuw', async () => {
    const s = await open();
    db.rpc.mockResolvedValue({ data: null, error: { message: 'stuk' } });
    await s.klik(t('proefplan.over_maak'));
    expect(aanroepen('wis_mijn_proefplan')).toHaveLength(2);
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it('mislukt het doel, dan blijft het plan op de server staan', async () => {
    db.faalOp = 'goals';
    const s = await open();
    await s.klik(t('proefplan.over_maak'));
    expect(aanroepen('wis_mijn_proefplan')).toHaveLength(0);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('weggooien wist het plan zonder een doel te maken', async () => {
    const s = await open();
    await s.klik(t('proefplan.over_weg'));
    expect(aanroepen('wis_mijn_proefplan')).toHaveLength(1);
    expect(db.inserts).toEqual([]);
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('zonder plan staat er een lege staat', async () => {
    db.antwoorden.mijn_proefplan = null;
    expect((await open()).tekst()).toContain(t('proefplan.wacht_leeg_titel'));
  });
});
