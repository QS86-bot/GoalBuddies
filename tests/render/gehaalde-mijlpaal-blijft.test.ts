// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';
// ⚠️ Statisch en ná `./scherm` (de volgorde draagt de mocks). QS8-1047: dit stond als `await import()` per geval
//    achter een `vi.resetModules()`, en de koude import van dit scherm kostte 📏 ~4 s onder zes runs tegelijk, binnen
//    de 5 s van het eerste geval. Viel dat geval om, dan werd ook de volgende import weer koud. Een statische import
//    wordt geladen bij het verzamelen, buiten de tijd van een geval. `resetModules` was niet nodig: de mocks lezen
//    `mijlpalen` en `verwijder` op het moment van de aanroep, en het scherm heeft geen modulestaat die dit raakt.
import { Mijlpalen } from '../../app/doel/[id]';

/**
 * Bij een gehaalde mijlpaal staat geen prullenbak — QS8-914 (de database weigert het zelf, 0389).
 *
 * IJKING, met de hand op 23-12-2026; zie het beslisdocument:
 *   A  de prullenbak weer altijd tonen                   -> 'alleen de open mijlpaal' rood
 *   B  `m.status === 'done'` weg bij de vraag            -> 'elders gehaald' rood
 *   C  `ververs()` na een fout weg                       -> 'elders gehaald' rood
 *   D  `setVraagt(null)` in `zetStatus` weg              -> 'de vraag komt niet terug' rood
 *   E  de `key`s in `MijlpaalStatusknop` weg (QS8-1047)   -> 'de vraag komt niet terug' onbetrouwbaar onder belasting
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const rij = (id: string, title: string, status: string, order_index: number) => ({
  id, goal_id: 'g-1', title, description: null, status, order_index, target_date: null, completed_at: null,
});
let mijlpalen: (Omit<ReturnType<typeof rij>, 'completed_at'> & { completed_at: string | null })[] = [];
const verwijder = vi.fn(async (_id: string): Promise<{ ok: boolean; waarde?: true; melding?: string }> => ({ ok: true, waarde: true }));

vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
  useSession: () => ({ userId: 'u-1' }),
}));
vi.mock('@/modules/goals', async (orig) => ({
  ...(await orig<object>()),
  fetchMijlpalen: async () => mijlpalen,
  verwijderMijlpaal: (id: string) => verwijder(id),
  zetMijlpaalStatus: async (id: string, status: string) => {
    // Batch M: sinds QS8-919 (0388) hangt "Toch niet gehaald" aan `completed_at`, dus de nep zet die ook, zoals de database.
    const completed_at = status === 'done' ? new Date().toISOString() : null;
    mijlpalen = mijlpalen.map((m) => (m.id === id ? { ...m, status, completed_at } : m));
    return { ok: true, waarde: true };
  },
}));

const knop = (naam: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="button"]')].find((k) => (k.getAttribute('aria-label') ?? k.textContent) === naam);
const terug = () =>
  [...document.querySelectorAll<HTMLElement>('[role="button"]')].filter((k) => (k.getAttribute('aria-label') ?? k.textContent) === 'Toch niet gehaald'); // een symboolknop sinds QS8-1000: de naam staat in aria-label
const wacht = () => new Promise((r) => setTimeout(r, 20));
// Batch M: wachten op wat er moet staan, niet op een vaste 20 ms. 📏 Acht runs tegelijk: met alleen `wacht()` vielen alle
// vier de gevallen om (het scherm had nog niet geladen); in CI één keer, onder de RLS-suite ernaast.
const tot = (f: () => void) => vi.waitFor(f, { timeout: 5000 });
const vraagOpen = () => tot(() => expect(vraag()).toBe(true));
const vraag = () => document.body.textContent?.includes('Deze mijlpaal weggooien?');

beforeEach(() => {
  verwijder.mockClear();
  mijlpalen = [rij('m-1', 'Ingeschreven', 'done', 1), rij('m-2', 'Trainen', 'todo', 2)];
});
afterEach(() => ruimAllesOp());

async function toon() {
  const doel = { id: 'g-1', owner_id: 'u-1', title: 'Doel', status: 'active', target_date: '2027-04-15' };
  await renderScherm(() =>
    createElement(Mijlpalen as never, { doel, groepen: [], onKlaar: () => {}, onCoach: () => {} } as never),
  );
  await tot(() => expect(knop('Mijlpaal Trainen bewerken')).toBeDefined());
}

describe('een gehaalde mijlpaal weggooien kan niet (QS8-914)', () => {
  it('alleen de open mijlpaal heeft een prullenbak; bewerken kan bij allebei', async () => {
    await toon();
    expect(knop('Ingeschreven verwijderen')).toBeUndefined();
    expect(knop('Trainen verwijderen')).toBeDefined();
    expect(knop('Mijlpaal Ingeschreven bewerken')).toBeDefined();
    expect(knop('Mijlpaal Trainen bewerken')).toBeDefined();
  });

  it('elders gehaald: na de weigering is de vraag weg en staat de melding er', async () => {
    await toon();
    knop('Trainen verwijderen')!.click();
    await vraagOpen();
    verwijder.mockImplementationOnce(async () => {
      mijlpalen = mijlpalen.map((m) => ({ ...m, status: 'done' }));
      return { ok: false, melding: 'PROEFMELDING' };
    });
    knop('Weggooien')!.click();
    await wacht();
    await tot(() => expect(knop('Trainen verwijderen')).toBeUndefined());
    expect(vraag()).toBe(false);
    expect(document.body.textContent).toContain('PROEFMELDING');
  });

  it('bij een gewone fout blijft de vraag open, zodat opnieuw proberen kan', async () => {
    await toon();
    knop('Trainen verwijderen')!.click();
    await vraagOpen();
    verwijder.mockImplementationOnce(async () => ({ ok: false, melding: 'PROEFMELDING' }));
    knop('Weggooien')!.click();
    await tot(() => expect(document.body.textContent).toContain('PROEFMELDING'));
    await wacht();
    expect(vraag()).toBe(true);
  });

  it('de vraag komt niet terug als je de mijlpaal haalt en weer terugzet', async () => {
    await toon();
    knop('Trainen verwijderen')!.click();
    await vraagOpen();
    knop('Gehaald')!.click();
    await tot(() => expect(knop('Trainen verwijderen')).toBeUndefined());
    expect(vraag()).toBe(false);
    terug().at(-1)!.click();
    await tot(() => expect(knop('Trainen verwijderen')).toBeDefined());
    expect(vraag()).toBe(false);
  });
});
