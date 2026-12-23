/**
 * De belofte van de app-schil — QS8-916: **de schil wel, de gegevens nooit.**
 *
 * ⚠️ **Getoetst op het echte `public/sw.js`, in een eigen VM-context**, met een
 *    nagebootste Cache Storage en een nagebootst netwerk. Geen kopie van de
 *    regels in de test: wat hier draait is wat naar de server gaat, op het
 *    bouw-id na (`swMetBouw()`).
 *
 * ⚠️ **De belofte is een eigenschap van het geheel en niet van één functie**
 *    (regel 18, vraag 2). "Een Supabase-antwoord komt nooit in de cache" is
 *    niet hetzelfde als "`soortVerzoek()` zegt netwerk": de worker kan ook bij
 *    het beantwoorden schrijven. Daarom kijkt de kerntest naar de héle Cache
 *    Storage, vóór en na een reeks verzoeken, en naar of de worker zich met het
 *    verzoek bemoeit (`respondWith`). Bemoeit hij zich niet, dan doet de
 *    browser het verzoek zoals zonder worker.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

import { describe, expect, it, vi } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als `pwa-controle.test.ts`.
import { BEELD_GRENS, beeldKlopt, isBeeld, schilBestand, swMetBouw } from '../../scripts/sw-lijst.mjs';
import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

const BRON = readFileSync(join(import.meta.dirname, '..', '..', 'public', 'sw.js'), 'utf8');
const ORIGIN = 'https://goalbuddies.test';
const SUPABASE = 'https://wehgocadxehottiiyvsc.supabase.co';

type Bestand = {
  readonly inhoud: string;
  readonly type: string;
  /** Een andere status dan 200 (een 5xx bij een navigatie). */
  readonly status?: number;
  /** De server stuurt door (302); met `redirect: 'error'` mislukt het verzoek dan, zoals in een browser. */
  readonly omleiding?: boolean;
  /** Het soort antwoord dat de browser zou geven (`opaque` bij `no-cors`, `cors` van een andere host). */
  readonly soort?: 'basic' | 'cors' | 'opaque';
  /** Het verzoek blijft hangen. */
  readonly hangt?: boolean;
};
type Bestanden = Record<string, Bestand>;

const SCHIL: Bestanden = {
  '/index.html': { inhoud: '<!doctype html><title>GB</title>', type: 'text/html; charset=utf-8' },
  '/doelen.html': { inhoud: '<!doctype html><title>Doelen</title>', type: 'text/html; charset=utf-8' },
  '/proefplan.html': { inhoud: '<!doctype html><title>Proefplan</title>', type: 'text/html; charset=utf-8' },
  '/_expo/static/js/web/entry-abc.js': { inhoud: 'console.log("app")', type: 'text/javascript' },
  '/assets/node_modules/x/Font.123.ttf': { inhoud: 'FONT', type: 'font/ttf' },
  '/icon-192.png': { inhoud: 'PNG', type: 'image/png' },
  '/manifest.json': { inhoud: '{"name":"GoalBuddies"}', type: 'application/manifest+json' },
};

function sha(tekst: string): string {
  return createHash('sha256').update(tekst).digest('hex');
}

function lijstVoor(bouw: string, bestanden: Bestanden) {
  const paden = Object.keys(bestanden).sort();
  return {
    versie: 1,
    bouw,
    bestanden: paden,
    sommen: Object.fromEntries(paden.map((p) => [p, sha(bestanden[p]!.inhoud)])),
  };
}

/**
 * Een Cache Storage in het geheugen, met de volgorde van aanmaken zoals de echte.
 *
 * ⚠️ De sleutel is het volledige adres mét querystring, zoals in de echte Cache API
 *    (security-review QS8-916, M2). Met alleen het pad viel `/index.html?code=…`
 *    samen met `/index.html`, en dan zag de kerntest een bewaarde navigatie niet.
 */
