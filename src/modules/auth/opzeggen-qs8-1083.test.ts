// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { zonderCommentaar } from '../../../scripts/zonder-commentaar.mjs';

import type { Profiel } from './profile';
import { ProfielProvider } from './ProfielProvider';
import type { Bestemming } from './routewacht';
import { useRoutebestemming } from './useRoutebestemming';

/**
 * De naad routewacht → `/instellingen/account` voor een account zonder naam — QS8-1083 (wisrecht).
 *
 * ⚠️⚠️ **Waarom dit niet alleen een unittest op `bestemmingVoor()` is.** De app geeft de wacht de
 *    uitkomst van `useSegments()`, en die is op `/instellingen/account` `['instellingen', '[onderdeel]']`:
 *    de bestandsnaam en niet de waarde. Een toets met `tak: 'account'` is groen en bewijst niets over de
 *    app. Hier gaan de segmenten erin zoals expo-router ze levert, met het pad ernaast, door de echte
 *    `ProfielProvider`, `useRoutebestemming()` en `bestemmingVoor()`. Het laatste blok toetst dat
 *    `app/_layout.tsx` dat pad ook echt meegeeft, en dat de onboarding een knop naar die route heeft.
 */

const GEBRUIKER = '00000000-0000-4000-8000-000000001083';

const { RN_WEB } = vi.hoisted(() => ({ RN_WEB: 'react-native-web' }));
vi.mock('react-native', async () => await import(/* @vite-ignore */ RN_WEB));

const mocks = vi.hoisted(() => ({ profiel: null as unknown }));

vi.mock('./SessionProvider', () => ({
  useSession: () => ({
    session: { user: { id: '00000000-0000-4000-8000-000000001083' } },
    userId: '00000000-0000-4000-8000-000000001083',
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
    onboarded_at: onboarded ? '2026-12-25T10:00:00Z' : null,
    locale: null,
  } as unknown as Profiel;
}

let segmenten: readonly string[];
let pad: string;
let bestemmingen: Bestemming[];
let root: Root;

function Probe() {
  bestemmingen.push(useRoutebestemming(segmenten, pad));
  return null;
}

async function naar(nieuwPad: string, ...nieuw: string[]) {
  segmenten = nieuw;
  pad = nieuwPad;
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

describe.each([
  ['zonder naam en zonder onboarding (W7)', profiel(null, false)],
  ['met onboarding maar zonder naam (0447)', profiel(null, true)],
  ['met naam maar zonder onboarding', profiel('Wim', false)],
])('een account %s', (_, p) => {
  beforeEach(() => {
    mocks.profiel = p;
  });

  it('blijft op /instellingen/account staan, met de segmenten zoals expo-router ze levert', async () => {
    await naar('/instellingen/account', 'instellingen', '[onderdeel]');
    expect(laatste()).toBeNull();
  });

  it('wordt van een ander onderdeel van Instellingen nog steeds weggestuurd', async () => {
    await naar('/instellingen/privacy', 'instellingen', '[onderdeel]');
    expect(laatste()).not.toBeNull();
    await naar('/instellingen', 'instellingen');
    expect(laatste()).not.toBeNull();
  });
});

describe('de knop en de layout', () => {
  const lees = (pad: string) => zonderCommentaar(readFileSync(join(process.cwd(), pad), 'utf8'));

  it('de routewacht in de layout geeft het pad mee', () => {
    expect(lees('app/_layout.tsx')).toMatch(/useRoutebestemming\(\s*segments[^)]*,\s*pad\s*\)/);
    expect(lees('app/_layout.tsx')).toMatch(/const pad = usePathname\(\)/);
  });

  it.each(['app/onboarding/uitleg.tsx', 'app/onboarding/naam.tsx'])('%s toont de ingang naar Account', (bestand) => {
    expect(lees(bestand)).toMatch(/<AccountIngang\s*\/>/);
  });

  it('de ingang gaat naar /instellingen/account', () => {
    expect(lees('src/schermen/onboarding/AccountIngang.tsx')).toContain("'/instellingen/account'");
  });
});
