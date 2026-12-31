import { createHash } from 'node:crypto';

import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * De naad link → sessie onder PKCE — QS8-1099 (H2 van QS8-25, login-CSRF van QS8-1059).
 *
 * ⚠️ **De echte `supabase()` uit `lib/supabase` en een echte auth-js, en geen nagebootste client.** De belofte is een
 *    eigenschap van de naad tussen onze instelling (`flowType`), wat auth-js bij het laden van de pagina met de
 *    adresbalk doet, en wat onze signalen daarvan maken. Alleen `fetch` (een kleine GoTrue die een code aan zijn
 *    challenge koppelt, zoals `/token?grant_type=pkce` dat doet) en de browser (adresbalk en localStorage) zijn
 *    nagebootst. Elke "paginalading" laadt de modules opnieuw, met dezelfde localStorage: dat is één browser.
 *
 * IJKING — met de hand gedraaid op 31-12-2026, één mutatie per grendel, en gekeken wélke toets omvalt:
 *
 *   A  `flowType: 'pkce'` weg uit `lib/supabase.ts`                → 4 rood: herstel en aanmelden in dezelfde browser,
 *                                                                    Google, en "#access_token wordt niet overgenomen"
 *   B  `meldHerstel()` weg uit `volgLinkOpGebeurtenis()`             → 1 rood: "herstel, zelfde browser"
 *   C  `herstel: ADRES_BIJ_START.code` (zonder `herstelGemeld`)      → 2 rood: "andere browser" en "met de hand"
 *   D  `emailRedirectTo` weg uit `signUpWithEmail()`                → 1 rood: "aanmelden, zelfde browser"
 *   E  `vergeetLinksignaal('elders')` weg uit `volgLinkOpGebeurtenis()` → 1 rood: "Google"
 *   F  `vergeetHerstelmelding()` bij `SIGNED_OUT` weg                  → 1 rood: "herstel, zelfde browser"
 *
 * ⚠️ Onder A blijven "andere browser" en "login-CSRF" groen. Dat is geen gat in de grendel: deze GoTrue kent alleen
 *    PKCE en geeft implicit nooit tokens, dus zonder PKCE komt er in die twee ook geen sessie. Wat A afvangt, is dat
 *    PKCE aanstaat; wat die twee toetsen, is wat PKCE belooft.
 */

const SUPABASE = 'https://proef.supabase.co';
const APP = 'https://goalbuddies.q-projects.tech';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('react-native-url-polyfill/auto', () => ({}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));
vi.mock('../../lib/observability', () => ({ reportError: () => undefined }));
vi.mock('../../lib/env', () => ({
  clientEnv: () => ({ supabaseUrl: SUPABASE, supabaseAnonKey: 'anon', appUrl: APP }),
}));

function base64url(tekst: string | Buffer): string {
  return Buffer.from(tekst).toString('base64url');
}

function jwt(): string {
  const nu = Math.floor(Date.now() / 1000);
  const lading = { sub: 'u1', role: 'authenticated', email: 'iemand@example.com', exp: nu + 3600, iat: nu };
  return `${base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${base64url(JSON.stringify(lading))}.handtekening`;
}

function json(status: number, lichaam: unknown): Response {
  return new Response(JSON.stringify(lichaam), { status, headers: { 'content-type': 'application/json' } });
}

const GEBRUIKER = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'iemand@example.com' };

/** Een GoTrue in het klein: elke flow die met een challenge start, levert één code op voor die challenge. */
class Gotrue {
  readonly codes = new Map<string, string>();
  readonly verzoeken: string[] = [];
  laatsteTerugkeer = '';
  private teller = 0;

  /** De link uit de mail na `/verify`, of de terugkeer na Google: `redirect_to` plus `?code=`. */
  terugkeer(): string {
    const code = `code-${this.teller}`;
    const url = new URL(this.laatsteTerugkeer || `${APP}/`);
    url.searchParams.set('code', code);
    return url.toString();
  }

