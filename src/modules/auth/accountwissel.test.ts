// @vitest-environment jsdom
import { act, createElement, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PerAccount } from './PerAccount';
import type { Profiel } from './profile';
import { ProfielProvider, useProfiel } from './ProfielProvider';

/**
 * De provider en het omhulsel bij een andere gebruiker — QS8-961.
 *
 * De belofte op de echte app staat in `tests/browser/accountwissel.test.ts`; hier de gevallen die
 * daar niet te sturen zijn, en in elke render in plaats van per beeld.
 */
const { RN_WEB } = vi.hoisted(() => ({ RN_WEB: 'react-native-web' }));
vi.mock('react-native', async () => await import(/* @vite-ignore */ RN_WEB));

const A = 'a';
const B = 'b';
const mocks = vi.hoisted(() => ({
  gebruiker: 'a' as string | null,
  antwoorden: {} as Record<string, () => Promise<unknown>>,
}));
vi.mock('./SessionProvider', () => ({ useSession: () => ({ session: null, userId: mocks.gebruiker, loading: false }) }));
vi.mock('./profile', async () => ({
  ...(await vi.importActual<typeof import('./profile')>('./profile')),
  fetchProfiel: (wie: string) => mocks.antwoorden[wie]!(),
}));
vi.mock('../../lib/observability', () => ({ reportError: () => undefined }));

const profiel = (id: string): Profiel => ({ id, display_name: id, locale: null }) as unknown as Profiel;
const nooit = () => new Promise<never>(() => undefined);

let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mocks.gebruiker = A;
  mocks.antwoorden = { [A]: async () => profiel(A), [B]: async () => profiel(B) };
  root = createRoot(document.createElement('div'));
});
afterEach(() => act(() => root.unmount()));
afterAll(() => {
  delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
});

describe('ProfielProvider na een wissel van A naar B', () => {
  type Context = ReturnType<typeof useProfiel>;
  let renders: { gebruiker: string | null; context: Context }[];
  function Probe() {
    const context = useProfiel();
    renders.push({ gebruiker: mocks.gebruiker, context });
    return null;
  }
  const nu = () => renders[renders.length - 1]!.context;
  async function als(wie: string | null) {
    mocks.gebruiker = wie;
    await act(async () => root.render(createElement(ProfielProvider, null, createElement(Probe))));
  }
  beforeEach(async () => {
    renders = [];
    await als(A);
    expect(nu().profiel?.id).toBe(A);
  });

  it('geeft in geen enkele render het profiel van een ander', async () => {
    await als(B);
    await als(null);
    await als(A);
    expect(renders.filter((r) => r.context.profiel !== null && r.context.profiel.id !== r.gebruiker)).toEqual([]);
    expect(nu().profiel?.id).toBe(A);
  });

  it('laadt zolang B nog geen antwoord heeft', async () => {
    mocks.antwoorden[B] = nooit;
    await als(B);
    expect(nu()).toMatchObject({ profiel: null, loading: true, error: null });
  });

  it('geeft bij een fout van B de fout en niet het profiel van A, en die fout is niet van A', async () => {
    mocks.antwoorden[B] = () => Promise.reject(new Error('stuk'));
    await als(B);
    expect(nu()).toMatchObject({ profiel: null, loading: false, error: new Error('stuk') });

    mocks.antwoorden[A] = nooit;
    await als(A);
    expect(nu().error).toBeNull();
  });

  it('laat een opslag van A die na de wissel terugkomt het profiel van B niet verdringen', async () => {
    const zetVanA = nu().zetProfiel;
    const afrondenVanA = nu().zetAfgerondProfiel;
    await als(B);
    await act(async () => {
      zetVanA(profiel(A));
      afrondenVanA(profiel(A), { vragenlijst: true });
    });
    expect(nu()).toMatchObject({ profiel: { id: B }, netAfgerond: false });
  });

  it('en een eigen opslag telt wel', async () => {
    await act(async () => nu().zetProfiel({ ...profiel(A), display_name: 'nieuw' }));
    expect(nu().profiel?.display_name).toBe('nieuw');
  });
});

describe('PerAccount', () => {
  let gemount: number;
  let renders: { gebruiker: string | null; geladenDoor: string | null }[];
  function Scherm() {
    const [geladenDoor] = useState(mocks.gebruiker);
    renders.push({ gebruiker: mocks.gebruiker, geladenDoor });
    useEffect(() => {
      gemount += 1;
    }, []);
    return null;
  }
  async function als(wie: string | null) {
    mocks.gebruiker = wie;
    await act(async () => root.render(createElement(PerAccount, null, createElement(Scherm))));
  }
  beforeEach(() => {
    gemount = 0;
    renders = [];
  });

  it.each([
    { wat: 'rechtstreeks', langs: [A, B] },
    { wat: 'via uitgelogd', langs: [A, null, B] },
  ])('begint opnieuw bij een ander account, $wat', async ({ langs }) => {
    for (const wie of langs) await als(wie);
    expect(gemount).toBe(2);
    expect(renders.filter((r) => r.gebruiker === B && r.geladenDoor !== B)).toEqual([]);
  });

  it.each([
    { wat: 'inloggen vanuit niets', langs: [null, A] },
    { wat: 'hetzelfde account dat terugkomt', langs: [A, null, A] },
    { wat: 'een vernieuwde sessie van hetzelfde account', langs: [A, A] },
  ])('laat het scherm staan bij $wat', async ({ langs }) => {
    for (const wie of langs) await als(wie);
    expect(gemount).toBe(1);
  });
});
