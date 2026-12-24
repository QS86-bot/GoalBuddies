import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { kiesWebOpslag, vergeetbareOpslag, wisSessieLokaal, type VergeetbareOpslag } from '../../lib/sessieopslag';

/**
 * Na "Definitief verwijderen" gaat er geen auth-aanroep met een 4xx meer de deur uit — QS8-1076.
 *
 * ⚠️ **Een echte supabase-js-client en geen nagebootst object.** De belofte is een eigenschap van de naad tussen
 *    `verwijderMijnAccount()` en wat `auth.signOut()` in de bibliotheek doet: met de standaardscope stuurt die
 *    `POST /auth/v1/logout`. Een nagebootste `signOut` zou groen blijven op precies die fout (vraag 3 van regel 18).
 *    Alleen `fetch` is vervangen, door een server waarop de gebruiker al niet meer bestaat: elke `/auth/v1/`-aanroep
 *    met een token geeft daar 403 `user_not_found`, zoals Orchestrator U op productie mat.
 */
const URL_ = 'https://proef.supabase.co';
const mocks = vi.hoisted(() => ({ client: null as SupabaseClient | null, opslag: null as VergeetbareOpslag | null }));
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
// De client en de opslag zijn echt; alleen het singleton uit `lib/supabase` is vervangen, want dat leest de omgeving.
vi.mock('../../lib/supabase', () => ({
  supabase: () => mocks.client,
  wisSessieLokaalNaVerwijdering: () => wisSessieLokaal(mocks.client!, mocks.opslag!),
}));
vi.mock('../../lib/observability', () => ({ reportError: () => undefined }));

type Verzoek = { methode: string; pad: string; status: number };

function base64url(tekst: string): string {
  return Buffer.from(tekst).toString('base64url');
}

/** Een JWT die supabase-js kan lezen; de handtekening controleert de client niet. */
function token(): string {
  const nu = Math.floor(Date.now() / 1000);
  const kop = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const lading = base64url(JSON.stringify({ sub: 'u1', role: 'authenticated', exp: nu + 3600, iat: nu }));
  return `${kop}.${lading}.handtekening`;
}

function json(status: number, lichaam: unknown): Response {
  return new Response(JSON.stringify(lichaam), { status, headers: { 'content-type': 'application/json' } });
}

function server(verzoeken: Verzoek[], stand: { verwijderd: boolean }) {
  return async (invoer: RequestInfo | URL, opties?: RequestInit): Promise<Response> => {
    const url = new URL(typeof invoer === 'string' ? invoer : invoer instanceof URL ? invoer.href : invoer.url);
    const methode = (opties?.method ?? 'GET').toUpperCase();
    const antwoord = beantwoord(url.pathname, stand);
    verzoeken.push({ methode, pad: url.pathname, status: antwoord.status });
    return antwoord;
  };
}

function beantwoord(pad: string, stand: { verwijderd: boolean }): Response {
  if (pad === '/rest/v1/rpc/verwijder_mijn_account') {
    stand.verwijderd = true;
    return json(200, { ok: true });
  }
  if (pad.startsWith('/auth/v1/') && stand.verwijderd) {
    return json(403, { code: 403, error_code: 'user_not_found', msg: 'User from sub claim in JWT does not exist' });
  }
  if (pad === '/auth/v1/user') return json(200, { id: 'u1', aud: 'authenticated', role: 'authenticated' });
  return json(200, {});
}

let kast: Map<string, string>;

function geheugen() {
  kast = new Map<string, string>();
  return {
    getItem: (k: string) => kast.get(k) ?? null,
    setItem: (k: string, v: string) => void kast.set(k, v),
    removeItem: (k: string) => void kast.delete(k),
  };
}

