// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Van een herstellink onder PKCE naar wat `/wachtwoord-nieuw` toont — QS8-1099.
 *
 * ⚠️ **De naad is de paginalading en de gebeurtenis.** De link eindigt op `?code=…`. Of het formulier opengaat, hangt
 *    af van twee dingen die op verschillende momenten binnenkomen: de code in de adresbalk bij het laden van de bundel,
 *    en `PASSWORD_RECOVERY` van auth-js (via `meldHerstel()`). `src/modules/auth/pkce-naad.test.ts` toetst dat auth-js
 *    die gebeurtenis alleen in de aanvragende browser geeft; deze test toetst wat het scherm ermee doet.
 *
 * IJKING — met de hand gedraaid op 31-12-2026:
 *   A  in `app/wachtwoord-nieuw.tsx` `herstelsignaal()` weer één keer in `useState` → "de melding komt na het scherm" rood (1)
 *   B  `LEGE_STAND.elders` naar de teksten van `verlopen`                    → "de melding komt na het scherm" en
 *                                                                             "een andere browser" rood (2)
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

/** Laadt de pagina op dit adres; daarna haalt auth-js de code weg, zoals na een geslaagde inwisseling. */
async function laad(adres: string) {
  vi.resetModules();
  window.history.replaceState(null, '', adres);
  const herstel = await import('@/modules/auth/wachtwoordherstel');
  window.history.replaceState(null, '', '/wachtwoord-nieuw');
  const scherm = ((await import('../../app/wachtwoord-nieuw')) as { default: () => null }).default;
  return { herstel, scherm };
}

afterEach(() => {
  ruimAllesOp();
  sessie.email = null;
  window.history.replaceState(null, '', '/');
});

describe('/wachtwoord-nieuw onder PKCE', () => {
  it('zelfde browser: met de herstelmelding en een sessie gaat het formulier open', async () => {
    const { herstel, scherm } = await laad('/wachtwoord-nieuw?code=abc');
    herstel.meldHerstel();
    sessie.email = 'ik@voorbeeld.nl';
    const tekst = (await renderScherm(scherm)).tekst();
    expect(tekst).toContain('ik@voorbeeld.nl');
    expect(tekst).not.toContain(t('auth.herstel.elders_kop'));
  });

  it('de melding komt na het scherm: het formulier gaat alsnog open', async () => {
    const { herstel, scherm } = await laad('/wachtwoord-nieuw?code=abc');
    const weergave = await renderScherm(scherm);
    expect(weergave.tekst()).toContain(t('auth.herstel.elders_kop'));
    // Zoals `SessionProvider`: eerst de melding, dan de sessie, en dan rendert hetzelfde scherm opnieuw.
    herstel.meldHerstel();
    sessie.email = 'ik@voorbeeld.nl';
    await weergave.herrender();
    expect(weergave.tekst()).toContain('ik@voorbeeld.nl');
  });

  it('een andere browser: een code zonder sessie zegt waar de link wel werkt', async () => {
    const { scherm } = await laad('/wachtwoord-nieuw?code=abc');
    const tekst = (await renderScherm(scherm)).tekst();
    expect(tekst).toContain(t('auth.herstel.elders_kop'));
    expect(tekst).toContain(t('auth.herstel.elders_tekst'));
    expect(tekst).not.toContain(t('auth.herstel.verlopen_kop'));
  });

  it('een ingelogde gebruiker met een code maar zonder herstelmelding krijgt geen formulier', async () => {
    const { scherm } = await laad('/wachtwoord-nieuw?code=abc');
    sessie.email = 'ik@voorbeeld.nl';
    expect((await renderScherm(scherm)).tekst()).toContain(t('auth.herstel.geen_link_kop'));
  });
});
