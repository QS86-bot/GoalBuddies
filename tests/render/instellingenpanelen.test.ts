// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De panelen van Instellingen, gerenderd zoals een gebruiker ze op een breed scherm ziet — QS8-754 AC4 en AC5.
 *
 * ⚠️ **AC4 is de belofte dat een paneel nooit een leeg of wit vlak toont:** wachten op het profiel laat de
 *    laadstaat zien, een mislukte lading de foutstaat met een herstelknop, en een ontbrekend profiel de lege staat.
 *    `AsyncView` levert ze alle drie; deze test toetst dat elk paneel ze ook echt door `AsyncView` laat lopen.
 *    Uiterlijk wacht met opzet niet op het profiel (de keuze leeft op het apparaat) en heeft dus geen drie staten.
 *
 * ⚠️ **AC5 (besluit Quinten, 20-11-2026, optie A): precies één primaire knop waar een paneel een bewaarknop heeft,
 *    en geen waar de keuzes direct bewaren.** Geteld wordt aan de variant die een `Button` krijgt (de mock zet hem
 *    als attribuut in de boom), niet aan een tekst of kleur. Een tweede `variant="primair"` in een paneel maakt
 *    dat paneel rood; een keuze die direct bewaart en toch primair is ook.
 *
 * IJKING — met de hand, 20-11-2026: de `AsyncView` uit `ProfielPaneel` halen -> rood op alle drie de staten;
 *    AC5: `variant="primair"` van `Herinnering bewaren` halen, of een tweede primaire knop in Privacy zetten.
 */

const mocks = vi.hoisted(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  return { profiel: undefined as unknown, loading: false, error: null as unknown, herlaad: vi.fn() };
});

vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<object>()),
  clientEnv: () => ({ vapidPublicKey: undefined }),
}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
vi.mock('@/modules/auth/useAvatarKeuze', () => ({
  useAvatarKeuze: () => ({ bezig: false, fout: null, kies: async () => {}, weghalen: async () => {} }),
}));
vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useProfiel: () => ({
    profiel: mocks.profiel,
    loading: mocks.loading,
    error: mocks.error,
    zetProfiel: () => {},
    herlaad: mocks.herlaad,
  }),
}));
vi.mock('@/modules/buddies', async (orig) => ({
  ...(await orig<object>()),
  fetchBlokkades: async () => [],
  deblokkeer: async () => {},
}));
vi.mock('@/modules/completions', async (orig) => ({
  ...(await orig<object>()),
  fetchBuddyBijdrage: async () => null,
}));
vi.mock('@/modules/organisaties', async (orig) => ({
  ...(await orig<object>()),
  fetchMijnOrganisaties: async () => [],
}));
vi.mock('@/shared/ui/Button', async (orig) => {
  const m = await orig<typeof import('@/shared/ui/Button')>();
  return {
    ...m,
    Button: (props: { variant?: string }) =>
      createElement(
        'span',
        { 'data-variant': props.variant ?? 'secundair' },
        createElement(m.Button, props as never),
      ),
  };
});

const { Instellingenscherm, KAARTAFSTAND } = await import('@/schermen/instellingen/Instellingenscherm');
const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { ONDERDEEL_IDS, ONDERDELEN, paneelNaastLijst } = await import('@/schermen/instellingen/onderdelen');

const PROFIEL = {
  id: 'u1',
  display_name: 'Jan',
  avatar_url: null,
  locale: 'nl',
  tz: 'Europe/Amsterdam',
  week_start_day: 1,
  reminder_enabled: false,
  reminder_time: '09:00',
  reminder_tone: 'gentle',
  notify_approval_received: true,
  notify_approval_request: true,
  notify_commitment_witness: true,
  notify_cycle_summary: true,
  quiet_from: null,
  quiet_to: null,
  vindbaar: false,
  share_moves_by_default: false,
  platform_beheerder: false,
  onboarded_at: '2026-01-01',
  feeling_own: null,
};

