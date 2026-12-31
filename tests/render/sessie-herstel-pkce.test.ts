// @vitest-environment jsdom
import { createHash } from 'node:crypto';
import { createElement, type ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Een herstellink onder PKCE, van de klik tot het formulier, mét de echte `SessionProvider` — QS8-1099.
 *
 * ⚠️ **Waarom dit bestand naast `pkce-naad.test.ts` staat (security-review QS8-1099, M2).** Die toets roept
 *    `volgLinkOpGebeurtenis()` in een eigen abonnement aan. Haalt iemand de aanroep uit `SessionProvider` weg, dan
 *    krijgt elke echte herstellink "Open de link uit je mail" en blijft die toets groen. Hier is alleen `fetch`
 *    nagebootst (een GoTrue die een code aan zijn challenge koppelt); de client, de opslag (localStorage van jsdom),
 *    `SessionProvider` en het scherm zijn echt.
 *
 * IJKING — met de hand gedraaid op 31-12-2026:
 *   A  `volgLinkOpGebeurtenis(gebeurtenis, nieuw)` weg uit `SessionProvider`  → "zelfde browser" rood (1)
 *   B  `flowType: 'pkce'` weg uit `lib/supabase.ts`                            → "zelfde browser" rood (1)
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<object>()),
  clientEnv: () => ({
    supabaseUrl: 'https://proef.supabase.co',
    supabaseAnonKey: 'anon',
    oauthGoogle: '',
    appUrl: 'http://localhost:3000',
  }),
}));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const GEBRUIKER = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'ik@voorbeeld.nl' };

function jwt(): string {
  const nu = Math.floor(Date.now() / 1000);
  const deel = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
  return `${deel({ alg: 'HS256', typ: 'JWT' })}.${deel({ sub: 'u1', role: 'authenticated', exp: nu + 3600, iat: nu })}.handtekening`;
}

function json(status: number, lichaam: unknown): Response {
  return new Response(JSON.stringify(lichaam), { status, headers: { 'content-type': 'application/json' } });
}

/** Eén herstelflow: `/recover` bewaart de challenge, `/token?grant_type=pkce` wisselt alleen met de juiste verifier. */
const gotrue = { challenge: '' };

async function nepFetch(invoer: RequestInfo | URL, opties?: RequestInit): Promise<Response> {
  const url = new URL(typeof invoer === 'string' ? invoer : invoer instanceof URL ? invoer.href : invoer.url);
  const lichaam = typeof opties?.body === 'string' ? (JSON.parse(opties.body) as Record<string, unknown>) : {};
  if (url.pathname === '/auth/v1/recover') {
    gotrue.challenge = String(lichaam.code_challenge ?? '');
    return json(200, {});
  }
  if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
    const berekend = createHash('sha256').update(String(lichaam.code_verifier ?? '')).digest('base64url');
    if (gotrue.challenge === '' || berekend !== gotrue.challenge) return json(400, { error_code: 'flow_state_not_found' });
    return json(200, { access_token: jwt(), refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user: GEBRUIKER });
  }
  if (url.pathname === '/auth/v1/user') return json(200, GEBRUIKER);
  return json(200, {});
}

beforeEach(() => {
  gotrue.challenge = '';
  window.localStorage.clear();
  vi.stubGlobal('fetch', nepFetch);
});

afterEach(() => {
  ruimAllesOp();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

/** Vraagt in "deze browser" (de localStorage van jsdom) een herstel aan, zoals `/wachtwoord-vergeten` dat doet. */
async function vraagHerstelAan(): Promise<void> {
  vi.resetModules();
  window.history.replaceState(null, '', '/wachtwoord-vergeten');
  const { vraagHerstelAan: vraag } = await import('@/modules/auth/wachtwoordherstel');
  expect((await vraag('ik@voorbeeld.nl')).ok).toBe(true);
}

/** Opent de link: een nieuwe paginalading op het herstelpad, met de echte provider om het scherm. */
async function openLink(): Promise<Awaited<ReturnType<typeof renderScherm>>> {
  vi.resetModules();
  window.history.replaceState(null, '', '/wachtwoord-nieuw?code=c1');
  const { SessionProvider } = await import('@/modules/auth/SessionProvider');
  const Scherm = (await import('../../app/wachtwoord-nieuw')).default as ComponentType;
  const weergave = await renderScherm(() => createElement(SessionProvider, null, createElement(Scherm)));
  // De inwisseling loopt via `fetch` en een `setTimeout(0)` in auth-js; daarna rendert het scherm opnieuw.
  await new Promise((klaar) => setTimeout(klaar, 20));
  await weergave.wacht();
  return weergave;
}

describe('/wachtwoord-nieuw met de echte SessionProvider onder PKCE', () => {
  it('zelfde browser: de link opent het formulier voor het eigen adres', async () => {
    await vraagHerstelAan();
    const weergave = await openLink();
    expect(weergave.tekst()).toContain('ik@voorbeeld.nl');
    expect(window.location.search).toBe('');
  });

  it('andere browser: geen sessie, en het scherm zegt waar de link wel werkt', async () => {
    await vraagHerstelAan();
    window.localStorage.clear();
    const weergave = await openLink();
    expect(weergave.tekst()).toContain(t('auth.herstel.elders_kop'));
    expect(weergave.tekst()).not.toContain('ik@voorbeeld.nl');
  });
});