  fetch = async (invoer: RequestInfo | URL, opties?: RequestInit): Promise<Response> => {
    const url = new URL(typeof invoer === 'string' ? invoer : invoer instanceof URL ? invoer.href : invoer.url);
    this.verzoeken.push(`${url.pathname}${url.search}`);
    const lichaam = typeof opties?.body === 'string' ? (JSON.parse(opties.body) as Record<string, unknown>) : {};
    if (['/auth/v1/recover', '/auth/v1/signup', '/auth/v1/resend'].includes(url.pathname)) {
      return this.startFlow(String(lichaam.code_challenge ?? ''), url.searchParams.get('redirect_to') ?? '');
    }
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
      const challenge = this.codes.get(String(lichaam.auth_code));
      const verifier = String(lichaam.code_verifier ?? '');
      if (!challenge || base64url(createHash('sha256').update(verifier).digest()) !== challenge) {
        return json(400, { code: 400, error_code: 'flow_state_not_found', msg: 'invalid flow state' });
      }
      this.codes.delete(String(lichaam.auth_code));
      return json(200, { access_token: jwt(), refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user: GEBRUIKER });
    }
    if (url.pathname === '/auth/v1/user') return json(200, GEBRUIKER);
    return json(200, {});
  };

  /** Zoals `signInWithOAuth`: de challenge staat in de query van `/authorize`. */
  startGoogle(adres: string): void {
    const url = new URL(adres);
    this.startFlow(url.searchParams.get('code_challenge') ?? '', url.searchParams.get('redirect_to') ?? '');
  }

  private startFlow(challenge: string, terug: string): Response {
    this.teller += 1;
    this.codes.set(`code-${this.teller}`, challenge);
    this.laatsteTerugkeer = terug;
    return json(200, { id: 'u1', user: GEBRUIKER, session: null });
  }
}

