import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Een leesactie die blijft hangen geeft na één timeout een fout — QS8-950.
 *
 * ⚠️ De naad tussen onze `fetch` en postgrest-js, met de echte client en een echte
 *    server: beide onderdelen klopten, en samen duurde het 67 s in plaats van 15.
 */
vi.mock('react-native-url-polyfill/auto', () => ({}));
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));

const { fetchMetTimeout } = await import('@/lib/supabase');

let server: Server;
let verzoeken = 0;
let gedrag: 'hangt' | 'verbreekt';

beforeEach(async () => {
  verzoeken = 0;
  server = createServer((req) => {
    verzoeken += 1;
    if (gedrag === 'verbreekt') req.socket.destroy();
  }).listen(0, '127.0.0.1');
  await new Promise<void>((klaar) => server.once('listening', () => klaar()));
});
afterEach(() => {
  vi.restoreAllMocks();
  server.closeAllConnections();
  server.close();
});

const client = () =>
  createClient(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, 'nep', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchMetTimeout },
  });

describe('een leesactie zonder antwoord', () => {
  it('wordt na de timeout een fout, zonder herhaling', async () => {
    gedrag = 'hangt';
    const echt = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => echt(100));

    const { error } = await client().from('mijn_profiel').select('*');

    expect(error).not.toBeNull();
    expect(verzoeken).toBe(1);
  });

  it('maar een verbroken verbinding wordt nog wel opnieuw geprobeerd', { timeout: 15_000 }, async () => {
    gedrag = 'verbreekt';
    const { error } = await client().from('mijn_profiel').select('*');

    expect(error).not.toBeNull();
    expect(verzoeken).toBe(4);
  });
});
