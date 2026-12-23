// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { nl } from '@/shared/i18n/nl';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Wat je ziet bij een gehaalde mijlpaal — QS8-919, besluiten V1 t/m V4.
 *
 * ⚠️ Alleen de databaseclient is nagebootst en niet `zetMijlpaalStatus()`: de
 *    belofte is dat een weigering van 0388 als uitleg op het scherm komt, en die
 *    vertaling zit in de laag ertussen.
 *
 * IJKING — met de hand, 22-12-2026, één mutatie per grendel:
 *   A  de knop altijd tonen bij `done` -> 'na 24 uur', 'afgerond doel' en 'loopt het venster af' rood
 *   B  `!aandeel` uit `useMeldtInGroep` -> 'bij een aandeel niet' rood
 *   B2 op de soort groep beslissen (`organization_id`) -> 'een gewoon doel in een teamgroep' rood
 *   B3 `isAandeel()` geeft `true` bij een fout -> 'is niet te lezen' rood
 *   C  de vertaling van 23514 weg -> 'loopt het venster af' rood
 *   D  niet verversen na een weigering -> 'loopt het venster af' rood
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const uurGeleden = (n: number) => new Date(Date.now() - n * 36e5).toISOString();
const rij = (velden: object) => ({
  id: 'm-1', title: 'Inschrijven', description: null, status: 'done', order_index: 1, target_date: null, ...velden,
});

let rijen: object[] = [];
let fout: { code: string; message: string } | null = null;
let aandelen: object[] | null = [];
const gezet = vi.fn();
const gemeld = vi.fn();

vi.mock('@/lib/observability', () => ({ reportError: (...a: unknown[]) => gemeld(...a) }));
vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    from: (tabel: string) => ({
      // Alleen `team_goal_shares` wordt langs hier gelezen; `null` staat voor een storing.
      select: () => ({
        eq: () => ({
          limit: async () => {
            expect(tabel).toBe('team_goal_shares');
            return aandelen ? { data: aandelen, error: null } : { data: null, error: { code: '08006', message: 'weg' } };
          },
        }),
      }),
      update: (waarden: object) => ({
        eq: async () => {
          gezet(waarden);
          return { error: fout };
        },
      }),
    }),
  }),
}));
vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
  useSession: () => ({ userId: 'u-1' }),
}));
vi.mock('@/modules/goals', async (orig) => ({ ...(await orig<object>()), fetchMijlpalen: async () => rijen }));

const knop = () =>
  // Sinds QS8-1000 is dit een symboolknop: de tekst is dan zijn naam (aria-label) en niet zijn inhoud.
  [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
    (k) => k.textContent === nl['mijlpalenblok.toch_niet'] || k.getAttribute('aria-label') === nl['mijlpalenblok.toch_niet'],
  );
const wacht = () => new Promise((r) => setTimeout(r, 0));
const tekst = () => document.body.textContent ?? '';

const DOEL = '00000000-0000-4000-8000-000000000919';
const groep = (organization_id: string | null) => ({ group_id: 'gr-1', name: 'Groep', zichtbaarheid: 'beschermd', organization_id });

async function toon({ status = 'active', groepen = [] as object[] } = {}) {
  const { Mijlpalen } = await import('../../app/doel/[id]');
  const doel = { id: DOEL, owner_id: 'u-1', title: 'Doel', target_date: '2027-04-15', status };
  await renderScherm(() =>
    createElement(Mijlpalen, { doel: doel as never, groepen: groepen as never, onKlaar: () => {}, onCoach: () => {} }),
  );
  await wacht();
}

beforeEach(() => {
  vi.resetModules();
  gezet.mockClear();
  gemeld.mockClear();
  fout = null;
  aandelen = [];
});
afterEach(() => ruimAllesOp());

