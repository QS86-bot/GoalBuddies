import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { STANDAARDTAAL, zetTaal } from '../../shared/i18n';
import { nl } from '../../shared/i18n/nl';

/**
 * De bevestigingsmail na het aanmelden — QS8-1063. De naad is de aanroep naar Supabase Auth: wat zegt `signUp` over
 * de sessie, en wat ziet de gebruiker bij elk antwoord op `resend`.
 *
 * IJKING — met de hand gedraaid op 24-12-2026, één mutatie per grendel: zie het verslag bij QS8-1063.
 *
 *   A  `onthoudBevestigmail()` uit `signUpWithEmail` gehaald                     → "de rem start bij de aanmelding" rood
 *   B  `bevestigen` afgeleid uit `data.user.identities`                          → rood op de identities-toets
 */
const signUp = vi.fn();
const resend = vi.fn();

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ auth: { signUp, resend } }) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('../../lib/env', () => ({ clientEnv: () => ({ appUrl: 'https://goalbuddies.q-projects.tech/' }) }));

const { signUpWithEmail } = await import('./api');
const { BEVESTIG_WACHTTIJD_MS, bevestigWachttijd, opnieuwVersturen, vergeetLaatsteBevestigmail } = await import(
  './aanmeldbevestiging'
);
const { SNEL_MISLUKT_MS } = await import('./wachtwoordherstel');

const T0 = 1_800_000_000_000;
const INVOER = { email: 'iemand@example.com', wachtwoord: 'een zin die aan het schema voldoet' };

beforeEach(() => {
  vergeetLaatsteBevestigmail();
  signUp.mockResolvedValue({ data: { session: null, user: {} }, error: null });
  resend.mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  vi.useRealTimers();
  zetTaal(STANDAARDTAAL);
  signUp.mockReset();
  resend.mockReset();
});

describe('aanmelden zegt of er bevestigd moet worden', () => {
  it('zonder sessie: bevestigen', async () => {
    expect(await signUpWithEmail(INVOER)).toEqual({ ok: true, bevestigen: true });
  });

  it('met sessie: niet bevestigen, en er loopt geen rem', async () => {
    signUp.mockResolvedValue({ data: { session: { access_token: 'x' }, user: {} }, error: null });
    expect(await signUpWithEmail(INVOER)).toEqual({ ok: true, bevestigen: false });
    expect(bevestigWachttijd()).toBe(0);
  });

  it('een bestaand adres (lege identities) is niet te onderscheiden van een nieuw adres', async () => {
    signUp.mockResolvedValue({ data: { session: null, user: { identities: [] } }, error: null });
    const bestaand = await signUpWithEmail(INVOER);
    signUp.mockResolvedValue({ data: { session: null, user: { identities: [{}] } }, error: null });
    expect(await signUpWithEmail(INVOER)).toEqual(bestaand);
  });
});

describe('mail opnieuw sturen', () => {
  it('vraagt Supabase om de aanmeldmail, met het genormaliseerde adres', async () => {
    expect(await opnieuwVersturen('  Iemand@Example.com ', T0)).toEqual({ ok: true });
    expect(resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'iemand@example.com',
      // ⚠️ Het label waaraan de onboarding onder PKCE een bevestiging herkent (QS8-1099).
      options: { emailRedirectTo: 'https://goalbuddies.q-projects.tech/?link=aanmelding' },
    });
  });

  it('weigert een ongeldig adres zonder Supabase aan te roepen', async () => {
    expect(await opnieuwVersturen('geen-adres', T0)).toMatchObject({ ok: false, veld: 'email' });
    expect(resend).not.toHaveBeenCalled();
  });

  it.each([
    ['een 429 per adres', new AuthApiError('For security purposes, you can only request this after 59 seconds.', 429, 'over_email_send_rate_limit')],
    ['een mislukte verzending (500)', new AuthRetryableFetchError('Error sending confirmation email', 500)],
  ])('verraadt niet of het adres bestaat: %s geeft dezelfde uitkomst', async (_naam, fout) => {
    resend.mockResolvedValue({ data: {}, error: fout });
    expect(await opnieuwVersturen('iemand@example.com', T0)).toEqual({ ok: true });
  });

  it('een trage status 0 is een antwoord, geen "geen verbinding"', async () => {
    resend.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('signal timed out', 0) });
    let tik = T0;
    expect(await opnieuwVersturen('iemand@example.com', T0, () => (tik += SNEL_MISLUKT_MS))).toEqual({ ok: true });
  });

  it('een snelle status 0 is geen verbinding, en zet de rem niet', async () => {
    resend.mockResolvedValueOnce({ data: {}, error: new AuthRetryableFetchError('Failed to fetch', 0) });
    expect(await opnieuwVersturen('iemand@example.com', T0)).toEqual({ ok: false, melding: nl['auth.fout.geen_verbinding'] });
    expect(await opnieuwVersturen('iemand@example.com', T0 + 1)).toEqual({ ok: true });
  });

  it('de rem: vóór zestig seconden gaat er geen tweede verzoek de deur uit', async () => {
    await opnieuwVersturen('iemand@example.com', T0);
    const tweede = await opnieuwVersturen('iemand@example.com', T0 + BEVESTIG_WACHTTIJD_MS - 1);

    expect(tweede).toEqual({ ok: false, melding: nl['auth.inbox.wacht'] });
    expect(resend).toHaveBeenCalledTimes(1);
    expect(await opnieuwVersturen('iemand@example.com', T0 + BEVESTIG_WACHTTIJD_MS)).toEqual({ ok: true });
    expect(resend).toHaveBeenCalledTimes(2);
  });

  it('de rem start bij de aanmelding', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
    await signUpWithEmail(INVOER);

    expect(await opnieuwVersturen('iemand@example.com', T0 + BEVESTIG_WACHTTIJD_MS - 1)).toMatchObject({ ok: false });
    expect(resend).not.toHaveBeenCalled();
    expect(await opnieuwVersturen('iemand@example.com', T0 + BEVESTIG_WACHTTIJD_MS)).toEqual({ ok: true });
  });
});