function maakCaches() {
  const opslag = new Map<string, Map<string, Response>>();
  const sleutel = (r: string | { url: string }) => {
    const u = new URL(typeof r === 'string' ? r : r.url, ORIGIN);
    return u.origin === ORIGIN ? u.pathname + u.search : u.href.replace(/#.*$/, '');
  };
  const cache = (naam: string) => {
    const m = opslag.get(naam)!;
    return {
      put: async (r: string | { url: string }, antwoord: Response) => {
        m.set(sleutel(r), antwoord.clone());
      },
      match: async (r: string | { url: string }) => m.get(sleutel(r))?.clone(),
    };
  };
  const api = {
    keys: async () => [...opslag.keys()],
    has: async (naam: string) => opslag.has(naam),
    delete: async (naam: string) => opslag.delete(naam),
    open: async (naam: string) => {
      if (!opslag.has(naam)) opslag.set(naam, new Map());
      return cache(naam);
    },
    match: async (r: string | { url: string }, o?: { cacheName?: string }) => {
      const namen = o?.cacheName ? [o.cacheName] : [...opslag.keys()];
      for (const n of namen) {
        const gevonden = opslag.get(n)?.get(sleutel(r));
        if (gevonden) return gevonden.clone();
      }
      return undefined;
    },
  };
  /** Welke sleutels er staan: naam → paden. */
  const paden = () => Object.fromEntries([...opslag].map(([n, m]) => [n, [...m.keys()].sort()]));
  /**
   * Alles wat er staat, mét een som van de inhoud per sleutel. Een overschreven
   * `/index.html` heeft dezelfde sleutel en een andere som (M2).
   */
  const foto = async () => {
    const uit: Record<string, string> = {};
    for (const [n, m] of opslag) {
      for (const [k, r] of m) uit[`${n} ${k}`] = sha(await r.clone().text());
    }
    return uit;
  };
  return { api, opslag, paden, foto };
}

/** Een `Request` die zijn opties bewaart, zodat de test `redirect: 'error'` kan zien (M4). */
class NepRequest {
  readonly url: string;
  readonly redirect: string | undefined;
  readonly cache: string | undefined;
  constructor(url: string, o: { redirect?: string; cache?: string } = {}) {
    this.url = new URL(url, ORIGIN).href;
    this.redirect = o.redirect;
    this.cache = o.cache;
  }
}

interface Verzoek {
  readonly url: string;
  readonly method: string;
  readonly mode: string;
  readonly headers: Headers;
}

function verzoek(url: string, o: { method?: string; mode?: string; headers?: Record<string, string> } = {}): Verzoek {
  return {
    url: new URL(url, ORIGIN).href,
    method: o.method ?? 'GET',
    mode: o.mode ?? 'cors',
    headers: new Headers(o.headers ?? {}),
  };
}

/**
 * Laadt de worker. `server` is wat het netwerk teruggeeft; `offline` laat elk
 * verzoek mislukken. Geeft de handlers, de caches en de netwerkaanroepen terug.
 */
function laadWorker(o: { bouw: string; server: Bestanden; caches?: ReturnType<typeof maakCaches>; bron?: string }) {
  const caches = o.caches ?? maakCaches();
  const handlers = new Map<string, (e: unknown) => void>();
  const netwerk: string[] = [];
  const staat = { offline: false };
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => undefined);

  const fetchNep = async (r: string | Verzoek | NepRequest) => {
    const url = new URL(typeof r === 'string' ? r : r.url, ORIGIN);
    netwerk.push(url.href);
    if (staat.offline) throw new TypeError('Failed to fetch');
    const pad = url.pathname;
    const b = url.origin === ORIGIN ? o.server[pad] : undefined;
    if (b?.hangt) return new Promise<Response>(() => undefined);
    if (b?.omleiding && r instanceof NepRequest && r.redirect === 'error') throw new TypeError('redirect');
    const antwoord = b
      ? new Response(b.inhoud, { status: b.status ?? 200, headers: { 'content-type': b.type } })
      : new Response(`<!doctype html><!-- netwerk ${pad} -->`, { status: 200, headers: { 'content-type': 'text/html' } });
    Object.defineProperty(antwoord, 'type', { value: b?.soort ?? (url.origin === ORIGIN ? 'basic' : 'cors') });
    return antwoord;
  };

  const self = {
    location: new URL(ORIGIN + '/sw.js'),
    addEventListener: (soort: string, f: (e: unknown) => void) => handlers.set(soort, f),
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined) },
    registration: { showNotification, unregister: vi.fn(async () => true) },
  };
  const context = createContext({
    self,
    caches: caches.api,
    fetch: fetchNep,
    clients: { matchAll: async () => [], openWindow },
    Request: NepRequest,
    URL,
    Headers,
    Response,
    Promise,
    Uint8Array,
    crypto: globalThis.crypto,
    setTimeout,
    clearTimeout,
    console,
  });
  runInContext(swMetBouw(o.bron ?? BRON, o.bouw), context);
  return { handlers, caches, netwerk, staat, showNotification, openWindow, context };
}

