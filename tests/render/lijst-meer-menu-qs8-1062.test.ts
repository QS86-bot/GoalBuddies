// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';
import { t } from '../../src/shared/i18n';
import { renderScherm, ruimAllesOp } from './scherm';

const wacht = () => new Promise((r) => setTimeout(r, 0));

/**
 * De belofte van QS8-1062, besluiten van Quinten:
 *
 * - **K44 A:** een To-do-rij is rustig. Dicht heeft ze precies twee bedieningen, het vinkvak en Meer; open staat elke
 *   andere actie er met een woord.
 * - **K46 A:** overal "To-do". Geen tekst van dit scherm noemt het nog "je lijst" of "de lijst".
 *
 * ⚠️ De omschrijving-uitklapper is inhoud en geen actie; die telt niet mee. Een taak zonder omschrijving heeft hem
 *    niet. Een tweede taak is gedeeld en heeft er een, zodat de deelschakelaar in een dichte rij zou opvallen.
 *
 * IJKING — met de hand, 24-12-2026:
 *   A  `if (stand === 'dicht') return null;` uit `Taakmenu` -> 'dicht heeft een rij precies twee bedieningen' rood
 *   B  de `tekst={t('lijst.omhoog')}` bij de pijl weghalen -> 'open staat elke actie er met een woord' rood
 *   C  `open={stand === 'menu'}` -> `open` bij `DeelOmschrijving` -> 'dicht heeft een rij ...' rood (de schakelaar)
 *   D  in `DeelOmschrijving` bij dicht altijd `null` -> 'een dichte rij zegt nog wat de groep leest' rood
 *   E  `'lijst.leeg_titel': 'Je lijst is nog leeg'` terug in nl -> 'geen To-do-tekst noemt het scherm een lijst' rood
 *   F  `aria` van `standEigenschappen` uit `MeerKnop` -> 'Meer zegt of het menu open staat' rood
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const stand = vi.hoisted(() => ({ taken: [] as unknown[] }));

const taak = (id: string, body: string, extra: Record<string, unknown> = {}) => ({
  id, body, done_at: null, order_index: 1, created_at: '2026-12-01T10:00:00Z', visibility: 'private',
  shared_group_id: null, afhandeldatum: null, omschrijving: null, omschrijving_gedeeld_met: null, foto_id: null,
  ...extra,
});

vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
}));
vi.mock('@/modules/buddies', async () => {
  const deling = await vi.importActual<typeof import('../../src/modules/buddies/deling')>('../../src/modules/buddies/deling');
  return {
    fetchMijnGroepen: async () => [{ id: 'g1', name: 'Zondagclub', organization_id: null, automatisch: false, ontdekbaar: false }],
    enigeOfGekozen: deling.enigeOfGekozen,
    isTeamgroep: deling.isTeamgroep,
  };
});
vi.mock('@/shared/kiezers', () => ({ kiesFoto: async () => ({ soort: 'afgebroken' }) }));
vi.mock('@/modules/todos', async () => ({
  ...(await vi.importActual('../../src/modules/todos/volgorde')),
  ...(await vi.importActual('../../src/modules/todos/afhandellabel')),
  TAAK_MAX: 200,
  TAAK_OMSCHRIJVING_MAX: 2000,
  fetchTodofotos: async () => [],
  fetchTaken: async () => ({ rijen: stand.taken, totaal: stand.taken.length, meer: false }),
  fetchGeslotenGroepen: async () => [],
}));

beforeEach(() => vi.resetModules());
afterEach(() => ruimAllesOp());

async function toon(...taken: unknown[]) {
  stand.taken = taken;
  const { default: Scherm } = await import('../../app/(tabs)/lijst');
  await renderScherm(Scherm);
  await wacht();
}

const rijen = () => [...document.querySelectorAll<HTMLElement>('[data-testid="regel-rij"]')];
const bedieningen = (el: HTMLElement) => [
  ...el.querySelectorAll<HTMLElement>('[role="button"], [role="checkbox"], [role="switch"], [role="radio"], button, input, textarea, a'),
];
const naam = (el: HTMLElement) => el.getAttribute('aria-label') ?? el.textContent ?? '';
const meer = (titel: string) =>
  bedieningen(document.body).find((k) => naam(k) === t('lijst.meer_label', { titel }))!;

describe('Een To-do-rij is rustig (K44 A)', () => {
  it('dicht heeft een rij precies twee bedieningen: het vinkvak en Meer', async () => {
    await toon(
      taak('a', 'Brood halen', { foto_id: 'f1' }),
      taak('b', 'Tandarts bellen', { visibility: 'group', shared_group_id: 'g1', omschrijving: 'Volkoren' }),
    );
    expect(rijen()).toHaveLength(2);
    for (const rij of rijen()) {
      // De uitklapper van de omschrijving is inhoud en geen actie.
      const uitklapper = t('lijst.omschrijving_tonen', { titel: 'Tandarts bellen' });
      const [vink, knop, ...rest] = bedieningen(rij).filter((k) => naam(k) !== uitklapper);
      expect(rest.map(naam)).toEqual([]);
      expect(vink!.getAttribute('role')).toBe('checkbox');
      expect(naam(knop!)).toBe(t('lijst.meer_label', { titel: naam(vink!) }));
    }
  });

  it('open staat elke actie er met een woord', async () => {
    await toon(taak('a', 'Brood halen', { foto_id: 'f1' }));
    meer('Brood halen').click();
    await wacht();
    const acties = bedieningen(rijen()[0]!).slice(1).filter((k) => naam(k) !== t('lijst.meer_label', { titel: 'Brood halen' }));
    expect(acties.map((k) => k.textContent)).toEqual([
      t('lijst.omhoog'),
      t('lijst.omlaag'),
      t('lijst.hernoemen'),
      t('todofoto.foto_knop'),
      t('knop.verwijderen'),
      t('lijst.deel_met_label', { groep: 'Zondagclub' }),
    ]);
  });

  it('Meer zegt of het menu open staat, en een tweede tik sluit het', async () => {
    await toon(taak('a', 'Brood halen'));
    expect(meer('Brood halen').getAttribute('aria-expanded')).toBe('false');
    meer('Brood halen').click();
    await wacht();
    expect(meer('Brood halen').getAttribute('aria-expanded')).toBe('true');
    meer('Brood halen').click();
    await wacht();
    expect(bedieningen(rijen()[0]!)).toHaveLength(2);
  });

  it('een dichte rij zegt nog wat de groep leest', async () => {
    await toon(
      taak('a', 'Brood halen', {
        visibility: 'group', shared_group_id: 'g1', omschrijving: 'Volkoren', omschrijving_gedeeld_met: 'g1',
      }),
    );
    const tekst = rijen()[0]!.textContent ?? '';
    expect(tekst).toContain(t('lijst.deel_aan', { groep: 'Zondagclub' }));
    expect(tekst).toContain(t('lijst.omschrijving_zichtbaar', { groep: 'Zondagclub' }));
  });
});

describe('Overal To-do (K46 A)', () => {
  const VAN_TODO = /^(lijst|todo[a-z]*)\.|^bevestiging\.todo|^groepstaken\.leeg_team_tekst$/;
  const fout = (catalogus: Record<string, string>, woord: RegExp) =>
    Object.entries(catalogus).filter(([k, v]) => VAN_TODO.test(k) && woord.test(v)).map(([k]) => k);

  it('geen To-do-tekst noemt het scherm een lijst', () => {
    expect(Object.keys(nl).filter((k) => VAN_TODO.test(k)).length).toBeGreaterThan(40);
    expect(fout(nl, /\blijst\b/i)).toEqual([]);
    expect(fout(en, /\blist\b/i)).toEqual([]);
  });
});
