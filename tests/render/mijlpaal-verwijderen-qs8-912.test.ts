// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De belofte van QS8-912 (besluit van Quinten): **een mijlpaal verdwijnt nooit met één tik op het prullenbaksymbool.**
 * Het symbool opent een vraag die zegt wat er gebeurt; pas "Weggooien" verwijdert, en "Annuleren" laat alles staan.
 *
 * IJKING — met de hand, 14-12-2026:
 *   A  de prullenbak weer rechtstreeks `weg(m.id)` laten aanroepen -> 'de eerste tik verwijdert niets' rood
 *   B  `onAnnuleer` laat `vraagt` staan -> 'annuleren sluit de vraag' rood
 *   C  `onBevestig` roept `weg()` niet aan -> 'pas de bevestiging verwijdert' rood
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const MIJLPALEN = [
  { id: 'm-1', goal_id: 'g-1', title: 'Een halve marathon inschrijven', description: null, status: 'todo', order_index: 1, target_date: null },
  { id: 'm-2', goal_id: 'g-1', title: 'Drie keer per week trainen', description: null, status: 'todo', order_index: 2, target_date: null },
];
const verwijder = vi.fn(async (_id: string) => ({ ok: true as const, waarde: true as const }));

vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
  useSession: () => ({ userId: 'u-1' }),
}));
vi.mock('@/modules/goals', async (orig) => ({
  ...(await orig<object>()),
  fetchMijlpalen: async () => MIJLPALEN,
  verwijderMijlpaal: (id: string) => verwijder(id),
}));

const knop = (naam: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="button"]')].find((k) => (k.getAttribute('aria-label') ?? k.textContent) === naam);
const wacht = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  vi.resetModules();
  verwijder.mockClear();
});
afterEach(() => ruimAllesOp());

async function toon() {
  const { Mijlpalen } = await import('../../app/doel/[id]');
  const doel = { id: 'g-1', owner_id: 'u-1', title: 'Doel', target_date: '2027-04-15' };
  await renderScherm(() => createElement(Mijlpalen, { doel: doel as never, groepen: [], onKlaar: () => {}, onCoach: () => {} }));
  await wacht();
}

describe('Een mijlpaal verwijderen vraagt eerst om bevestiging (QS8-912)', () => {
  it('de eerste tik verwijdert niets en toont de vraag', async () => {
    await toon();
    knop('Een halve marathon inschrijven verwijderen')!.click();
    await wacht();
    expect(verwijder).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Deze mijlpaal weggooien?');
  });

  it('annuleren sluit de vraag en laat de mijlpaal staan', async () => {
    await toon();
    knop('Een halve marathon inschrijven verwijderen')!.click();
    await wacht();
    knop('Annuleren')!.click();
    await wacht();
    expect(verwijder).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain('Deze mijlpaal weggooien?');
    expect(document.body.textContent).toContain('Een halve marathon inschrijven');
  });

  it('de vraag staat bij de aangetikte mijlpaal en bij geen andere', async () => {
    await toon();
    knop('Drie keer per week trainen verwijderen')!.click();
    await wacht();
    expect(document.body.textContent?.match(/Deze mijlpaal weggooien\?/g)).toHaveLength(1);
    knop('Weggooien')!.click();
    await wacht();
    expect(verwijder).toHaveBeenCalledWith('m-2');
    expect(verwijder).not.toHaveBeenCalledWith('m-1');
  });

  it('pas de bevestiging verwijdert, en precies die mijlpaal', async () => {
    await toon();
    knop('Een halve marathon inschrijven verwijderen')!.click();
    await wacht();
    knop('Weggooien')!.click();
    await wacht();
    expect(verwijder).toHaveBeenCalledTimes(1);
    expect(verwijder).toHaveBeenCalledWith('m-1');
  });
});
