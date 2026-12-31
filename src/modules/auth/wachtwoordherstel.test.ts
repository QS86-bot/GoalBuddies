import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError, AuthWeakPasswordError } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { STANDAARDTAAL, zetTaal } from '../../shared/i18n';
import { en } from '../../shared/i18n/en';
import { nl } from '../../shared/i18n/nl';

/**
 * Wachtwoord vergeten — QS8-1059. De naad is de aanroep naar Supabase Auth: wat
 * gaat erin (`redirectTo`), en wat ziet de gebruiker bij elk antwoord dat
 * terugkomt.
 *
 * IJKING — met de hand gedraaid op 23-12-2026, één mutatie per grendel:
 *
 *   A  `redirectTo` weggelaten uit `resetPasswordForEmail`                 → 1 rood ("redirectTo")
 *   B  een 429 doorgegeven als `auth.fout.te_vaak`                         → 3 rood ("verraadt niet")
 *   C  de client-rem uit (`wachttijdOver` geeft altijd 0)                  → 2 rood ("rem")
 *   D  `herstelstand()` opent het formulier op een sessie zonder signaal   → 1 rood ("sessie alleen")
 *   E  `herstelfout()` zonder de tak voor "different from the old"         → 1 rood ("zelfde")
 *   K  `isZekerGeenVerbinding()` zonder `status === 0` (de oude, kale toets) → 3 rood (500, 504, timeout)
 *   L  `isZekerGeenVerbinding()` zonder de duur                             → 1 rood ("timeout")
 *   M  `signOut({ scope: 'others' })` weggehaald                           → 1 rood ("andere sessies")
 *
 * QS8-1071, 24-12-2026:
 *
 *   W  `isRemPerIp()` toetst alleen `status === 429` (elke 429)              → 3 rood (beide mailremmen en "andere code")
 *   X  `isRemPerIp()` geeft altijd false                                    → 2 rood ("rem per IP", NL en EN)
 *   Y  de tak `if (isRemPerIp(error))` uit `vraagHerstelAan()`               → 2 rood ("rem per IP", NL en EN)
 *
 * De routewacht (in `routewacht.test.ts`), op dezelfde dag:
 *
 *   I  `wachtwoord-nieuw` uit `PUBLIEKE_WORTELS`                           → 1 rood
 *   J  `wachtwoord-vergeten` uit `UITGELOGDE_WORTELS`                      → 1 rood
 */
const resetPasswordForEmail = vi.fn();
const updateUser = vi.fn();
const signOut = vi.fn();

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('../../lib/supabase', () => ({
  supabase: () => ({ auth: { resetPasswordForEmail, updateUser, signOut } }),
}));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('../../lib/env', () => ({ clientEnv: () => ({ appUrl: 'https://goalbuddies.q-projects.tech/' }) }));

const {
  HERSTEL_PAD,
  HERSTEL_WACHTTIJD_MS,
  herstelRedirect,
  herstelsignaalUit,
  herstelstand,
  stelNieuwWachtwoordIn,
  vergeetLaatsteAanvraag,
  vraagHerstelAan,
  wachttijdOver,
  SNEL_MISLUKT_MS,
} = await import('./wachtwoordherstel');

const T0 = 1_800_000_000_000;

beforeEach(() => {
  vergeetLaatsteAanvraag();
  resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  updateUser.mockResolvedValue({ data: { user: {} }, error: null });
  signOut.mockResolvedValue({ error: null });
});

afterEach(() => {
  zetTaal(STANDAARDTAAL);
  resetPasswordForEmail.mockReset();
  updateUser.mockReset();
  signOut.mockReset();
});