/** Stuurt een event met `waitUntil` en wacht op wat de worker belooft. */
async function levenscyclus(w: ReturnType<typeof laadWorker>, soort: 'install' | 'activate') {
  let belofte: Promise<unknown> = Promise.resolve();
  w.handlers.get(soort)!({ waitUntil: (p: Promise<unknown>) => (belofte = p) });
  await belofte;
}

/** Een fetch-event. `antwoord` is `undefined` als de worker zich er niet mee bemoeit. */
async function haal(w: ReturnType<typeof laadWorker>, r: Verzoek): Promise<Response | undefined> {
  let antwoord: Promise<Response> | undefined;
  w.handlers.get('fetch')?.({ request: r, respondWith: (p: Promise<Response>) => (antwoord = p) });
  return antwoord === undefined ? undefined : await antwoord;
}

async function geinstalleerd(bouw = 'aaaa000000000001', server: Bestanden = SCHIL, caches?: ReturnType<typeof maakCaches>) {
  const volledig = { ...server, '/sw-lijst.json': { inhoud: JSON.stringify(lijstVoor(bouw, server)), type: 'application/json' } };
  const w = laadWorker({ bouw, server: volledig, ...(caches ? { caches } : {}) });
  await levenscyclus(w, 'install');
  await levenscyclus(w, 'activate');
  return w;
}

describe('de schil wel: wat er bij de installatie in de cache komt', () => {
  it('precies de bestanden uit de lijst, plus de lijst als laatste', async () => {
    const w = await geinstalleerd();
    expect(w.caches.paden()).toEqual({
      'gb-schil-aaaa000000000001': [...Object.keys(SCHIL), '/sw-lijst.json'].sort(),
    });
  });

  it('een navigatie zonder netwerk krijgt de bewaarde pagina, en anders index.html', async () => {
    const w = await geinstalleerd();
    w.staat.offline = true;
    const doelen = await haal(w, verzoek('/doelen', { mode: 'navigate' }));
    expect(await doelen!.text()).toContain('<title>Doelen</title>');
    const groep = await haal(w, verzoek('/groep/9f1c', { mode: 'navigate' }));
    expect(await groep!.text()).toContain('<title>GB</title>');
  });

  it('een bestand uit de schil komt zonder netwerk uit de cache', async () => {
    const w = await geinstalleerd();
    w.staat.offline = true;
    const js = await haal(w, verzoek('/_expo/static/js/web/entry-abc.js'));
    expect(await js!.text()).toBe('console.log("app")');
  });
});