describe('Een gehaalde mijlpaal terugzetten (QS8-919)', () => {
  it('binnen 24 uur staat de knop er met uitleg, en één tik zet terug', async () => {
    rijen = [rij({ completed_at: uurGeleden(1) })];
    await toon();
    expect(tekst()).toContain(nl['mijlpaal.terug_kan']);
    expect(tekst(), 'zonder groep is er geen bericht').not.toContain('Het bericht in je groep');
    knop()!.click();
    await wacht();
    expect(gezet).toHaveBeenCalledWith({ status: 'todo' });
  });

  it('met een groep staat erbij dat het bericht blijft', async () => {
    rijen = [rij({ completed_at: uurGeleden(1) })];
    await toon({ groepen: [groep(null)] });
    expect(tekst()).toContain(nl['mijlpaal.terug_kan_groep']);
  });

  it('een gewoon doel in een teamgroep krijgt die zin ook, want daar staat het bericht', async () => {
    rijen = [rij({ completed_at: uurGeleden(1) })];
    await toon({ groepen: [groep('org-1')] });
    expect(tekst()).toContain(nl['mijlpaal.terug_kan_groep']);
  });

  it.each([['team', 'org-1'], ['eigen', null]])(
    'bij een aandeel niet, in een %sgroep, want daarover plaatst de database geen bericht',
    async (_soort, organisatie) => {
      rijen = [rij({ completed_at: uurGeleden(1) })];
      aandelen = [{ goal_id: DOEL }];
      await toon({ groepen: [groep(organisatie)] });
      await vi.waitFor(() => expect(tekst()).not.toContain('Het bericht in je groep'));
      expect(tekst()).toContain(nl['mijlpaal.terug_kan']);
    },
  );

  it('is niet te lezen of het een aandeel is, dan verzwijgt het scherm het bericht niet', async () => {
    rijen = [rij({ completed_at: uurGeleden(1) })];
    aandelen = null;
    await toon({ groepen: [groep(null)] });
    await vi.waitFor(() => expect(gemeld).toHaveBeenCalled());
    expect(tekst()).toContain(nl['mijlpaal.terug_kan_groep']);
  });

  it('na 24 uur is de knop weg en staat er waarom', async () => {
    rijen = [rij({ completed_at: uurGeleden(25) })];
    await toon();
    expect(knop()).toBeUndefined();
    expect(tekst()).toContain(nl['mijlpaal.terug_verlopen']);
  });

  it('onder een afgerond doel is de knop weg, ook meteen na het afvinken', async () => {
    rijen = [rij({ completed_at: uurGeleden(1) })];
    await toon({ status: 'completed' });
    expect(knop()).toBeUndefined();
    expect(tekst()).toContain(nl['mijlpaal.terug_doel_afgerond']);
  });

  it('bij een open mijlpaal staat er niets over terugzetten', async () => {
    rijen = [rij({ status: 'todo', completed_at: null })];
    await toon();
    expect(tekst()).not.toContain('Terugzetten');
  });

  it('loopt het venster af met het scherm open, dan zegt de weigering waarom en verdwijnt de knop', async () => {
    rijen = [rij({ completed_at: uurGeleden(23) })];
    await toon();
    fout = { code: '23514', message: 'Een gehaalde mijlpaal kan tot 24 uur na het afvinken terug naar open' };
    rijen = [rij({ completed_at: uurGeleden(25) })];
    knop()!.click();
    await vi.waitFor(() => expect(knop(), 'de lijst hoort te verversen').toBeUndefined());
    expect(gezet).toHaveBeenCalledTimes(1);
    // Eén keer als uitleg bij de mijlpaal, één keer als antwoord op de tik.
    expect(tekst().split(nl['mijlpaal.terug_verlopen'])).toHaveLength(3);
    expect(tekst()).not.toContain(nl['mijlpaal.status_mislukt']);
    expect(gemeld, 'een verwachte weigering is geen storing').not.toHaveBeenCalled();
  });

  it('een echte storing blijft een storing', async () => {
    rijen = [rij({ completed_at: uurGeleden(1) })];
    await toon();
    fout = { code: '08006', message: 'connection failure' };
    knop()!.click();
    await wacht();
    expect(tekst()).toContain(nl['mijlpaal.status_mislukt']);
    expect(gemeld).toHaveBeenCalled();
  });
});