describe('herstelmail aanvragen', () => {
  it('roept resetPasswordForEmail aan met het genormaliseerde adres en redirectTo naar het herstelscherm', async () => {
    const uitkomst = await vraagHerstelAan('  Iemand@Example.com ', T0);

    expect(uitkomst).toEqual({ ok: true });
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(1);
    expect(resetPasswordForEmail).toHaveBeenCalledWith('iemand@example.com', {
      redirectTo: 'https://goalbuddies.q-projects.tech/wachtwoord-nieuw',
    });
  });

  it('de route in redirectTo is het pad van het scherm', () => {
    expect(HERSTEL_PAD).toBe('/wachtwoord-nieuw');
    expect(herstelRedirect('https://a.example//')).toBe('https://a.example/wachtwoord-nieuw');
  });

  it('weigert een ongeldig adres zonder Supabase aan te roepen', async () => {
    const uitkomst = await vraagHerstelAan('geen-adres', T0);
    expect(uitkomst).toMatchObject({ ok: false, veld: 'email' });
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  /**
   * ⚠️ De belofte: geen enkel antwoord van de server is van buiten te
   *    onderscheiden van een geslaagde aanvraag. Een 429 (de rem per adres) en
   *    een 500 (verzenden mislukt) raken alleen een bekend adres.
   */
  it.each([
    ['een 429 per adres', new AuthApiError('For security purposes, you can only request this after 59 seconds.', 429, 'over_email_send_rate_limit')],
    ['een algemene mailrem', new AuthApiError('email rate limit exceeded', 429, 'over_email_send_rate_limit')],
    // ⚠️ De vorm die auth-js écht oplevert: een 500 is een AuthRetryableFetchError mét status
    //    (`lib/fetch.js`, NETWORK_ERROR_CODES). Hier stond eerst een AuthApiError, en daarmee
    //    bleef deze test groen terwijl het scherm "geen verbinding" toonde (security-review).
    ['een mislukte verzending (500)', new AuthRetryableFetchError('Error sending recovery email', 500)],
    ['een gateway-fout (504)', new AuthRetryableFetchError('HTTP 504', 504)],
    ['een onbekend adres (GoTrue geeft 200)', null],
  ])('verraadt niet of het adres bestaat: %s geeft dezelfde uitkomst', async (_naam, fout) => {
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: fout });
    expect(await vraagHerstelAan('iemand@example.com', T0)).toEqual({ ok: true });
  });

  /**
   * ⚠️ QS8-1071, besluit Quinten: alleen de rem per IP krijgt een eigen zin. Die geldt vóór GoTrue het adres
   *    opzoekt, dus hij zegt niets over het adres. De twee mailremmen hierboven raken alleen een bekend adres.
   */
  it.each([
    ['nl', nl['auth.herstel.te_vaak']],
    ['en', en['auth.herstel.te_vaak']],
  ] as const)('de rem per IP krijgt de wachtzin (%s), en geen andere fout krijgt hem', async (taal, zin) => {
    zetTaal(taal);
    resetPasswordForEmail.mockResolvedValue({
      data: {},
      error: new AuthApiError('Request rate limit reached', 429, 'over_request_rate_limit'),
    });
    expect(await vraagHerstelAan('iemand@example.com', T0)).toEqual({ ok: false, melding: zin });
  });

  it('de wachtzin staat in beide talen, zoals Quinten hem besloot', () => {
    expect(nl['auth.herstel.te_vaak']).toBe('Je hebt het net al een paar keer geprobeerd. Probeer het over een uur opnieuw.');
    expect(en['auth.herstel.te_vaak']).toBe("You've tried a few times already. Try again in an hour.");
  });

  it('een andere code met status 429, of over_request_rate_limit zonder 429, is geen rem per IP', async () => {
    for (const fout of [
      new AuthApiError('x', 429, 'iets_nieuws'),
      new AuthApiError('x', 429, undefined),
      new AuthApiError('x', 400, 'over_request_rate_limit'),
    ]) {
      resetPasswordForEmail.mockResolvedValue({ data: {}, error: fout });
      expect(await vraagHerstelAan('iemand@example.com', T0)).toEqual({ ok: true });
      vergeetLaatsteAanvraag();
    }
  });

  it('geen verbinding is wél een fout, want die hangt niet van het adres af', async () => {
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('Failed to fetch', 0) });
    const uitkomst = await vraagHerstelAan('iemand@example.com', T0);
    expect(uitkomst).toEqual({ ok: false, melding: nl['auth.fout.geen_verbinding'] });
  });

  it('een timeout is geen "geen verbinding": een trage mailer raakt alleen een bekend adres', async () => {
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: new AuthRetryableFetchError('signal timed out', 0) });
    let tik = T0;
    const klok = () => (tik += SNEL_MISLUKT_MS);
    expect(await vraagHerstelAan('iemand@example.com', T0, klok)).toEqual({ ok: true });
  });

  it('de rem: binnen zestig seconden gaat er geen tweede verzoek de deur uit', async () => {
    await vraagHerstelAan('iemand@example.com', T0);
    const tweede = await vraagHerstelAan('ander@example.com', T0 + HERSTEL_WACHTTIJD_MS - 1);

    expect(tweede).toEqual({ ok: false, melding: nl['auth.herstel.wacht'] });
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(1);

    expect(await vraagHerstelAan('iemand@example.com', T0 + HERSTEL_WACHTTIJD_MS)).toEqual({ ok: true });
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(2);
  });

  it('de rem: wachttijdOver telt af tot nul', () => {
    expect(wachttijdOver(null, T0)).toBe(0);
    expect(wachttijdOver(T0, T0)).toBe(HERSTEL_WACHTTIJD_MS);
    expect(wachttijdOver(T0, T0 + 10_000)).toBe(HERSTEL_WACHTTIJD_MS - 10_000);
    expect(wachttijdOver(T0, T0 + HERSTEL_WACHTTIJD_MS + 5)).toBe(0);
  });

  it('een mislukte verbinding zet de rem niet: opnieuw proberen mag meteen', async () => {
    resetPasswordForEmail.mockResolvedValueOnce({ data: {}, error: new AuthRetryableFetchError('Failed to fetch', 0) });
    await vraagHerstelAan('iemand@example.com', T0);
    expect(await vraagHerstelAan('iemand@example.com', T0 + 1)).toEqual({ ok: true });
  });
});