describe('de gegevens nooit: wat er nooit in de cache komt', () => {
  const NOOIT_ONDERSCHEPT: readonly [string, Verzoek][] = [
    ['Supabase REST', verzoek(`${SUPABASE}/rest/v1/goals?select=*`, { headers: { apikey: 'x' } })],
    ['Supabase auth', verzoek(`${SUPABASE}/auth/v1/token?grant_type=refresh_token`, { method: 'POST' })],
    ['Supabase storage', verzoek(`${SUPABASE}/storage/v1/object/sign/avatars/a.png`)],
    ['Supabase functions', verzoek(`${SUPABASE}/functions/v1/coach`, { method: 'POST' })],
    ['een schilpad op een andere host', verzoek('https://cdn.example/_expo/static/js/web/entry-abc.js')],
    ['een navigatie naar een andere host', verzoek(`${SUPABASE}/auth/v1/verify?token=x`, { mode: 'navigate' })],
    ['een Supabase-pad op deze host', verzoek('/rest/v1/goals')],
    ['een navigatie naar auth op deze host', verzoek('/auth/v1/callback?code=x', { mode: 'navigate' })],
    ['auth op deze host', verzoek('/auth/v1/user')],
    ['storage op deze host', verzoek('/storage/v1/object/a.png')],
    ['functions op deze host', verzoek('/functions/v1/coach')],
    ['een schilbestand met Authorization', verzoek('/_expo/static/js/web/entry-abc.js', { headers: { Authorization: 'Bearer ey.J.wt' } })],
    ['een navigatie met Authorization', verzoek('/doelen', { mode: 'navigate', headers: { authorization: 'Bearer ey.J.wt' } })],
    ['een POST naar een schilbestand', verzoek('/index.html', { method: 'POST' })],
    ['een POST naar een JS-bestand uit de schil', verzoek('/_expo/static/js/web/entry-abc.js', { method: 'POST' })],
    ['een POST-navigatie', verzoek('/doelen', { method: 'POST', mode: 'navigate' })],
    ['een schilbestand met een querystring', verzoek('/_expo/static/js/web/entry-abc.js?v=2')],
    ['iets wat geen schil is', verzoek('/api/stand.json')],
    ['de lijst zelf', verzoek('/sw-lijst.json')],
    ['een source map', verzoek('/_expo/static/js/web/entry-abc.js.map')],
  ];

  it.each(NOOIT_ONDERSCHEPT)('%s: de worker bemoeit zich er niet mee', async (_naam, r) => {
    const w = await geinstalleerd();
    expect(await haal(w, r)).toBeUndefined();
  });

  it('na elk soort verzoek, online en offline, staat er niets anders in de cache dan na de installatie', async () => {
    const w = await geinstalleerd();
    const voor = await w.caches.foto();
    const ook: Verzoek[] = [
      // Navigaties en schilbestanden die de worker wél beantwoordt: ook dan schrijft hij niets.
      verzoek('/doelen?code=geheime-oauth-code', { mode: 'navigate' }),
      verzoek('/?code=geheime-oauth-code', { mode: 'navigate' }),
      verzoek('/index.html?code=geheime-oauth-code', { mode: 'navigate' }),
      verzoek('/groep/9f1c#access_token=ey.J.wt', { mode: 'navigate' }),
      verzoek('/_expo/static/js/web/entry-nieuw.js'),
      verzoek('/assets/node_modules/x/Nieuw.999.ttf'),
    ];
    for (const offline of [false, true]) {
      w.staat.offline = offline;
      for (const [, r] of NOOIT_ONDERSCHEPT) await haal(w, r);
      for (const r of ook) await haal(w, r).catch(() => undefined);
    }
    expect(await w.caches.foto()).toEqual(voor);
    expect(JSON.stringify([...w.caches.opslag.keys()])).not.toContain('supabase');
  });
});

describe('de proeftool op /proefplan (QS8-937): niets van de invoer komt in een cache', () => {
  // De invoer staat in React-state en nergens in een verzoek. Dit is de tweede grendel: ook als iemand haar ooit in een
  // adres zet (querystring of hash), schrijft de worker er niets van weg, online of offline.
  const INVOER = [
    '/proefplan?doel=GEHEIM-CANARY',
    '/proefplan?doel=GEHEIM-CANARY&dagen=3',
    '/proefplan#doel=GEHEIM-CANARY',
    '/proefplan/?doel=GEHEIM-CANARY',
    '/aanmelden?nieuw=1&plan=GEHEIM-CANARY',
  ];

  it('geen cachenaam, sleutel of inhoud draagt de invoer, ook niet na een offline bezoek', async () => {
    const w = await geinstalleerd();
    const voor = await w.caches.foto();
    for (const offline of [false, true]) {
      w.staat.offline = offline;
      for (const pad of INVOER) await haal(w, verzoek(pad, { mode: 'navigate' })).catch(() => undefined);
      await haal(w, verzoek('/proefplan', { mode: 'navigate' })).catch(() => undefined);
      await haal(w, verzoek('/proefplan', { method: 'POST', mode: 'navigate' })).catch(() => undefined);
    }
    const na = await w.caches.foto();
    expect(na).toEqual(voor);
    expect(JSON.stringify(na)).not.toContain('CANARY');
    expect(JSON.stringify([...w.caches.opslag.keys()])).not.toContain('CANARY');
  });

  it('de statische pagina zelf is een schilbestand zonder invoer: zonder netwerk komt hij uit de cache', async () => {
    const w = await geinstalleerd();
    w.staat.offline = true;
    const r = await haal(w, verzoek('/proefplan', { mode: 'navigate' }));
    expect(await r?.text()).toContain('Proefplan');
  });
});

