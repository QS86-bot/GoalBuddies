// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import { en } from '@/shared/i18n/en';
import { nl } from '@/shared/i18n/nl';

import { renderScherm, router, ruimAllesOp } from './scherm';

/**
 * Het aanmeldscherm na K11, K13 en K14 — QS8-1063. Alleen de Supabase-client is nagemaakt; `signUpWithEmail`,
 * `opnieuwVersturen` en het scherm zijn echt.
 *
 * IJKING — met de hand gedraaid op 24-12-2026, één mutatie per grendel:
 *
 *   C  `zonderSpraak` van het werkcodeveld gehaald              → "zonder microfoon" rood
 *   D  het werkblok standaard open (`useState(true)`)           → "pas na de link" rood
 *   E  het oog weer buiten het omhulsel van het veld            → "deelt een omhulsel" rood
 */
const db = vi.hoisted(() => ({ signUp: vi.fn(), resend: vi.fn() }));

vi.mock('@/lib/supabase', () => ({ supabase: () => ({ auth: { signUp: db.signUp, resend: db.resend } }) }));
vi.mock('@/lib/env', () => ({ clientEnv: () => ({ appUrl: 'https://app.test' }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', async () => ({
  ...(await vi.importActual<object>('../../src/modules/auth/api')),
  ...(await vi.importActual<object>('../../src/modules/auth/aanmeldbevestiging')),
  ...(await vi.importActual<object>('../../src/modules/auth/aanmeldmodus')),
  oauthProviders: () => [],
  useLinksignaal: () => false,
  VERGETEN_PAD: '/wachtwoord-vergeten',
}));
vi.mock('@/modules/goals', () => ({ proefplanSleutel: () => null }));
vi.mock('@/modules/organisaties', () => ({ bewaarWerkcode: vi.fn() }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const ADRES = 'een.heel.lang.adres.dat.niet.wordt.afgekapt@voorbeeld-van-een-domein.nl';

async function typ(veld: Element | undefined, tekst: string) {
  if (!veld) throw new Error('Geen veld.');
  const zet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    zet.call(veld, tekst);
    veld.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function scherm() {
  const { default: Aanmelden } = await import('../../app/aanmelden');
  return renderScherm(Aanmelden);
}

/** Op het aanmeldscherm in de modus "Account maken" een account maken. */
async function maakAccount() {
  const s = await scherm();
  await s.klik(t('aanmelden.ben_nieuw'));
  const [mail, wachtwoord] = [...document.querySelectorAll('input')];
  await typ(mail, ADRES);
  await typ(wachtwoord, 'een-lang-wachtwoord-1');
  await s.klik(t('aanmelden.knop_nieuw'));
  return s;
}

beforeEach(async () => {
  vi.resetModules();
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => {} } as never);
  Object.assign(router, { canGoBack: () => false });
  db.signUp.mockReset().mockResolvedValue({ data: { session: null, user: {} }, error: null });
  db.resend.mockReset().mockResolvedValue({ data: {}, error: null });
});
afterEach(() => {
  ruimAllesOp();
  vi.useRealTimers();
});

describe('de werkroute (K11)', () => {
  it('toont het werkcodeveld pas na de link, zonder microfoon', async () => {
    // Met een herkenner in de browser: anders zou er sowieso geen microfoon staan en toetste dit niets.
    vi.stubGlobal('webkitSpeechRecognition', class {});
    const s = await scherm();
    const codeveld = () => document.querySelector(`[aria-label="${t('organisatie.code_label')}"]`);
    expect(codeveld()).toBeNull();
    expect(s.tekst()).not.toContain(t('aanmelden.werk_kop'));

    await s.klik(t('aanmelden.werk_link'));

    expect(codeveld()).not.toBeNull();
    expect(s.tekst()).toContain(t('aanmelden.werk_kop'));
    // De microfoon wacht op de opslag van "uitleg gezien"; pas daarna zegt zijn afwezigheid iets.
    await s.wacht();
    expect(document.querySelector(`[aria-label$=": ${t('organisatie.code_label')}"]`)).toBeNull();
    vi.unstubAllGlobals();
  });

  it('de positionering noemt geen leeftijds- of groepsgrens meer', () => {
    expect(nl['aanmelden.positionering']).not.toContain('25');
    expect(en['aanmelden.positionering']).not.toContain('25');
  });
});

describe('check je inbox (K13)', () => {
  it('staat in plaats van het formulier, met het hele adres', async () => {
    const s = await maakAccount();

    expect(s.tekst()).toContain(t('auth.inbox.kop'));
    expect(s.tekst()).toContain(ADRES);
    expect(document.querySelectorAll('input')).toHaveLength(0);
    // De rem loopt al sinds de aanmelding.
    expect(s.isUitgeschakeld(t('auth.inbox.opnieuw'))).toBe(true);
    expect(db.resend).not.toHaveBeenCalled();
  });

  it('na een minuut kan de mail opnieuw, en de bevestiging is neutraal', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const s = await maakAccount();
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    await s.klik(t('auth.inbox.opnieuw'));

    expect(db.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: ADRES,
      options: { emailRedirectTo: 'https://app.test/?link=aanmelding' },
    });
    expect(s.tekst()).toContain(t('auth.inbox.opnieuw_gedaan'));
    expect(s.isUitgeschakeld(t('auth.inbox.opnieuw'))).toBe(true);
  });

  it('"ander adres" brengt het formulier terug', async () => {
    const s = await maakAccount();
    await s.klik(t('auth.inbox.ander_adres'));
    expect(document.querySelectorAll('input')).toHaveLength(2);
    expect(s.tekst()).not.toContain(t('auth.inbox.kop'));
  });

  it('met een sessie komt de inboxstand niet', async () => {
    db.signUp.mockResolvedValue({ data: { session: {}, user: {} }, error: null });
    const s = await maakAccount();
    expect(s.tekst()).not.toContain(t('auth.inbox.kop'));
  });
});

describe('het oog staat in het wachtwoordveld (K14)', () => {
  it('deelt een omhulsel met het invoerveld en niets anders', async () => {
    const { Field } = await import('@/shared/ui/Field');
    await renderScherm(() => createElement(Field, { label: 'Wachtwoord', value: '', onChangeText: () => {}, wachtwoord: true }));

    const invoer = document.querySelector('input')!;
    const oog = document.querySelector(`[aria-label="${t('veld.wachtwoord_tonen')}"]`)!;
    const omhulsel = invoer.parentElement!;
    expect(omhulsel.contains(oog)).toBe(true);
    expect(omhulsel.textContent).toBe('');
  });
});