describe('de bevestigingstekst', () => {
  it('staat woordelijk zoals het issue hem vraagt, in beide talen', () => {
    expect(nl['auth.herstel.bevestiging']).toBe('Als dit adres bij ons bekend is, krijg je een mail met een link.');
    expect(en['auth.herstel.bevestiging']).toBe("If this address is registered, you'll get an email with a link.");
  });

  it.each([
    ['nl', nl],
    ['en', en],
  ] as const)('zegt in %s niets dat alleen voor een bekend of onbekend adres waar is', (_taal, catalogus) => {
    for (const sleutel of ['auth.herstel.bevestiging', 'auth.herstel.geen_mail', 'auth.herstel.wacht'] as const) {
      expect(catalogus[sleutel]).not.toMatch(/niet gevonden|onbekend adres|geen account|not found|no account|unknown/i);
    }
  });
});

describe('herstelstand', () => {
  const herstel = { herstel: true, fout: false, code: true };
  const niets = { herstel: false, fout: false, code: false };
  const verlopen = { herstel: false, fout: true, code: false };
  const elders = { herstel: false, fout: false, code: true };

  it('opent het formulier alleen met een herstelsignaal en een sessie', () => {
    expect(herstelstand({ laadt: false, heeftSessie: true, signaal: herstel })).toBe('formulier');
  });

  it('een sessie alleen opent het formulier niet', () => {
    expect(herstelstand({ laadt: false, heeftSessie: true, signaal: niets })).toBe('geen_link');
  });

  it('een code met een sessie maar zonder herstelmelding opent het formulier niet (QS8-1099)', () => {
    expect(herstelstand({ laadt: false, heeftSessie: true, signaal: elders })).toBe('geen_link');
  });

  it('een code zonder sessie is in een andere browser aangevraagd (QS8-1099)', () => {
    expect(herstelstand({ laadt: false, heeftSessie: false, signaal: elders })).toBe('elders');
    expect(herstelstand({ laadt: true, heeftSessie: false, signaal: elders })).toBe('laden');
  });

  it('een verlopen link wint van alles, ook van een sessie', () => {
    expect(herstelstand({ laadt: false, heeftSessie: true, signaal: verlopen })).toBe('verlopen');
    expect(herstelstand({ laadt: true, heeftSessie: false, signaal: verlopen })).toBe('verlopen');
  });

  it('laadt zolang de sessie laadt', () => {
    expect(herstelstand({ laadt: true, heeftSessie: false, signaal: herstel })).toBe('laden');
  });

  it('een herstelsignaal zonder sessie is een link die niet (meer) werkt', () => {
    expect(herstelstand({ laadt: false, heeftSessie: false, signaal: herstel })).toBe('verlopen');
  });

  const op = (zoek: string, hash = '', pad = '/wachtwoord-nieuw') => ({ hash, zoek, pad });

  it('leest de vormen die GoTrue onder PKCE in de adresbalk zet', () => {
    expect(herstelsignaalUit(op('?code=abc&sb_flow_id=f'), true)).toEqual(herstel);
    expect(herstelsignaalUit(op('?code=abc'), false)).toEqual(elders);
    expect(herstelsignaalUit(op('?code=abc', '', '/wachtwoord-nieuw/'), true)).toEqual(herstel);
    const fout = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid&sb=';
    expect(herstelsignaalUit(op('?error_code=otp_expired', fout), true)).toEqual(verlopen);
    expect(herstelsignaalUit(op('?error_description=x'), false)).toEqual(verlopen);
    expect(herstelsignaalUit(op('', ''), true)).toEqual(niets);
  });

  it('een code buiten het herstelpad is geen herstel', () => {
    expect(herstelsignaalUit(op('?code=abc', '', '/'), true)).toEqual(niets);
  });

  it('de tokens van de oude implicit flow zijn geen herstel meer, wel een link die hier niets opleverde (QS8-1099)', () => {
    expect(herstelsignaalUit(op('', '#access_token=x&refresh_token=y&type=recovery'), false)).toEqual(elders);
  });
});