/** Alle panelen die op het profiel wachten; Uiterlijk niet (zie boven). */
const MET_PROFIEL = ONDERDEEL_IDS.filter((id) => id !== 'uiterlijk');

/** Met de echte `UiterlijkProvider`: het paneel Uiterlijk leest zijn keuze uit de context, net als in de app. */
const toon = (id: string) =>
  renderScherm(() =>
    createElement(UiterlijkProvider, null, createElement(Instellingenscherm, { onderdeel: id })),
  );

beforeEach(() => {
  mocks.profiel = PROFIEL;
  mocks.loading = false;
  mocks.error = null;
  mocks.herlaad.mockReset();
});
afterEach(ruimAllesOp);

describe('Instellingen: elk paneel kent zijn drie staten (QS8-754 AC4)', () => {
  it.each(MET_PROFIEL)('%s: laden toont de laadstaat en geen inhoud', async (id) => {
    mocks.profiel = undefined;
    mocks.loading = true;
    await toon(id);
    expect(document.querySelector('[role="progressbar"]')).not.toBeNull();
    expect(document.body.textContent).not.toContain(t('laden.mislukt'));
  });

  it.each(MET_PROFIEL)('%s: een fout toont de foutstaat met een werkende herstelknop', async (id) => {
    mocks.profiel = undefined;
    mocks.error = new Error('postgres: duplicate key value violates "geheim"');
    const s = await toon(id);
    expect(s.tekst()).toContain(t('laden.mislukt'));
    // Nooit de rauwe foutmelding (regel 16, AsyncView).
    expect(s.tekst()).not.toContain('geheim');
    await s.klik(t('laden.opnieuw'));
    expect(mocks.herlaad).toHaveBeenCalledTimes(1);
  });

  it.each(MET_PROFIEL)('%s: een ontbrekend profiel toont de lege staat', async (id) => {
    mocks.profiel = undefined;
    const s = await toon(id);
    expect(s.tekst()).toContain(t('profiel.leeg_titel'));
    expect(s.tekst()).toContain(t('profiel.leeg_tekst'));
  });

  it('uiterlijk wacht niet op het profiel: ook zonder profiel en met een fout staat het paneel er', async () => {
    mocks.profiel = undefined;
    mocks.error = new Error('netwerk');
    const s = await toon('uiterlijk');
    expect(s.tekst()).not.toContain(t('laden.mislukt'));
    expect(s.tekst()).toContain(t('instellingen.uiterlijk_titel'));
  });
});

const primairen = () => [...document.querySelectorAll('[data-variant="primair"]')];

/** De bewaarknop van een paneel, voor zover het er een heeft. Alle andere panelen bewaren direct bij het kiezen. */
const BEWAARKNOP: Record<string, string | null> = {
  // QS8-1038: naam en foto verhuisden van Account naar Over jou, en daarmee de bewaarknop.
  'over-jou': t('profiel.naam_bewaren'),
  voortgang: null,
  voorkeuren: null,
  meldingen: t('profiel.herinnering_bewaren'),
  installeren: null,
  privacy: null,
  uiterlijk: null,
  account: null,
};

describe('Instellingen: één primaire handeling waar bewaard wordt (QS8-754 AC5)', () => {
  it('elk onderdeel heeft een vastgelegde regel', () => {
    expect(Object.keys(BEWAARKNOP).sort()).toEqual([...ONDERDEEL_IDS].sort());
  });

  it.each(ONDERDEEL_IDS)('%s: de primaire knop is de bewaarknop, of er is geen', async (id) => {
    await toon(id);
    const bewaar = BEWAARKNOP[id];
    expect(primairen().map((e) => e.textContent || e.querySelector('[aria-label]')?.getAttribute('aria-label'))).toEqual(bewaar === null ? [] : [bewaar]);
  });
});

