// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../src/shared/i18n';
import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De belofte van QS8-911: **de vier acties onder een To-do-regel zijn symbolen, en een symbool blijft bedienbaar.**
 * Niet "er staat een pictogram in `lijst.tsx`", maar wat de gebruiker en een schermlezer krijgen: een knop met de
 * tekst uit de catalogus als naam en tooltip, en geen zichtbare tekst meer in de regel.
 *
 * Alleen de netwerkgrens is vervangen. `react-native-svg` (de lijnset, QS8-1064) is in `scherm.ts` een lege mock, dus de glyph zelf
 * is hier niet te zien; de naad (Lijst gebruikt `Pictogramknop`) toetst daarom de bron, zoals
 * `tests/beloftes/tekstinvoer.test.ts` dat voor `Field` doet.
 *
 * IJKING — met de hand, 14-12-2026:
 *   A  `accessibilityLabel` uit `Pictogramknop` weghalen → 'elke knop heeft de naam uit de catalogus' rood (en 3 andere die op de naam zoeken)
 *   B  in `Regelknoppen` één `<Pictogramknop>` terug naar `<Button>{t('lijst.omhoog')}</Button>` →
 *      'er staat geen zichtbare tekst meer in de regel' rood én 'Regelknoppen bouwt vier Pictogramknop' rood
 *   C  de `useEffect` met `setAttribute('title', …)` weghalen → 'de tooltip is dezelfde tekst' rood
 *
 * ⚠️ **Bewust aangepast door QS8-1062 (K44 A, besluit van Quinten):** de acties staan niet meer los onder de regel
 *    maar in het menu van de meer-knop, en daar draagt elke knop zijn woord. De naam, de tooltip, de randen en de
 *    bevestiging blijven. Dat een dichte rij alleen vinkje en Meer heeft, staat in `lijst-meer-menu-qs8-1062.test.ts`.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const TAKEN = [
  { id: 'a', body: 'Brood halen', done_at: null, order_index: 1, created_at: '2026-12-01T10:00:00Z', visibility: 'private', shared_group_id: null, afhandeldatum: null, omschrijving: null, omschrijving_gedeeld_met: null, foto_id: null },
  { id: 'b', body: 'Tandarts bellen', done_at: null, order_index: 2, created_at: '2026-12-01T10:00:00Z', visibility: 'private', shared_group_id: null, afhandeldatum: null, omschrijving: null, omschrijving_gedeeld_met: null, foto_id: null },
];

vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam' } }),
}));
vi.mock('@/modules/buddies', () => ({
  fetchMijnGroepen: async () => [],
  enigeOfGekozen: () => undefined,
}));
const verzetTaak = vi.fn(async () => ({ ok: true }));
const verwijderTaak = vi.fn(async () => ({ ok: true }));
// De fotokiezer laadt expo-image-picker, en dat bestaat alleen in een app of browser.
vi.mock('@/shared/kiezers', () => ({ kiesFoto: async () => ({ soort: 'afgebroken' }) }));
vi.mock('@/modules/todos', async () => ({
  // De pure functies zijn de echte: alleen de netwerkgrens is vervangen.
  ...(await vi.importActual('../../src/modules/todos/volgorde')),
  ...(await vi.importActual('../../src/modules/todos/afhandellabel')),
  TAAK_OMSCHRIJVING_MAX: 2000,
  fetchGeslotenGroepen: async () => [],
  TAAK_MAX: 200,
  fetchTaken: async () => ({ rijen: TAKEN, totaal: TAKEN.length, meer: false }),
  fetchTodofotos: async () => [],
  maakTaak: async () => ({ ok: true }),
  deelTaak: async () => ({ ok: true }),
  verwijderTaak: (...a: unknown[]) => (verwijderTaak as (...x: unknown[]) => unknown)(...a),
  verzetTaak: (...a: unknown[]) => (verzetTaak as (...x: unknown[]) => unknown)(...a),
  zetAfgevinkt: async () => ({ ok: true }),
  zetTekst: async () => ({ ok: true }),
}));

// De labels dragen aanhalingstekens rond de titel, dus geen attribuutselector maar een zoekslag.
const knopMet = (el: ParentNode, naam: string) =>
  [...el.querySelectorAll<HTMLElement>('[role="button"]')].find((k) => k.getAttribute('aria-label') === naam) ?? null;
const ids = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
// Sinds QS8-912 noemt elk label de taak, zodat een schermlezer zegt welke (de `lijst.*_label`-sleutels).
const namenVan = (titel: string) => ({
  omhoog: `Zet "${titel}" omhoog in je to-do`,
  omlaag: `Zet "${titel}" omlaag in je to-do`,
  hernoemen: `Tekst van "${titel}" wijzigen`,
  verwijderen: `"${titel}" verwijderen`,
});
const NAMEN = Object.values(namenVan('Brood halen'));
const woorden = () => [t('lijst.omhoog'), t('lijst.omlaag'), t('lijst.hernoemen'), t('knop.verwijderen')];

