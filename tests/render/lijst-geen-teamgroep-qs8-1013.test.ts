// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../src/shared/i18n';
import { renderScherm, ruimAllesOp } from './scherm';

const wacht = () => new Promise((r) => setTimeout(r, 0));

/**
 * De belofte van QS8-1013, besluit V7=B van Quinten (23-12-2026): **een teamgroep is op het To-do-scherm nooit een
 * keuze om een taak mee te delen.** De database weigert het al (0384, `tests/rls/groepstaken.test.ts`); dit is het
 * scherm, met de echte `enigeOfGekozen()` en `isTeamgroep()`, zodat "de enige groep" ook zonder de teamgroep telt.
 *
 * IJKING — met de hand, 23-12-2026:
 *   A  `taakDeelgroepen()` geeft `groepen` terug -> de eerste drie gevallen worden rood
 *   B  `enigeOfGekozen(groepen, …)` in plaats van `keuzes` -> 'met een gewone groep erbij is die de enige keuze'
 *   C  `gedeeldMet` zoekt in `keuzes` -> 'een taak die nog aan een teamgroep hangt, noemt die groep'
 *
 * ⚠️ Bewust aangepast door QS8-1062 (K44 A): de deelknoppen staan in het menu van de meer-knop, dus `toon()` opent
 *    eerst elke rij. Zonder dat zou 'er is geen deelknop' niets bewijzen.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const stand = vi.hoisted(() => ({ taken: [] as unknown[], groepen: [] as unknown[] }));
const deelTaak = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => ({ ok: true })));

const taak = (extra: Record<string, unknown> = {}) => ({
  id: 'a', body: 'Brood halen', done_at: null, order_index: 1, created_at: '2026-12-01T10:00:00Z',
  visibility: 'private', shared_group_id: null, afhandeldatum: null, omschrijving: null, omschrijving_gedeeld_met: null,
  ...extra,
});
const groep = (id: string, name: string, organization_id: string | null = null) => ({
  id, name, organization_id, automatisch: false, ontdekbaar: false,
});
const TEAM = groep('t1', 'Team Marketing', 'org-1');

vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
}));
vi.mock('@/modules/buddies', async () => {
  const deling = await vi.importActual<typeof import('../../src/modules/buddies/deling')>('../../src/modules/buddies/deling');
  return { fetchMijnGroepen: async () => stand.groepen, enigeOfGekozen: deling.enigeOfGekozen, isTeamgroep: deling.isTeamgroep };
});
vi.mock('@/shared/kiezers', () => ({ kiesFoto: async () => ({ soort: 'afgebroken' }) }));
vi.mock('@/modules/todos', async () => ({
  ...(await vi.importActual('../../src/modules/todos/volgorde')),
  ...(await vi.importActual('../../src/modules/todos/afhandellabel')),
  TAAK_MAX: 200,
  TAAK_OMSCHRIJVING_MAX: 2000,
  fetchTodofotos: async () => [],
  fetchTaken: async () => ({ rijen: stand.taken, totaal: stand.taken.length, meer: false }),
  maakTaak: async () => ({ ok: true, waarde: { id: 'n' } }),
  deelTaak,
  deelOmschrijving: async () => ({ ok: true }),
  fetchGeslotenGroepen: async () => [],
  verwijderTaak: async () => ({ ok: true }),
  verzetTaak: async () => ({ ok: true }),
  zetAfgevinkt: async () => ({ ok: true }),
  zetTekst: async () => ({ ok: true }),
  zetDetails: async () => ({ ok: true }),
  zetOmschrijving: async () => ({ ok: true }),
}));

beforeEach(() => {
  vi.resetModules();
  deelTaak.mockClear();
});
afterEach(() => ruimAllesOp());

async function toon(taken: unknown[], groepen: unknown[]) {
  stand.taken = taken;
  stand.groepen = groepen;
  const { default: Scherm } = await import('../../app/(tabs)/lijst');
  const doek = await renderScherm(Scherm);
  await wacht();
  await klik(t('lijst.meer_label', { titel: 'Brood halen' }));
  return doek;
}

const tekst = () => document.body.textContent ?? '';
const knoppen = () =>
  [...document.querySelectorAll<HTMLElement>('[role="button"]')].map((k) => k.getAttribute('aria-label') ?? k.textContent ?? '');
const klik = async (naam: string) => {
  [...document.querySelectorAll<HTMLElement>('[role="button"]')].find((k) => (k.getAttribute('aria-label') ?? k.textContent) === naam)!.click();
  await wacht();
};

describe('Een taak delen: nooit met een teamgroep (V7=B)', () => {
  it('zit je alleen in een teamgroep, dan is er niets te kiezen en zegt het scherm niet dat je in geen groep zit', async () => {
    await toon([taak()], [TEAM]);
    expect(tekst()).toContain(t('lijst.deel_uit'));
    expect(tekst()).not.toContain(t('lijst.deel_geen_groep'));
    expect(tekst()).not.toContain('Team Marketing');
    expect(knoppen()).not.toContain(t('lijst.deel_knop'));
    expect(knoppen()).not.toContain(t('lijst.deel_met_label', { groep: 'Team Marketing' }));
  });

  it('met een gewone groep erbij is die de enige keuze, en een tik deelt daarmee', async () => {
    await toon([taak()], [TEAM, groep('g1', 'Zondagclub')]);
    expect(knoppen()).toContain(t('lijst.deel_met_label', { groep: 'Zondagclub' }));
    await klik(t('lijst.deel_met_label', { groep: 'Zondagclub' }));
    expect(deelTaak).toHaveBeenCalledWith('a', 'g1');
    expect(tekst()).not.toContain('Team Marketing');
  });

  it('met twee gewone groepen staat de teamgroep niet in de keuzelijst', async () => {
    await toon([taak()], [groep('g1', 'Zondagclub'), TEAM, groep('g2', 'Loopmaatjes')]);
    await klik(t('lijst.deel_knop'));
    expect(tekst()).toContain('Zondagclub');
    expect(tekst()).toContain('Loopmaatjes');
    expect(tekst()).not.toContain('Team Marketing');
  });

  it('een taak die nog aan een teamgroep hangt, noemt die groep en kan terug', async () => {
    await toon([taak({ shared_group_id: 't1', visibility: 'group' })], [TEAM]);
    expect(tekst()).toContain(t('lijst.deel_aan', { groep: 'Team Marketing' }));
    expect(knoppen()).toContain(t('lijst.deel_terug'));
  });
});