describe('nieuw wachtwoord instellen', () => {
  it('roept updateUser aan met het nieuwe wachtwoord', async () => {
    expect(await stelNieuwWachtwoordIn('een lange zin als wachtwoord')).toEqual({ ok: true });
    expect(updateUser).toHaveBeenCalledWith({ password: 'een lange zin als wachtwoord' });
  });

  it('zet daarna de andere sessies uit, en houdt deze', async () => {
    await stelNieuwWachtwoordIn('een lange zin als wachtwoord');
    expect(signOut).toHaveBeenCalledWith({ scope: 'others' });
  });

  it('een mislukt uitloggen van de andere sessies maakt het herstel niet mislukt', async () => {
    signOut.mockResolvedValue({ error: new AuthRetryableFetchError('Failed to fetch', 0) });
    expect(await stelNieuwWachtwoordIn('een lange zin als wachtwoord')).toEqual({ ok: true });
  });

  it('een mislukt updateUser zet niemand uit', async () => {
    updateUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() });
    await stelNieuwWachtwoordIn('een lange zin als wachtwoord');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('houdt dezelfde eisen aan als het aanmelden, vóór er een verzoek uitgaat', async () => {
    expect(await stelNieuwWachtwoordIn('kort')).toEqual({ ok: false, melding: nl['validatie.wachtwoord_kort'], veld: 'wachtwoord' });
    expect(await stelNieuwWachtwoordIn('😀'.repeat(19))).toMatchObject({ ok: false, veld: 'wachtwoord' });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it.each([
    ['te zwak', new AuthWeakPasswordError('Password is known to be weak and easy to guess', 422, ['pwned']), nl['auth.fout.zwak_wachtwoord'], 'wachtwoord'],
    ['verlopen sessie', new AuthSessionMissingError(), nl['auth.herstel.verlopen_tekst'], undefined],
    ['verlopen token', new AuthApiError('JWT expired', 401, 'bad_jwt'), nl['auth.herstel.verlopen_tekst'], undefined],
    ['zelfde als het oude', new AuthApiError('New password should be different from the old password.', 422, 'same_password'), nl['auth.herstel.zelfde'], 'wachtwoord'],
    ['netwerkfout', new AuthRetryableFetchError('Failed to fetch', 0), nl['auth.fout.geen_verbinding'], undefined],
    ['onbekend', new AuthApiError('Database error saving user', 500, 'unexpected_failure'), nl['auth.fout.algemeen'], undefined],
  ])('vertaalt %s', async (_naam, fout, melding, veld) => {
    updateUser.mockResolvedValue({ data: { user: null }, error: fout });
    const uitkomst = await stelNieuwWachtwoordIn('een lange zin als wachtwoord');
    expect(uitkomst).toEqual({ ok: false, melding, ...(veld === undefined ? {} : { veld }) });
  });

  it('volgt de taal van de gebruiker', async () => {
    zetTaal('en');
    updateUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() });
    expect(await stelNieuwWachtwoordIn('een lange zin als wachtwoord')).toEqual({
      ok: false,
      melding: en['auth.herstel.verlopen_tekst'],
    });
  });
});