describe('versies: een nieuwe bouw vervangt de oude', () => {
  it('na twee nieuwe bouwen staan alleen de nieuwste en de vorige er nog', async () => {
    const caches = maakCaches();
    await geinstalleerd('aaaa000000000001', SCHIL, caches);
    const tweede = { ...SCHIL, '/_expo/static/js/web/entry-def.js': { inhoud: 'nieuw', type: 'text/javascript' } };
    await geinstalleerd('bbbb000000000002', tweede, caches);
    expect(Object.keys(caches.paden())).toEqual(['gb-schil-aaaa000000000001', 'gb-schil-bbbb000000000002']);
    await geinstalleerd('cccc000000000003', tweede, caches);
    expect(Object.keys(caches.paden())).toEqual(['gb-schil-bbbb000000000002', 'gb-schil-cccc000000000003']);
  });

  it('de nieuwe worker neemt na zijn installatie meteen over', async () => {
    const w = await geinstalleerd();
    expect((w.context.self as { skipWaiting: () => void }).skipWaiting).toHaveBeenCalled();
    expect((w.context.self as { clients: { claim: () => void } }).clients.claim).toHaveBeenCalled();
  });

  it('een lijst van een andere bouw (halve upload) installeert niet en laat niets achter', async () => {
    const server = { ...SCHIL, '/sw-lijst.json': { inhoud: JSON.stringify(lijstVoor('ander', SCHIL)), type: 'application/json' } };
    const w = laadWorker({ bouw: 'aaaa000000000001', server });
    await expect(levenscyclus(w, 'install')).rejects.toThrow(/does not belong to this worker/);
    expect(w.caches.paden()).toEqual({});
  });

  it('een bestand met een andere inhoud dan de lijst noemt: geen installatie, de halve cache weg', async () => {
    const lijst = lijstVoor('aaaa000000000001', SCHIL);
    const server = {
      ...SCHIL,
      '/_expo/static/js/web/entry-abc.js': { inhoud: 'een andere bouw', type: 'text/javascript' },
      '/sw-lijst.json': { inhoud: JSON.stringify(lijst), type: 'application/json' },
    };
    const w = laadWorker({ bouw: 'aaaa000000000001', server });
    await expect(levenscyclus(w, 'install')).rejects.toThrow(/does not match this build/);
    expect(w.caches.paden()).toEqual({});
  });

  it('een bestand dat als HTML terugkomt (de SPA-terugval) installeert niet', async () => {
    const lijst = lijstVoor('aaaa000000000001', SCHIL);
    const server = { ...SCHIL, '/sw-lijst.json': { inhoud: JSON.stringify(lijst), type: 'application/json' } };
    delete (server as Record<string, Bestand>)['/icon-192.png'];
    const w = laadWorker({ bouw: 'aaaa000000000001', server });
    await expect(levenscyclus(w, 'install')).rejects.toThrow(/wrong file type/);
  });

  it('een lijst die een Supabase-adres of een pad buiten de schil noemt, installeert niet', async () => {
    for (const vreemd of [
      `${SUPABASE}/rest/v1/goals`,
      '/rest/v1/goals',
      '/api/stand.json',
      // L2: een HTML-naam alleen is niet genoeg.
      `${SUPABASE}/rest/v1/a.html`,
      '/rest/v1/a.html',
      '//evil.example/a.html',
      '/\\evil.example/a.html',
      // QS8-1003: lijkt een afbeelding (geen somtoets), maar is een pagina, de bundel of een Supabase-pad.
      '/assets/../index.html#.png',
      '/assets/%2e%2e/index.html#.png',
      '/assets/../_expo/static/js/web/e.js#.png',
      '/assets/../rest/v1/x?a=.png',
    ]) {
      const lijst = lijstVoor('aaaa000000000001', SCHIL);
      lijst.bestanden.push(vreemd);
      (lijst.sommen as Record<string, string>)[vreemd] = sha('x');
      const server = { ...SCHIL, '/sw-lijst.json': { inhoud: JSON.stringify(lijst), type: 'application/json' } };
      const w = laadWorker({ bouw: 'aaaa000000000001', server });
      await expect(levenscyclus(w, 'install')).rejects.toThrow(/does not belong to this worker/);
    }
  });
});

