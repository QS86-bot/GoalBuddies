// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../src/shared/i18n';
import { renderScherm, ruimAllesOp } from './scherm';

const wacht = () => new Promise((r) => setTimeout(r, 0));

/**
 * De belofte van QS8-908 (besluit V2): **de omschrijving gaat alleen naar de groep na een eigen tik.**
 * Geen voorselectie, geen verzoek bij het openen, niet in een teamgroep of een automatisch gevormde groep,
 * en uitzetten kan altijd. De database is de grendel (`tests/rls/taakdetails.test.ts`); dit is het scherm.
 *
 * IJKING — met de hand, 23-12-2026: zie de eindmelding van QS8-908.
 *
 * ⚠️ Bewust aangepast door QS8-1062 (K44 A): de schakelaar en de acties staan in het menu van de meer-knop, dus
 *    `toon()` opent eerst elke rij. Wat een dichte rij zegt, staat in `lijst-meer-menu-qs8-1062.test.ts`.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const stand = vi.hoisted(() => ({ taken: [] as unknown[], groepen: [] as unknown[], gesloten: [] as string[] | null }));
const deelOmschrijving = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => ({ ok: true })));
const zetOmschrijving = vi.hoisted(() => vi.fn(async (..._a: unknown[]): Promise<{ ok: boolean; melding?: string }> => ({ ok: true })));

const taak = (extra: Record<string, unknown>) => ({
  id: 'a', body: 'Brood halen', done_at: null, order_index: 1, created_at: '2026-12-01T10:00:00Z',
  visibility: 'group', shared_group_id: 'g1', afhandeldatum: null, omschrijving: 'Volkoren', omschrijving_gedeeld_met: null,
  ...extra,
});
const groep = (extra: Record<string, unknown> = {}) => ({
  id: 'g1', name: 'Zondagclub', organization_id: null, automatisch: false, ontdekbaar: false, ...extra,
});

vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
}));
vi.mock('@/modules/buddies', async () => ({
  fetchMijnGroepen: async () => stand.groepen,
  enigeOfGekozen: () => undefined,
  isTeamgroep: (await vi.importActual<typeof import('../../src/modules/buddies/deling')>('../../src/modules/buddies/deling')).isTeamgroep,
}));
// De fotokiezer van QS8-901 laadt expo-image-picker, en dat bestaat alleen in een app of browser.
vi.mock('@/shared/kiezers', () => ({ kiesFoto: async () => ({ soort: 'afgebroken' }) }));
vi.mock('@/modules/todos', async () => ({
  ...(await vi.importActual('../../src/modules/todos/volgorde')),
  ...(await vi.importActual('../../src/modules/todos/afhandellabel')),
  TAAK_MAX: 200,
  TAAK_OMSCHRIJVING_MAX: 2000,
  fetchTodofotos: async () => [],
  fetchTaken: async () => ({ rijen: stand.taken, totaal: stand.taken.length, meer: false }),
  maakTaak: async () => ({ ok: true, waarde: { id: 'n' } }),
  deelTaak: async () => ({ ok: true }),
  deelOmschrijving,
  // Het antwoord op "welke groepen zijn dicht" komt van de datalaag; de naad met de policy staat in
  // `tests/rls/taakdetails.test.ts`. Hier: wat het scherm met dat antwoord doet.
  fetchGeslotenGroepen: async () => stand.gesloten,
  verwijderTaak: async () => ({ ok: true }),
  verzetTaak: async () => ({ ok: true }),
  zetAfgevinkt: async () => ({ ok: true }),
  zetTekst: async () => ({ ok: true }),
  zetDetails: async () => ({ ok: true }),
  zetOmschrijving,
}));

beforeEach(() => {
  vi.resetModules();
  deelOmschrijving.mockClear();
});
afterEach(() => ruimAllesOp());

async function toon(taken: unknown[], groepen: unknown[], gesloten: string[] | null = []) {
  stand.gesloten = gesloten;
  stand.taken = taken;
  stand.groepen = groepen;
  const { default: Scherm } = await import('../../app/(tabs)/lijst');
  const doek = await renderScherm(Scherm);
  await wacht();
  for (const rij of taken as { body: string }[]) knop(t('lijst.meer_label', { titel: rij.body }))!.click();
  await wacht();
  return doek;
}

const naam = () => t('lijst.omschrijving_delen', { groep: 'Zondagclub' });
const schakelaar = () =>
  [...document.querySelectorAll<HTMLElement>('[role="switch"]')].find((s) => s.getAttribute('aria-label') === naam()) ?? null;

describe('De omschrijving delen', () => {
  it('staat uit, noemt de groep, en verstuurt niets zonder tik', async () => {
    await toon([taak({})], [groep()]);
    expect(schakelaar()?.getAttribute('aria-checked')).toBe('false');
    expect(document.body.textContent).toContain(t('lijst.omschrijving_zichtbaar', { groep: 'Zondagclub' }));
    expect(deelOmschrijving).not.toHaveBeenCalled();
  });

  it('een tik deelt met de groep van de taak, een tik op aan zet het uit', async () => {
    await toon([taak({})], [groep()]);
    schakelaar()!.click();
    await wacht();
    expect(deelOmschrijving).toHaveBeenLastCalledWith('a', 'g1');
    ruimAllesOp();
    vi.resetModules();
    await toon([taak({ omschrijving_gedeeld_met: 'g1' })], [groep()]);
    expect(schakelaar()?.getAttribute('aria-checked')).toBe('true');
    schakelaar()!.click();
    await wacht();
    expect(deelOmschrijving).toHaveBeenLastCalledWith('a', null);
  });

  it('biedt niets aan in een gesloten groep, en zegt waarom', async () => {
    await toon([taak({})], [groep()], ['g1']);
    expect(schakelaar()).toBeNull();
    expect(document.body.textContent).toContain(t('lijst.omschrijving_prive'));
  });

  it('staat er nog een deling in een gesloten groep, dan kan die uit en belooft het scherm niets', async () => {
    await toon([taak({ omschrijving_gedeeld_met: 'g1' })], [groep()], ['g1']);
    expect(schakelaar()?.getAttribute('aria-checked')).toBe('true');
    expect(document.body.textContent).toContain(t('lijst.omschrijving_prive'));
    expect(document.body.textContent).not.toContain(t('lijst.omschrijving_zichtbaar', { groep: 'Zondagclub' }));
  });

  it('biedt niets aan zolang niet te zeggen is of de groep dicht is', async () => {
    await toon([taak({})], [groep()], null);
    expect(schakelaar()).toBeNull();
  });

  it.each([
    ['de taak niet gedeeld is', { shared_group_id: null, visibility: 'private' }],
    ['er geen omschrijving is', { omschrijving: null }],
  ])('verschijnt niet als %s', async (_wat, extra) => {
    await toon([taak(extra)], [groep()]);
    expect(document.querySelector('[role="switch"]')).toBeNull();
  });
});

const knop = (naam: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
    (k) => (k.getAttribute('aria-label') ?? k.textContent) === naam,
  ) ?? null;

function typ(veld: HTMLElement, waarde: string) {
  const proto = Object.getPrototypeOf(veld) as object;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(veld, waarde);
  veld.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('De rest van het To-do-scherm', () => {
  it('een taak met datum of een afgevinkte taak heeft geen omhoog en omlaag, en elke groep heeft een kop', async () => {
    await toon(
      [
        taak({ id: 'd', body: 'Met datum', afhandeldatum: '2099-01-01' }),
        taak({ id: 'z', body: 'Zonder datum' }),
        taak({ id: 'k', body: 'Gedaan', done_at: '2026-12-02T10:00:00Z' }),
      ],
      [groep()],
    );
    expect(knop(t('lijst.omhoog_label', { titel: 'Zonder datum' }))).not.toBeNull();
    for (const titel of ['Met datum', 'Gedaan']) expect(knop(t('lijst.omhoog_label', { titel })), titel).toBeNull();
    for (const kop of ['lijst.groep_datum', 'lijst.groep_zonder', 'lijst.groep_klaar'] as const) {
      expect(document.body.textContent).toContain(t(kop));
    }
  });

  it('lukt de taak maar de omschrijving niet, dan zegt het scherm dat', async () => {
    zetOmschrijving.mockResolvedValueOnce({ ok: false, melding: 'x' });
    await toon([], []);
    knop(t('lijst.omschrijving_toevoegen'))!.click();
    await wacht();
    const [titel, omschrijving] = [...document.querySelectorAll<HTMLElement>('textarea')];
    typ(titel!, 'Brood halen');
    typ(omschrijving!, 'Volkoren');
    await wacht();
    knop(t('lijst.toevoegen'))!.click();
    await wacht();
    await wacht();
    expect(document.body.textContent).toContain(t('lijst.taak_half'));
  });
});

describe('Bewerken van een gedeelde omschrijving', () => {
  const wijzig = () => knop(t('lijst.hernoemen_label', { titel: 'Brood halen' }))!;
  const zin = () => t('lijst.omschrijving_zichtbaar', { groep: 'Zondagclub' });

  it('zegt in het formulier dat de groep meeleest, en stuurt de getoonde deelstand mee', async () => {
    zetOmschrijving.mockClear();
    await toon([taak({ omschrijving_gedeeld_met: 'g1' })], [groep()]);
    wijzig().click();
    await wacht();
    expect(document.body.textContent).toContain(zin());
    typ([...document.querySelectorAll<HTMLElement>('textarea')].find((v) => (v as HTMLTextAreaElement).value === 'Volkoren')!, 'Wit');
    await wacht();
    knop(t('lijst.hernoem_opslaan'))!.click();
    await wacht();
    expect(zetOmschrijving).toHaveBeenCalledWith('u-1', 'a', 'Wit', 'g1');
  });

  it('zegt dat niet als niemand meeleest', async () => {
    await toon([taak({})], [groep()]);
    wijzig().click();
    await wacht();
    expect(document.body.textContent).not.toContain(zin());
  });
});