/**
 * De rij van het getoonde onderdeel zegt het tegen een schermlezer — QS8-803.
 *
 * ⚠️ **`aria-current="page"`, niet `aria-selected` en niet `aria-pressed`.** Elk onderdeel is een eigen route
 *    (`/instellingen/[onderdeel]`), net als een tabblad van de Taakbalk: de lijst zegt wáár je bent, niet wat
 *    je gekozen hebt. react-native-web zet `accessibilityState` niet in de DOM, dus dit leest de DOM.
 *
 * IJKING — met de hand, 23-11-2026: `aria-current` weg uit `Lijstrij` -> 5 rood; `aria-current="page"` op elke
 *    rij -> 5 rood; `aria-selected={actief}` erbij -> 5 rood (en de bronscan in `stand-aria.test.ts`).
 */
describe('Instellingen: de lijst zegt welk onderdeel getoond wordt (QS8-803)', () => {
  // ⚠️ react-native-web leest de breedte uit `documentElement.clientWidth`, en die is onder jsdom 0: zonder dit
  //    rendert het smalle scherm, zonder lijst naast het paneel, en is er niets te toetsen.
  const BREED = 1280;
  beforeEach(() => {
    Object.defineProperty(document.documentElement, 'clientWidth', { value: BREED, configurable: true });
    window.dispatchEvent(new Event('resize'));
  });
  afterEach(() => {
    delete (document.documentElement as { clientWidth?: number }).clientWidth;
    window.dispatchEvent(new Event('resize'));
  });

  it('de breedte is breed genoeg voor de lijst naast het paneel', () => {
    expect(paneelNaastLijst(BREED)).toBe(true);
  });

  it.each(ONDERDEEL_IDS)('%s: precies die rij is aria-current=page, de andere rijen niet', async (id) => {
    await toon(id);
    const rijen = ONDERDELEN.map((o) => {
      const e = document.querySelector(`[role="button"][aria-label="${t(o.titel)}"]`);
      expect(e, o.id).not.toBeNull();
      return [o.id, e!.getAttribute('aria-current')] as const;
    });
    expect(rijen).toStrictEqual(ONDERDELEN.map((o) => [o.id, o.id === id ? 'page' : null]));
    expect(document.querySelector('[aria-selected]')).toBeNull();
  });
});

/**
 * Ruimte tussen de kaarten van een profielsubpagina, zoals in InfluCoach — verzoek Quinten 23-12-2026 op #1061.
 *
 * ⚠️ De belofte: waar in een paneel twee kaarten onder elkaar staan, staat er `KAARTAFSTAND` tussen, en die is
 *    11, gemeten in InfluCoach (a0c86c8: `.card { margin: 0 0 11px }`). Gemeten aan het DOM: elk element met
 *    minstens twee kaarten (rand én hoek) als kind.
 *
 * IJKING — met de hand, 23-12-2026: `paneel: { gap: 0 }` in `Instellingenscherm` -> rood op elk paneel met
 *    profiel; `KAARTAFSTAND = space.blokGap + 3` -> rood op 'is gemeten'.
 */
describe('Instellingen: ruimte tussen de kaarten van een subpagina (#1061)', () => {
  it('is gemeten: 11, de kaartafstand van InfluCoach, en dat is space.blokGap', () => {
    expect(KAARTAFSTAND).toBe(11);
  });

  const isKaart = (e: Element) => {
    const s = getComputedStyle(e);
    return parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0;
  };

  // App installeren heeft één kaart: daar is niets tussen. De rest moet er minstens één paar hebben, anders toetst
  // deze test niets (een detector die niets vindt is groen).
  const MET_PAAR = MET_PROFIEL.filter((id) => id !== 'installeren');
  it.each(MET_PAAR)('%s: tussen twee kaarten onder elkaar staat KAARTAFSTAND', async (id) => {
    await toon(id);
    const houders = [...document.querySelectorAll('div')].filter(
      (d) => [...d.children].filter(isKaart).length >= 2 && getComputedStyle(d).flexDirection !== 'row',
    );
    expect(houders.length, 'een paneel met minstens twee kaarten').toBeGreaterThan(0);
    for (const h of houders) expect(parseFloat(getComputedStyle(h).rowGap), h.getAttribute('aria-label') ?? id).toBe(KAARTAFSTAND);
  });
});
