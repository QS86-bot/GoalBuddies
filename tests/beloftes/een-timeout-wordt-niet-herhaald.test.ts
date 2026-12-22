import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Een leesactie die blijft hangen geeft na één timeout een fout — QS8-950.
 *
 * ⚠️ De naad tussen onze `fetch` en postgrest-js, met de echte `supabase()` en een echte
 *    server: beide onderdelen klopten, en samen duurde het 67 s in plaats van 15.
 */
const omgeving = vi.hoisted(() => ({ url: '' }));
vi.mock('react-native-url-polyfill/auto', () => ({}));
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));
vi.mock('@/lib/env', () => ({ clientEnv: () => ({ supabaseUrl: omgeving.url, supabaseAnonKey: 'nep' }) }));

let server: Server;
let verzoeken = 0;
let gedrag: 'hangt' | 'verbreekt';
let gevraagd: number[] = [];
let supabase: typeof import('@/lib/supabase').supabase;

beforeEach(async () => {
  verzoeken = 0;
  gevraagd = [];
  server = createServer((req) => {
    verzoeken += 1;
    if (gedrag === 'verbreekt') req.socket.destroy();
  }).listen(0, '127.0.0.1');
  await new Promise<void>((klaar) => server.once('listening', () => klaar()));
  omgeving.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  vi.resetModules();
  ({ supabase } = await import('@/lib/supabase'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  server.closeAllConnections();
  server.close();
});

/** De klok honderd keer sneller; wat er gevraagd werd blijft bewaard. */
function snelleKlok(): void {
  const echt = AbortSignal.timeout.bind(AbortSignal);
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    gevraagd.push(ms);
    return echt(ms / 100);
  });
}

/** Zoals `expo/fetch` op iOS en Android: na het signaal een gewone fout, zonder `TimeoutError` en zonder reden. */
function fetchAlsExpo(_invoer: unknown, opties?: RequestInit): Promise<Response> {
  verzoeken += 1;
  return new Promise((_klaar, wijsAf) => {
    opties?.signal?.addEventListener('abort', () => wijsAf(new Error('fetch failed: Fetch request has been canceled')));
  });
}

describe('een verzoek zonder antwoord', () => {
  it.each(['web', 'expo'])('wordt na vijftien seconden een fout, zonder herhaling (%s)', async (waar) => {
    gedrag = 'hangt';
    if (waar === 'expo') vi.stubGlobal('fetch', fetchAlsExpo);
    snelleKlok();

    const { error } = await supabase().from('mijn_profiel').select('*');

    expect(error?.message).toMatch(/^AbortError: /);
    expect(verzoeken).toBe(1);
    expect(gevraagd).toEqual([15_000]);
  });

  it('krijgt bij een Edge Function vijfendertig seconden', async () => {
    gedrag = 'hangt';
    snelleKlok();
    const { error } = await supabase().functions.invoke('doelcoach', { body: {} });

    expect(error).not.toBeNull();
    expect(verzoeken).toBe(1);
    expect(gevraagd).toEqual([35_000]);
  });

  it('en een schrijfactie gaat ook bij een verbroken verbinding maar één keer', async () => {
    gedrag = 'verbreekt';
    const { error } = await supabase().from('weekly_goals').insert({} as never);

    expect(error).not.toBeNull();
    expect(verzoeken).toBe(1);
  });

  it('maar een leesactie met een verbroken verbinding wordt nog wel opnieuw geprobeerd', { timeout: 15_000 }, async () => {
    gedrag = 'verbreekt';
    const { error } = await supabase().from('mijn_profiel').select('*');

    expect(error).not.toBeNull();
    expect(verzoeken).toBe(4);
  });
});