/** Een browser: localStorage en een adresbalk. */
function browser() {
  const kast = new Map<string, string>();
  const opslag = {
    getItem: (k: string) => kast.get(k) ?? null,
    setItem: (k: string, v: string) => void kast.set(k, v),
    removeItem: (k: string) => void kast.delete(k),
  };
  const locatie = { href: '', hash: '', search: '', pathname: '/', assign: vi.fn() };
  const zetAdres = (adres: string): void => {
    const u = new URL(adres);
    Object.assign(locatie, { href: u.toString(), hash: u.hash, search: u.search, pathname: u.pathname });
  };
  const venster = {
    location: locatie,
    history: { state: null, replaceState: (_s: unknown, _t: string, nieuw: string) => zetAdres(nieuw) },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  return { kast, opslag, locatie, venster, zetAdres };
}

type Browser = ReturnType<typeof browser>;

let gotrue: Gotrue;

beforeEach(() => {
  gotrue = new Gotrue();
  vi.stubGlobal('fetch', gotrue.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** Laadt de app opnieuw in `b` op `adres`, zoals een klik op de link dat doet, en wacht tot auth-js klaar is. */
async function laad(b: Browser, adres: string) {
  vi.resetModules();
  b.zetAdres(adres);
  vi.stubGlobal('window', b.venster);
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => undefined });
  vi.stubGlobal('localStorage', b.opslag);
  const { supabase } = await import('../../lib/supabase');
  const provider = await import('./SessionProvider');
  const herstel = await import('./wachtwoordherstel');
  const link = await import('./linksignaal');
  const gebeurtenissen: AuthChangeEvent[] = [];
  // Zoals `SessionProvider`: eerst `getSession()` (dat maakt de client), meteen daarna het abonnement.
  const sessie = supabase().auth.getSession();
  supabase().auth.onAuthStateChange((g: AuthChangeEvent, s: Session | null) => {
    gebeurtenissen.push(g);
    provider.volgLinkOpGebeurtenis(g, s);
  });
  const { data } = await sessie;
  await new Promise((klaar) => setTimeout(klaar, 5));
  return { supabase, herstel, link, gebeurtenissen, sessie: data.session };
}

describe('PKCE: een link levert alleen in de browser die hem aanvroeg een sessie op (QS8-1099)', () => {
  it('herstel, zelfde browser: de code wordt ingewisseld en het formulier gaat open', async () => {
    const b = browser();
    const eerst = await laad(b, `${APP}/wachtwoord-vergeten`);
    expect((await eerst.herstel.vraagHerstelAan('iemand@example.com')).ok).toBe(true);
    expect(gotrue.laatsteTerugkeer).toBe(`${APP}/wachtwoord-nieuw`);

    const na = await laad(b, gotrue.terugkeer());
    expect(na.sessie).not.toBeNull();
    expect(na.gebeurtenissen).toContain('PASSWORD_RECOVERY');
    expect(b.locatie.search).toBe('');
    const stand = na.herstel.herstelstand({ laadt: false, heeftSessie: true, signaal: na.herstel.herstelsignaal() });
    expect(stand).toBe('formulier');

    // Uitloggen vergeet het herstel: wie daarna in hetzelfde tabblad inlogt, krijgt geen formulier (review L1).
    await na.supabase().auth.signOut();
    expect(na.herstel.herstelsignaal().herstel).toBe(false);
  });

  it('herstel, andere browser: geen sessie, en het scherm zegt waarom', async () => {
    await laad(browser(), `${APP}/wachtwoord-vergeten`).then((p) => p.herstel.vraagHerstelAan('iemand@example.com'));
    const telefoon = browser();
    const na = await laad(telefoon, gotrue.terugkeer());
    expect(na.sessie).toBeNull();
    expect(gotrue.verzoeken.some((v) => v.startsWith('/auth/v1/token'))).toBe(false);
    const stand = na.herstel.herstelstand({ laadt: false, heeftSessie: false, signaal: na.herstel.herstelsignaal() });
    expect(stand).toBe('elders');
  });

  it('login-CSRF: een herstellink met andermans code levert geen sessie op, ook niet met een eigen lopende flow', async () => {
    const slachtoffer = browser();
    await laad(slachtoffer, `${APP}/wachtwoord-vergeten`).then((p) => p.herstel.vraagHerstelAan('ik@example.com'));
    const aanvaller = browser();
    await laad(aanvaller, `${APP}/wachtwoord-vergeten`).then((p) => p.herstel.vraagHerstelAan('aanvaller@example.com'));
    const na = await laad(slachtoffer, gotrue.terugkeer());
    expect(na.sessie).toBeNull();
    const stand = na.herstel.herstelstand({ laadt: false, heeftSessie: false, signaal: na.herstel.herstelsignaal() });
    expect(stand).not.toBe('formulier');
  });

  it('een ingelogde gebruiker die /wachtwoord-nieuw?code=… met de hand opent, krijgt geen formulier', async () => {
    const b = browser();
    const p = await laad(b, `${APP}/aanmelden`);
    expect((await p.supabase().auth.setSession({ access_token: jwt(), refresh_token: 'r' })).error).toBeNull();
    const na = await laad(b, `${APP}/wachtwoord-nieuw?code=verzonnen`);
    expect(na.sessie).not.toBeNull();
    const stand = na.herstel.herstelstand({ laadt: false, heeftSessie: true, signaal: na.herstel.herstelsignaal() });
    expect(stand).toBe('geen_link');
  });

  it('aanmelden, zelfde browser: de bevestigingslink logt in en draagt het label', async () => {
    const b = browser();
    const eerst = await laad(b, `${APP}/aanmelden`);
    const { signUpWithEmail } = await import('./api');
    await signUpWithEmail({ email: 'iemand@example.com', wachtwoord: 'een lange zin als wachtwoord' });
    expect(new URL(gotrue.laatsteTerugkeer).searchParams.get('link')).toBe('aanmelding');
    void eerst;

    const terug = gotrue.terugkeer();
    const na = await laad(b, terug);
    expect(na.sessie).not.toBeNull();
    const u = new URL(terug);
    expect(na.link.linksignaalUit(u.hash, u.pathname, u.search).bevestigd).toBe(true);
  });

  it('aanmelden, andere browser: geen sessie; het signaal `elders` blijft staan', async () => {
    await laad(browser(), `${APP}/aanmelden`);
    const { signUpWithEmail } = await import('./api');
    await signUpWithEmail({ email: 'iemand@example.com', wachtwoord: 'een lange zin als wachtwoord' });
    const terug = gotrue.terugkeer();
    const na = await laad(browser(), terug);
    expect(na.sessie).toBeNull();
    const u = new URL(terug);
    expect(na.link.linksignaalUit(u.hash, u.pathname, u.search).elders).toBe(true);
    expect(na.link.leesLinksignaal('elders')).toBe(true);
  });

  it('Google: de terugkeer met ?code= in dezelfde browser logt in', async () => {
    const b = browser();
    const eerst = await laad(b, `${APP}/aanmelden`);
    const { signInWithOAuth } = await import('./api');
    expect((await signInWithOAuth('google')).ok).toBe(true);
    const adres = String(b.locatie.assign.mock.calls[0]?.[0] ?? '');
    expect(new URL(adres).searchParams.get('code_challenge_method')).toBe('s256');
    gotrue.startGoogle(adres);
    void eerst;
    const na = await laad(b, gotrue.terugkeer());
    expect(na.sessie).not.toBeNull();
    expect(na.gebeurtenissen).toContain('SIGNED_IN');
    // De code is ingewisseld: wie later in deze paginalading uitlogt, hoort op /aanmelden niets over een link.
    expect(na.link.leesLinksignaal('elders')).toBe(false);
  });

  it('een terugkeer met #access_token (de oude implicit flow, of een onderschepte) wordt niet overgenomen', async () => {
    const tokens = `access_token=${jwt()}&refresh_token=r&expires_in=3600&token_type=bearer&type=recovery`;
    const na = await laad(browser(), `${APP}/wachtwoord-nieuw#${tokens}`);
    expect(na.sessie).toBeNull();
    expect(gotrue.verzoeken.some((v) => v.startsWith('/auth/v1/user'))).toBe(false);
  });

  /**
   * 📏 Een grens die bij auth-js hoort en die we vastleggen in plaats van verbergen. Zonder `sb_flow_id` in het
   *    terugkeeradres (dat zet auth-js alleen met `experimental.appendPkceFlowIdToRedirects`) leest de inwisseling de
   *    vaste sleutel, en die spiegelt de láátst gestarte flow. Vraag je eerst een aanmeldmail en daarna een herstelmail
   *    aan, dan werkt alleen de laatste link. ⚠️ En een mislukte inwisseling wist de verifier
   *    (`removePKCEVerifier` in de `catch` van `_exchangeCodeForSession`): open je eerst de oude link, dan werkt
   *    daarna ook de nieuwe niet meer. Wordt deze toets rood, dan is die grens verschoven: lees dan de rij in
   *    ENGINEER-REVIEW opnieuw.
   */
  it('twee lopende flows in één browser: alleen de laatste link werkt, en alleen als je die eerst opent', async () => {
    const b = browser();
    await laad(b, `${APP}/aanmelden`);
    const { signUpWithEmail } = await import('./api');
    await signUpWithEmail({ email: 'iemand@example.com', wachtwoord: 'een lange zin als wachtwoord' });
    const aanmeldlink = gotrue.terugkeer();
    await laad(b, `${APP}/wachtwoord-vergeten`).then((p) => p.herstel.vraagHerstelAan('iemand@example.com'));
    const herstellink = gotrue.terugkeer();

    const tweede = browser();
    for (const [sleutel, waarde] of b.kast) tweede.kast.set(sleutel, waarde);

    expect((await laad(b, aanmeldlink)).sessie).toBeNull();
    expect((await laad(b, herstellink)).sessie).toBeNull();
    expect((await laad(tweede, herstellink)).sessie).not.toBeNull();
  });
});
