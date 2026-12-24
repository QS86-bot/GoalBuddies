// @vitest-environment jsdom
/**
 * Het invoerveld van De Lijst: de teller pas tegen de grens, en een knop met het woord — QS8-1068, K45.
 *
 * Alleen de netwerkgrens is vervangen.
 */
import { act, createElement as h } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const maakTaak = vi.hoisted(() => vi.fn(async () => ({ ok: true, waarde: { id: 't1' } })));
vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
}));
vi.mock('@/modules/buddies', () => ({ fetchMijnGroepen: async () => [], enigeOfGekozen: () => undefined }));
vi.mock('@/shared/kiezers', () => ({ kiesFoto: async () => ({ soort: 'afgebroken' }) }));
vi.mock('@/modules/todos', async () => ({
  ...(await vi.importActual('../../src/modules/todos/volgorde')),
  ...(await vi.importActual('../../src/modules/todos/afhandellabel')),
  TAAK_OMSCHRIJVING_MAX: 2000,
  TAAK_MAX: 500,
  fetchGeslotenGroepen: async () => [],
  fetchTodofotos: async () => [],
  fetchTaken: async () => ({ rijen: [], totaal: 0, meer: false }),
  maakTaak,
}));
vi.mock('../../src/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('../../src/lib/observability', () => ({ reportError: vi.fn() }));

const { default: Lijst } = await import('../../app/(tabs)/lijst');
const { Prikkaart } = await import('../../src/schermen/todofoto/Prikkaart');

afterEach(() => {
  ruimAllesOp();
  maakTaak.mockClear();
});

async function typ(tekst: string) {
  const veld = document.querySelector<HTMLTextAreaElement>('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(veld, tekst);
    veld.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const TELLER = / van 500 tekens/;
const EMOJI = '\u{1F600}';

const schermen = [
  ['De Lijst', () => renderScherm(Lijst)],
  [
    'de prikkaart bij een foto',
    () => renderScherm(() => h(Prikkaart, { userId: 'u-1', bezig: false, onNieuw: () => undefined, onBestaand: () => undefined, onStop: () => undefined })),
  ],
] as const;

describe.each(schermen)('de teller van %s', (_naam, open) => {
  it('staat er niet bij een leeg veld of weinig tekst', async () => {
    const scherm = await open();
    expect(scherm.tekst()).not.toMatch(TELLER);
    await typ('melk kopen');
    expect(scherm.tekst()).not.toMatch(TELLER);
    await typ('a'.repeat(399));
    expect(scherm.tekst()).not.toMatch(TELLER);
  });

  it('staat er vanaf 400 van de 500, en verdwijnt weer als je inkort', async () => {
    const scherm = await open();
    await typ('a'.repeat(400));
    expect(scherm.tekst()).toContain('400 van 500 tekens');
    await typ('a'.repeat(501));
    expect(scherm.tekst()).toContain('501 van 500 tekens');
    await typ('a');
    expect(scherm.tekst()).not.toMatch(TELLER);
  });

  it('telt emoji zoals de database: 399 tekens is te weinig, ook als UTF-16 er meer dan 400 telt', async () => {
    const scherm = await open();
    await typ('a'.repeat(199) + EMOJI.repeat(200));
    expect(scherm.tekst()).not.toMatch(TELLER);
    await typ('a'.repeat(200) + EMOJI.repeat(200));
    expect(scherm.tekst()).toContain('400 van 500 tekens');
  });
});

describe('de knop van De Lijst', () => {
  it('heet "Toevoegen" in zichtbare tekst, is uit zonder tekst en voegt toe met tekst', async () => {
    const scherm = await renderScherm(Lijst);
    const knop = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find((k) => k.textContent === 'Toevoegen');
    expect(knop).toBeDefined();
    expect(scherm.isUitgeschakeld('Toevoegen')).toBe(true);
    await typ('melk kopen');
    await scherm.klik('Toevoegen');
    expect(maakTaak).toHaveBeenCalledExactlyOnceWith('u-1', { body: 'melk kopen' });
  });
});
