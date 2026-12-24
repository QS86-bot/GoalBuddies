// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { zonderCommentaar } from '../../../scripts/zonder-commentaar.mjs';

import type { Profiel } from './profile';
import { ProfielProvider, useProfiel } from './ProfielProvider';
import type { Bestemming } from './routewacht';
import { profielPatchSchema } from './schemas';
import { useRoutebestemming } from './useRoutebestemming';

/**
 * De naad bevestigen → inloggen → naamstap — QS8-1074.
 *
 * ⚠️ **Wat er misging, gemeten in de logs van productie (24-12-2026).** De bevestigingslink logde
 *    W2 in, de routewacht stuurde hem naar de onboarding, en binnen zeven seconden stond
 *    `onboarded_at`. De naamstap stond er, maar het veld was vooraf gevuld met de naam die
 *    `handle_new_user()` uit het mailadres maakte. Klaar liet die staan. De routewacht, het scherm
 *    en het schema waren elk in orde; de fout zat in wat er uit de database binnenkwam.
 *
 * ⚠️ Daarom begint deze test bij het profiel zoals de database het sinds 0447 aanmaakt
 *    (`display_name: null`, `onboarded_at: null`), en volgt hij wat er daarna gebeurt: de wacht, het
 *    beginveld van het scherm, en de grens die Klaar zonder naam tegenhoudt. De databasekant
 *    (geen naam bij aanmelden) staat in `tests/rls/naam-qs8-1074.test.ts`.
 *
 * ⚠️ Echt: `ProfielProvider`, `useRoutebestemming()`, `bestemmingVoor()` en `profielPatchSchema`.
 *    Vervangen: alleen `fetchProfiel` en de sessie, zoals in `routewacht-afronden.test.ts`.
 *    `app/onboarding/profiel.tsx` laadt niet onder jsdom; zijn beginveld toetst het laatste blok
 *    in de bron.
 */

const GEBRUIKER = '00000000-0000-4000-8000-000000001074';

const { RN_WEB } = vi.hoisted(() => ({ RN_WEB: 'react-native-web' }));
vi.mock('react-native', async () => await import(/* @vite-ignore */ RN_WEB));

const mocks = vi.hoisted(() => ({ profiel: null as unknown }));

vi.mock('./SessionProvider', () => ({
  useSession: () => ({
    session: { user: { id: '00000000-0000-4000-8000-000000001074' } },
    userId: '00000000-0000-4000-8000-000000001074',
    loading: false,
  }),
}));

vi.mock('./profile', async () => {
  const echt = await vi.importActual<typeof import('./profile')>('./profile');
  return { ...echt, fetchProfiel: async () => mocks.profiel };
});

vi.mock('../../lib/observability', () => ({ reportError: () => undefined }));

function profiel(naam: string | null, onboarded: boolean): Profiel {
  return {
    id: GEBRUIKER,
    display_name: naam,
    onboarded_at: onboarded ? '2026-12-24T13:07:09Z' : null,
    locale: null,
  } as unknown as Profiel;
}

let segmenten: readonly string[];
let bestemmingen: Bestemming[];
const gezien = {} as { context: ReturnType<typeof useProfiel> };
let root: Root;

function Probe() {
  const context = useProfiel();
  useEffect(() => {
    gezien.context = context;
  });
  bestemmingen.push(useRoutebestemming(segmenten));
  return null;
}

async function naar(...nieuw: string[]) {
  segmenten = nieuw;
  await act(async () => root.render(createElement(ProfielProvider, null, createElement(Probe))));
  await act(async () => {});
}

const laatste = () => bestemmingen[bestemmingen.length - 1];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  bestemmingen = [];
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
});

afterAll(() => {
  delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
});

describe('een vers bevestigd account zonder naam', () => {
  beforeEach(() => {
    mocks.profiel = profiel(null, false);
  });

  it('landt na de bevestigingslink (op /) in de onboarding, niet op Vandaag', async () => {
    await naar('(tabs)');
    expect(laatste()).toBe('/onboarding/uitleg');
  });

  it('en ook na een gewone inlog op /aanmelden', async () => {
    await naar('aanmelden');
    expect(laatste()).toBe('/onboarding/uitleg');
  });

  it('kan de naamstap niet met een leeg veld voorbij: het schema weigert een lege naam', () => {
    expect(profielPatchSchema.safeParse({ display_name: '' }).success).toBe(false);
    expect(profielPatchSchema.safeParse({ display_name: '  \u200b ' }).success).toBe(false);
    expect(profielPatchSchema.safeParse({ display_name: 'Wim' }).success).toBe(true);
  });
});

describe('een account dat de onboarding al had, en waarvan 0447 de naam leegmaakte', () => {
  beforeEach(() => {
    mocks.profiel = profiel(null, true);
  });

  it('krijgt bij de volgende inlog de naamstap, en niet Vandaag', async () => {
    await naar('aanmelden');
    expect(laatste()).toBe('/onboarding/naam');
    await naar('(tabs)');
    expect(laatste()).toBe('/onboarding/naam');
  });

  it('gaat naar Vandaag zodra de naam bewaard is', async () => {
    await naar('onboarding', 'naam');
    expect(laatste()).toBeNull();
    await act(async () => gezien.context.zetProfiel(profiel('Wim', true)));
    expect(laatste()).toBe('/');
  });
});

describe('het beginveld van de onboarding, in de bron', () => {
  const bron = zonderCommentaar(readFileSync(join(__dirname, '../../../app/onboarding/profiel.tsx'), 'utf8'));

  it('begint met de naam uit het profiel, en die is voor een nieuw account leeg', () => {
    // ⚠️ Begon het veld met iets anders dan het profiel (een afleiding uit het adres, een
    //    plaatshouder als waarde), dan liet Klaar dat weer staan. Dat is precies W2.
    expect(bron).toMatch(/useState\(profiel\?\.display_name \?\? ''\)/);
    expect(bron).toMatch(/display_name: naam,/);
  });
});