describe('de grendels bij het ophalen (M4: elk ervan is met de hand rood gemaakt)', () => {
  function server(wijziging: Bestanden): Bestanden {
    const s = { ...SCHIL, ...wijziging };
    return { ...s, '/sw-lijst.json': { inhoud: JSON.stringify(lijstVoor('aaaa000000000001', SCHIL)), type: 'application/json' } };
  }

  it('een omleiding bij de installatie laat hem mislukken (`redirect: error`)', async () => {
    const w = laadWorker({ bouw: 'aaaa000000000001', server: server({ '/icon-192.png': { ...SCHIL['/icon-192.png']!, omleiding: true } }) });
    await expect(levenscyclus(w, 'install')).rejects.toThrow(/redirect/);
    expect(w.caches.paden()).toEqual({});
  });

  it('een opaque of cors-antwoord bij de installatie laat hem mislukken', async () => {
    for (const soort of ['opaque', 'cors'] as const) {
      const w = laadWorker({ bouw: 'aaaa000000000001', server: server({ '/icon-192.png': { ...SCHIL['/icon-192.png']!, soort } }) });
      await expect(levenscyclus(w, 'install')).rejects.toThrow(/HTTP/);
    }
  });

  it('een navigatie met een 503 krijgt de bewaarde pagina', async () => {
    const w = await geinstalleerd();
    (w.context as unknown as { fetch: unknown }).fetch = async () => new Response('storing', { status: 503 });
    const r = await haal(w, verzoek('/doelen', { mode: 'navigate' }));
    expect(await r!.text()).toContain('<title>Doelen</title>');
  });

  it('een navigatie met een 4xx gaat ongewijzigd door', async () => {
    const w = await geinstalleerd();
    (w.context as unknown as { fetch: unknown }).fetch = async () => new Response('weg', { status: 404 });
    const r = await haal(w, verzoek('/doelen', { mode: 'navigate' }));
    expect(r!.status).toBe(404);
  });

  // QS8-945: de server geeft voor een weggehaalde bundel een 404 en geen HTML meer.
  it('een 404 op een weggehaalde bundel gaat ongewijzigd door en komt niet in de cache', async () => {
    const w = await geinstalleerd();
    const voor = w.caches.paden();
    (w.context as unknown as { fetch: unknown }).fetch = async () => new Response('weg', { status: 404 });
    const r = await haal(w, verzoek('/_expo/static/js/web/entry-weggehaald.js'));
    expect(r!.status).toBe(404);
    expect(w.caches.paden()).toEqual(voor);
  });

  it('een navigatie die blijft hangen krijgt na de grens de bewaarde pagina', async () => {
    const snel = BRON.replace('const NAVIGATIE_GRENS_MS = 5000;', 'const NAVIGATIE_GRENS_MS = 20;');
    expect(snel).not.toBe(BRON);
    const bouw = 'aaaa000000000001';
    const volledig = { ...SCHIL, '/sw-lijst.json': { inhoud: JSON.stringify(lijstVoor(bouw, SCHIL)), type: 'application/json' } };
    const w = laadWorker({ bouw, server: volledig, bron: snel });
    await levenscyclus(w, 'install');
    await levenscyclus(w, 'activate');
    (w.context as unknown as { fetch: unknown }).fetch = () => new Promise(() => undefined);
    const r = await haal(w, verzoek('/doelen', { mode: 'navigate' }));
    expect(await r!.text()).toContain('<title>Doelen</title>');
  });

  /**
   * ⚠️ Laag 1 van het beslisdocument: er wordt alleen bij de installatie in de
   *    cache geschreven. Deze toets maakt van die zin een grendel (M2): een
   *    `.put(` buiten `bewaar()` en `installeer()` is rood, ook als geen enkel
   *    verzoek in de tests hem raakt.
   */
  it('`.put(` staat alleen in `bewaar()` en `installeer()`', () => {
    const blokken = zonderCommentaar(BRON).split(/^(?=function |if \(|self\.addEventListener)/m);
    const metPut = blokken.filter((b) => b.includes('.put(')).map((b) => /^function (\w+)/.exec(b)?.[1] ?? b.slice(0, 30));
    expect(metPut.sort()).toEqual(['bewaar', 'installeer']);
  });
});

/** QS8-1003: de CDN van Hostinger codeert elke PNG opnieuw, en met de somtoets installeerde de schil bij niemand. */
describe('een afbeelding wordt op type en grootte getoetst, al het andere op zijn som', () => {
  const BOUW = 'aaaa000000000001';
  /** De lijst hoort bij SCHIL; de server geeft op de gewijzigde paden iets anders. */
  function hostinger(wijziging: Bestanden, caches?: ReturnType<typeof maakCaches>) {
    const lijst = { inhoud: JSON.stringify(lijstVoor(BOUW, SCHIL)), type: 'application/json' };
    return laadWorker({ bouw: BOUW, server: { ...SCHIL, ...wijziging, '/sw-lijst.json': lijst }, ...(caches ? { caches } : {}) });
  }

  it.each(['image/png', 'image/webp'])('een hercodeerde PNG (%s) installeert, en komt offline uit de cache', async (type) => {
    const w = hostinger({ '/icon-192.png': { inhoud: 'PNG met eXIf', type } });
    await levenscyclus(w, 'install');
    w.staat.offline = true;
    const r = await haal(w, verzoek('/icon-192.png'));
    expect(await r!.text()).toBe('PNG met eXIf');
  });

  it.each(['/index.html', '/_expo/static/js/web/entry-abc.js', '/assets/node_modules/x/Font.123.ttf', '/manifest.json'])(
    'een gewijzigd %s installeert niet, ook niet met een beeldtype',
    async (pad) => {
      const w = hostinger({ [pad]: { inhoud: 'anders', type: SCHIL[pad]!.type } });
      await expect(levenscyclus(w, 'install')).rejects.toThrow(/does not match this build/);
      expect(w.caches.paden()).toEqual({});
      const beeld = hostinger({ [pad]: { inhoud: 'anders', type: 'image/png' } });
      await expect(levenscyclus(beeld, 'install')).rejects.toThrow();
    },
  );

  it.each([
    ['een ander type', { inhoud: 'PNG', type: 'application/octet-stream' }],
    ['niets', { inhoud: '', type: 'image/png' }],
    ['te veel', { inhoud: 'x'.repeat(BEELD_GRENS + 1), type: 'image/png' }],
  ])('een afbeelding met %s installeert niet', async (_naam, bestand) => {
    const w = hostinger({ '/icon-192.png': bestand });
    await expect(levenscyclus(w, 'install')).rejects.toThrow(/does not match this build/);
    expect(w.caches.paden()).toEqual({});
  });

  // Een SVG als document kan script uitvoeren, en haar som is niet getoetst.
  it.each(['/icon-192.png', '/assets/a.svg'])('een navigatie naar %s krijgt het netwerk, en offline de startpagina', async (pad) => {
    const w = await geinstalleerd(BOUW, { ...SCHIL, '/assets/a.svg': { inhoud: '<svg/>', type: 'image/svg+xml' } });
    const voor = w.netwerk.length;
    await haal(w, verzoek(pad, { mode: 'navigate' }));
    expect(w.netwerk.slice(voor)).toEqual([`${ORIGIN}${pad}`]);
    w.staat.offline = true;
    const r = await haal(w, verzoek(pad, { mode: 'navigate' }));
    expect(await r!.text()).toContain('<title>GB</title>');
  });

  it('een afwijkende afbeelding komt nooit uit een oudere cache, een ongewijzigd JS-bestand wel', async () => {
    const caches = maakCaches();
    await geinstalleerd('0000000000000000', { ...SCHIL, '/icon-192.png': { inhoud: 'OUD', type: 'image/png' } }, caches);
    const w = hostinger({}, caches);
    await levenscyclus(w, 'install');
    expect(w.netwerk).toContain(`${ORIGIN}/icon-192.png`);
    expect(w.netwerk).not.toContain(`${ORIGIN}/_expo/static/js/web/entry-abc.js`);
    w.staat.offline = true;
    expect(await (await haal(w, verzoek('/icon-192.png')))!.text()).toBe('PNG');
  });
});

describe('push blijft werken', () => {
  it('een push toont de melding uit de payload', async () => {
    const w = await geinstalleerd();
    let belofte: Promise<unknown> = Promise.resolve();
    w.handlers.get('push')!({
      data: { json: () => ({ titel: 'Week goedgekeurd', body: 'Sam bevestigde je week.', pad: '/doelen', soort: 'goedkeuring' }) },
      waitUntil: (p: Promise<unknown>) => (belofte = p),
    });
    await belofte;
    expect(w.showNotification).toHaveBeenCalledWith(
      'Week goedgekeurd',
      expect.objectContaining({ body: 'Sam bevestigde je week.', tag: 'goedkeuring', data: { pad: '/doelen' } }),
    );
  });

  it('notificationclick opent nooit een vreemde site', async () => {
    const w = await geinstalleerd();
    let belofte: Promise<unknown> = Promise.resolve();
    w.handlers.get('notificationclick')!({
      notification: { close: () => undefined, data: { pad: '//evil.example' } },
      waitUntil: (p: Promise<unknown>) => (belofte = p),
    });
    await belofte;
    expect(w.openWindow).toHaveBeenCalledWith('/');
  });

  it.each(['/\\evil.example', '/\t/evil.example', '//evil.example/doelen', 'https://evil.example'])(
    'notificationclick met %j opent de app en geen andere site (L1)',
    async (pad) => {
      const w = await geinstalleerd();
      let belofte: Promise<unknown> = Promise.resolve();
      w.handlers.get('notificationclick')!({
        notification: { close: () => undefined, data: { pad } },
        waitUntil: (p: Promise<unknown>) => (belofte = p),
      });
      await belofte;
      expect(w.openWindow).toHaveBeenCalledWith('/');
    },
  );

  it('een gewoon pad blijft het pad', async () => {
    const w = await geinstalleerd();
    let belofte: Promise<unknown> = Promise.resolve();
    w.handlers.get('notificationclick')!({
      notification: { close: () => undefined, data: { pad: '/groep/9f1c?tab=chat' } },
      waitUntil: (p: Promise<unknown>) => (belofte = p),
    });
    await belofte;
    expect(w.openWindow).toHaveBeenCalledWith('/groep/9f1c?tab=chat');
  });
});

describe('de noodschakelaar', () => {
  const NOOD = BRON.replace('const NOODSCHAKELAAR = false;', 'const NOODSCHAKELAAR = true;');

  it('staat in de bron op uit, op precies één plek', () => {
    expect(BRON.match(/^const NOODSCHAKELAAR = (true|false);$/gm)).toEqual(['const NOODSCHAKELAAR = false;']);
  });

  it('wist de caches, onderschept niets meer, en laat push staan', async () => {
    const caches = maakCaches();
    await geinstalleerd('aaaa000000000001', SCHIL, caches);
    const w = laadWorker({ bouw: 'nood', server: {}, caches, bron: NOOD });
    w.handlers.get('install')!({ waitUntil: () => undefined });
    await levenscyclus(w, 'activate');
    expect(caches.paden()).toEqual({});
    expect(w.handlers.has('fetch')).toBe(false);
    expect(w.handlers.has('push')).toBe(true);
    expect(w.handlers.has('notificationclick')).toBe(true);
    // ⚠️ Niet uitschrijven: deze registratie draagt het pushabonnement.
    expect((w.context.self as { registration: { unregister: () => void } }).registration.unregister).not.toHaveBeenCalled();
  });
});

describe('de regel staat twee keer, en ze zeggen hetzelfde', () => {
  const PADEN = [
    '/index.html',
    '/groep/[id].html',
    '/_expo/static/js/web/entry-abc.js',
    '/_expo/static/css/a.css',
    '/_expo/static/js/web/entry-abc.js.map',
    '/_expo/.routes.json',
    '/assets/node_modules/x/Font.123.ttf',
    '/assets/a.png',
    '/assets/a.json',
    '/icon-192.png',
    '/badge-72.png',
    '/assets/a.svg',
    '/assets/a.JPEG',
    '/assets/a.ico',
    '/assets/a.webp',
    '/elders/a.png',
    '/a.png.html',
    '/manifest.json',
    '/sw.js',
    '/sw-lijst.json',
    '/.htaccess',
    '/rest/v1/goals',
  ];

  it.each(PADEN)('%s', (pad) => {
    const w = laadWorker({ bouw: 'x', server: {} });
    const sw = w.context as unknown as Record<'magUitCache' | 'isHtml' | 'isBeeld', (p: string) => boolean>;
    expect(sw.magUitCache(pad) || sw.isHtml(pad)).toBe(schilBestand(pad));
    expect(sw.isBeeld(pad)).toBe(isBeeld(pad));
  });

  it.each([
    ['image/png', 1],
    ['IMAGE/WEBP', BEELD_GRENS],
    ['image/png', BEELD_GRENS + 1],
    ['image/png', 0],
    ['text/html', 10],
    ['text/html; x=image/png', 10],
    [null, 10],
  ] as const)('beeldKlopt(%s, %i)', (type, grootte) => {
    const w = laadWorker({ bouw: 'x', server: {} });
    const sw = w.context as unknown as { beeldKlopt: (t: string | null, n: number) => boolean };
    expect(sw.beeldKlopt(type, grootte)).toBe(beeldKlopt(type, grootte));
  });
});
