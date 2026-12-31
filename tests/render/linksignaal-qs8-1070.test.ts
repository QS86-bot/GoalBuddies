// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Van de link in de mail naar wat het scherm zegt — QS8-1070.
 *
 * ⚠️ **De naad is de paginalading.** GoTrue zet de uitkomst van `/verify` in de hash; `detectSessionInUrl` wist hem na
 *    een geslaagde link en `router.replace` neemt hem niet mee. Of het scherm het nog weet, hangt er dus van af dat de
 *    hash bij het laden van de bundel gelezen wordt. Deze test zet de hash vóór de import en rendert dan het scherm;
 *    `vi.resetModules()` is de herlaadknop van de browser.
 *
 * 📏 Gemeten op 24-12-2026 in de auth-logs: dezelfde bevestigingslink twee keer binnen achttien seconden geopend, de
 *    tweede keer "One-time token not found", en de bezoeker stond zonder melding op `/aanmelden`.
 *
 * ⚠️ Ijking met de hand (24-12-2026):
 *    Q. de hash pas in `useLinksignaal()` lezen, dus na het wissen → "een gebruikte link", "een geslaagde bevestiging"
 *       en "één keer per paginalading" rood (3).
 *    R. de tekst van de melding in `app/aanmelden.tsx` leeg → "een gebruikte link" en "één keer" rood (2).
 *    S. de tekst van de melding in `app/onboarding/uitleg.tsx` leeg → "een geslaagde bevestiging" rood (1).
 *    W. de melding uit `app/welkom.tsx` weg → "/welkom, waar de routewacht je heen stuurt" rood (1).
 *    V. in `app/onboarding/uitleg.tsx` de sessietoets weg (`email ?? ''` in plaats van `null`) → "zonder sessie" rood (1).
 *    U. `vergeetLinksignaal()` niet aanroepen → "één keer per paginalading" rood (1).
 *
 * QS8-1099 (PKCE), 31-12-2026:
 *    E1. `linkElders` uit de melding in `app/aanmelden.tsx` → "een link uit een andere browser" en "zonder sessie" rood (2).
 *    E2. `linkElders` uit de melding in `app/welkom.tsx` → "/welkom en een link uit een andere browser" rood (1).
 *    (Dat een sessie `elders` vergeet, toetst `src/modules/auth/pkce-naad.test.ts`: hier houdt de mock van
 *    `SessionProvider` een oudere `linksignaal` vast na `vi.resetModules()`, en dan meet de toets het verkeerde exemplaar.)
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
vi.mock('@/lib/supabase', () => ({ supabase: () => ({ auth: {}, rpc: vi.fn() }) }));
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<object>()),
  clientEnv: () => ({ oauthGoogle: '', appUrl: 'https://goalbuddies.test/' }),
}));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const sessie = vi.hoisted(() => ({ email: null as string | null }));
vi.mock('@/modules/auth/SessionProvider', async (orig) => ({
  ...(await orig<object>()),
  useSession: () => ({
    session: sessie.email === null ? null : { user: { id: 'ik', email: sessie.email } },
    userId: sessie.email === null ? null : 'ik',
    loading: false,
  }),
}));

const GEBRUIKT = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
// ⚠️ Sinds QS8-1099 (PKCE): een geslaagde link is een code in de query, met het label van `aanmeldRedirect()`.
const GELUKT = '?link=aanmelding&code=abc';

/** Laadt de pagina opnieuw op dit adres, en wist daarna de hash zoals auth-js en de router dat doen. */
async function laad<T>(adres: string, scherm: string): Promise<T> {
  vi.resetModules();
  window.history.replaceState(null, '', adres);
  await import('@/modules/auth/linksignaal');
  window.history.replaceState(null, '', '/');
  return ((await import(/* @vite-ignore */ scherm)) as { default: T }).default;
}

afterEach(() => {
  ruimAllesOp();
  sessie.email = null;
  window.history.replaceState(null, '', '/');
});