beforeEach(() => {
  vi.resetModules();
  verzetTaak.mockClear();
  verwijderTaak.mockClear();
});
afterEach(() => ruimAllesOp());

async function toonLijst() {
  const { default: Scherm } = await import('../../app/(tabs)/lijst');
  await renderScherm(Scherm);
  // Van elke rij het menu open: daar staan de acties sinds QS8-1062.
  for (const titel of TAKEN.map((taak) => taak.body)) knopMet(document, t('lijst.meer_label', { titel }))!.click();
  await new Promise((r) => setTimeout(r, 0));
  return ids('regel-tekst')[0]!;
}

describe('De acties onder een To-do-regel', () => {
  it('elke knop heeft de naam uit de catalogus', async () => {
    const kolom = await toonLijst();
    const namen = [...kolom.querySelectorAll('[role="button"]')].map((k) => k.getAttribute('aria-label'));
    for (const naam of NAMEN) expect(namen, naam).toContain(naam);
  });

  // QS8-1062 (K44 A) vervangt voor dit menu keuze 11 van QS8-1000: elke actie staat er met zijn woord.
  it('elke knop in het menu draagt zijn eigen woord, en de naam bevat dat woord', async () => {
    const kolom = await toonLijst();
    NAMEN.forEach((naam, i) => {
      const woord = woorden()[i]!;
      expect(knopMet(kolom, naam)!.textContent, naam).toBe(woord);
      expect(naam.toLowerCase(), naam).toContain(woord.toLowerCase());
    });
  });

  it('de tooltip is dezelfde tekst als het label', async () => {
    const kolom = await toonLijst();
    for (const naam of NAMEN) {
      const knop = knopMet(kolom, naam);
      expect(knop?.getAttribute('title'), naam).toBe(naam);
    }
  });

  it('de bovenste taak kan niet omhoog, de onderste niet omlaag, en een druk op een uitgeschakelde knop doet niets', async () => {
    await toonLijst();
    const [eerste, laatste] = ids('regel-tekst');
    const knop = (k: HTMLElement | undefined, naam: string) =>
      knopMet(k!, naam)!;
    const eerst = namenVan('Brood halen');
    const laatst = namenVan('Tandarts bellen');
    expect(knop(eerste, eerst.omhoog).getAttribute('aria-disabled')).toBe('true');
    expect(knop(eerste, eerst.omlaag).getAttribute('aria-disabled')).not.toBe('true');
    expect(knop(laatste, laatst.omlaag).getAttribute('aria-disabled')).toBe('true');
    expect(knop(laatste, laatst.omhoog).getAttribute('aria-disabled')).not.toBe('true');
    knop(eerste, eerst.omhoog).click();
    knop(laatste, laatst.omlaag).click();
    await new Promise((r) => setTimeout(r, 0));
    expect(verzetTaak).not.toHaveBeenCalled();
  });

  it('verwijderen vraagt nog steeds eerst om bevestiging en verwijdert niet bij de eerste druk', async () => {
    const kolom = await toonLijst();
    knopMet(kolom, namenVan('Brood halen').verwijderen)!.click();
    await new Promise((r) => setTimeout(r, 0));
    const nu = ids('regel-tekst')[0]!;
    expect(knopMet(nu, namenVan('Brood halen').omhoog)).toBeNull();
    expect(nu.querySelectorAll('[role="button"]').length).toBeGreaterThanOrEqual(2);
    expect(verwijderTaak).not.toHaveBeenCalled();
  });
});

describe('De naad: Lijst gebruikt de gedeelde pictogramknop', () => {
  const bron = readFileSync('app/(tabs)/lijst.tsx', 'utf8');
  const regelknoppen = bron.slice(bron.indexOf('function Regelknoppen'), bron.indexOf('const styles'));

  it('Regelknoppen bouwt vier Pictogramknop en geen Button', () => {
    expect(regelknoppen.match(/<Pictogramknop/g)).toHaveLength(4);
    expect(regelknoppen).not.toMatch(/<Button\b/);
  });

  it('de verwijderknop is de gevaarvariant met de prullenbak, en close is hier niet', () => {
    expect(regelknoppen).toMatch(/glyph="trash-can-outline"\s+variant="gevaar"/);
    expect(regelknoppen).not.toContain('glyph="close"');
  });

  it('Lijst haalt de knop uit de gedeelde bibliotheek en tekent geen eigen icoon', () => {
    expect(bron).toMatch(/Pictogramknop,[\s\S]*} from '@\/shared\/ui'/);
    expect(bron).not.toMatch(/vector-icons|react-native-svg/);
  });
});