describe('verwijderMijnAccount', () => {
  let verzoeken: Verzoek[];

  beforeEach(async () => {
    verzoeken = [];
    const stand = { verwijderd: false };
    mocks.opslag = vergeetbareOpslag(geheugen());
    mocks.client = createClient(URL_, 'anon', {
      auth: { storage: mocks.opslag, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: server(verzoeken, stand) },
    });
    const { error } = await mocks.client.auth.setSession({ access_token: token(), refresh_token: 'r1' });
    expect(error).toBeNull();
    verzoeken.length = 0;
  });

  it('doet na de verwijdering geen auth-aanroep die een 4xx geeft, en de sessie is weg', async () => {
    const { verwijderMijnAccount } = await import('./api');
    const { neemAfscheid } = await import('./afscheid');

    const gebeurtenissen: string[] = [];
    mocks.client!.auth.onAuthStateChange((g) => void gebeurtenissen.push(g));

    expect(await verwijderMijnAccount()).toEqual({ ok: true });
    // De routewacht hangt aan SIGNED_OUT; zonder die gebeurtenis blijft het scherm op de oude sessie staan.
    expect(gebeurtenissen).toContain('SIGNED_OUT');

    const authFouten = verzoeken.filter((v) => v.pad.startsWith('/auth/v1/') && v.status >= 400);
    expect(authFouten).toEqual([]);
    expect(verzoeken.map((v) => v.pad)).toEqual(['/rest/v1/rpc/verwijder_mijn_account']);

    const { data } = await mocks.client!.auth.getSession();
    expect(data.session).toBeNull();
    // Niets van de sessie blijft op het apparaat: geen token, geen `-user`, geen verifier.
    expect([...kast.keys()]).toEqual([]);
    expect(neemAfscheid()).toBe(true);
    expect(neemAfscheid()).toBe(false);
  });

  it('zet geen afscheid als de verwijdering geweigerd wordt', async () => {
    const { verwijderMijnAccount } = await import('./api');
    const { neemAfscheid } = await import('./afscheid');
    neemAfscheid();
    mocks.client = createClient(URL_, 'anon', {
      auth: { storage: geheugen(), persistSession: false, autoRefreshToken: false },
      global: { fetch: async () => json(200, { ok: false, reason: 'last_admin' }) },
    });

    const uitkomst = await verwijderMijnAccount();
    expect(uitkomst.ok).toBe(false);
    expect(neemAfscheid()).toBe(false);
  });

  it('faalt het wissen, dan geen afscheid en wel een uitkomst', async () => {
    const { verwijderMijnAccount } = await import('./api');
    const { neemAfscheid } = await import('./afscheid');
    const stand = { kapot: false };
    const kapot = vergeetbareOpslag({
      getItem: (k) => kast.get(k) ?? null,
      setItem: (k, v) => void kast.set(k, v),
      removeItem: (k) => {
        if (stand.kapot) throw new Error('opslag weigert');
        kast.delete(k);
      },
    });
    const oud = { client: mocks.client, opslag: mocks.opslag };
    mocks.opslag = kapot;
    mocks.client = createClient(URL_, 'anon', {
      auth: { storage: kapot, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: server([], { verwijderd: false }) },
    });
    await mocks.client.auth.setSession({ access_token: token(), refresh_token: 'r1' });
    stand.kapot = true;
    try {
      expect(await verwijderMijnAccount()).toEqual({ ok: true });
      expect(neemAfscheid()).toBe(false);
    } finally {
      mocks.client = oud.client;
      mocks.opslag = oud.opslag;
    }
  });
});

describe('kiesWebOpslag', () => {
  it('neemt localStorage als er in geschreven kan worden', () => {
    const ls = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    expect(kiesWebOpslag({ window: {}, document: {}, localStorage: ls })).toBe(ls);
  });

  it('valt terug op het geheugen als schrijven gooit, zoals auth-js', () => {
    const ls = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    const gekozen = kiesWebOpslag({ window: {}, document: {}, localStorage: ls });
    expect(gekozen).not.toBe(ls);
    gekozen.setItem('a', 'b');
    expect(gekozen.getItem('a')).toBe('b');
  });

  it('valt terug op het geheugen buiten een browser, ook als er een globale localStorage is', () => {
    const ls = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    expect(kiesWebOpslag({ localStorage: ls })).not.toBe(ls);
  });
});