describe('de bevestigingslink', () => {
  it('een gebruikte link: /aanmelden zegt dat de link niet meer werkt', async () => {
    const Aanmelden = await laad<() => null>(`/${GEBRUIKT}`, '../../app/aanmelden');
    const scherm = await renderScherm(Aanmelden);
    expect(scherm.tekst()).toContain(t('auth.link.mislukt'));
    expect(scherm.tekst()).not.toContain(t('auth.link.bevestigd'));
  });

  /**
   * ⚠️ Sinds QS8-1063 stuurt de routewacht een uitgelogde bezoeker van `/` naar `/welkom`, niet naar `/aanmelden`.
   *    Daar landt dus wie een gebruikte link opent; zonder deze test bleef de melding op een scherm staan waar niemand
   *    meer kwam (gemeten in de export bij het inmergen van #1098).
   */
  it('een gebruikte link: /welkom, waar de routewacht je heen stuurt, zegt dat de link niet meer werkt', async () => {
    const Welkom = await laad<() => null>(`/${GEBRUIKT}`, '../../app/welkom');
    expect((await renderScherm(Welkom)).tekst()).toContain(t('auth.link.mislukt'));
  });

  it('een geslaagde bevestiging: de onboarding zegt welk adres bevestigd is', async () => {
    sessie.email = 'nieuw@voorbeeld.nl';
    const Uitleg = await laad<() => null>(`/${GELUKT}`, '../../app/onboarding/uitleg');
    const scherm = await renderScherm(Uitleg);
    expect(scherm.tekst()).toContain(t('auth.link.bevestigd', { email: 'nieuw@voorbeeld.nl' }));
  });

  /**
   * ⚠️ Security-review QS8-1070: de tekst gaat af op wat er in de link stond. Zonder sessie (een vervalst token, dat
   *    auth-js afwijst) zegt hij niets, ook niet op `/aanmelden`.
   */
  it('zonder sessie zegt niemand dat het adres bevestigd is, wat de link ook beweert', async () => {
    const Uitleg = await laad<() => null>(`/${GELUKT}`, '../../app/onboarding/uitleg');
    expect((await renderScherm(Uitleg)).tekst()).not.toContain(t('auth.link.bevestigd', { email: '' }).slice(0, 8));
    ruimAllesOp();
    const Aanmelden = await laad<() => null>(`/${GELUKT}`, '../../app/aanmelden');
    const tekst = (await renderScherm(Aanmelden)).tekst();
    expect(tekst).not.toContain(t('auth.link.bevestigd', { email: '' }).slice(0, 8));
    expect(tekst).not.toContain(t('auth.link.mislukt'));
    // Onder PKCE (QS8-1099) is een code zonder sessie een link uit een andere browser, en dat zegt het scherm.
    expect(tekst).toContain(t('auth.link.elders'));
  });

  it('zonder link: geen melding', async () => {
    const Aanmelden = await laad<() => null>('/', '../../app/aanmelden');
    const scherm = await renderScherm(Aanmelden);
    expect(scherm.tekst()).not.toContain(t('auth.link.mislukt'));
    expect(scherm.tekst()).not.toContain(t('auth.link.bevestigd'));
  });

  it('een foute herstellink laat /aanmelden met rust: die is van het herstelscherm', async () => {
    const Aanmelden = await laad<() => null>(`/wachtwoord-nieuw${GEBRUIKT}`, '../../app/aanmelden');
    const scherm = await renderScherm(Aanmelden);
    expect(scherm.tekst()).not.toContain(t('auth.link.mislukt'));
  });

  it('de melding verschijnt één keer per paginalading', async () => {
    const Aanmelden = await laad<() => null>(`/${GEBRUIKT}`, '../../app/aanmelden');
    expect((await renderScherm(Aanmelden)).tekst()).toContain(t('auth.link.mislukt'));
    ruimAllesOp();
    expect((await renderScherm(Aanmelden)).tekst()).not.toContain(t('auth.link.mislukt'));
  });

  it('een link uit een andere browser: /aanmelden zegt dat hij alleen werkt waar je hem aanvroeg', async () => {
    const Aanmelden = await laad<() => null>(`/${GELUKT}`, '../../app/aanmelden');
    const tekst = (await renderScherm(Aanmelden)).tekst();
    expect(tekst).toContain(t('auth.link.elders'));
    expect(tekst).not.toContain(t('auth.link.mislukt'));
  });

  it('/welkom en een link uit een andere browser', async () => {
    const Welkom = await laad<() => null>('/?code=abc', '../../app/welkom');
    expect((await renderScherm(Welkom)).tekst()).toContain(t('auth.link.elders'));
  });

  it('een code op het herstelpad laat /aanmelden met rust', async () => {
    const Aanmelden = await laad<() => null>('/wachtwoord-nieuw?code=abc', '../../app/aanmelden');
    expect((await renderScherm(Aanmelden)).tekst()).not.toContain(t('auth.link.elders'));
  });
});
