// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De naad van QS8-898: **Lijst en Meldingen tonen hun items als `Regel`, en alles wat bij een item hoort staat in
 * de tekstkolom.** Dat is de belofte, niet het bestand waar een regel vandaag toevallig staat: verhuist
 * `TaakRegel` naar een eigen bestand dan blijft deze test kloppen, en bouwt iemand weer een eigen `<Card>` per
 * item dan wordt hij rood.
 *
 * Alleen de netwerkgrens is vervangen; de regel, de lijst en de knoppen zijn de echte.
 *
 * IJKING — met de hand, 14-12-2026:
 *   A  `TaakRegel` terug naar `<Card><Body>{taak.body}</Body>…</Card>` → 'elke taak is een regel' rood,
 *      en niet de bronscan (`geen-eigen-inspringing.test.ts` blijft groen: die ziet geen `paddingLeft`)
 *   B  de `Sluitknoppen` uit `children` naar buiten `Regel` → 'beide uitkomstknoppen staan in de tekstkolom' rood
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const TAKEN = [
  { id: 'a', body: 'Brood halen', done_at: null, order_index: 1, created_at: '2026-12-01T10:00:00Z', visibility: 'private', shared_group_id: null, afhandeldatum: null, omschrijving: null, omschrijving_gedeeld_met: null, foto_id: null },
  { id: 'b', body: 'Tandarts bellen', done_at: null, order_index: 2, created_at: '2026-12-01T10:00:00Z', visibility: 'private', shared_group_id: null, afhandeldatum: null, omschrijving: null, omschrijving_gedeeld_met: null, foto_id: null },
  { id: 'c', body: 'Fiets repareren', done_at: '2026-12-02T10:00:00Z', order_index: 3, created_at: '2026-12-01T10:00:00Z', visibility: 'private', shared_group_id: null, afhandeldatum: null, omschrijving: null, omschrijving_gedeeld_met: null, foto_id: null },
];

const MELDINGEN: Record<string, unknown>[] = ['m1', 'm2'].map((id, i) => ({
  id,
  onderwerp_naam: `Persoon ${i + 1}`,
  groepsnaam: 'Hardlopers',
  reden: 'spam',
  toelichting: null,
  bericht_kopie: null,
  created_at: '2026-12-10T10:00:00Z',
  via_escalatie: false,
  meldingen_over_onderwerp: 1,
}));

vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam' } }),
}));
vi.mock('@/modules/buddies', () => ({
  fetchMijnGroepen: async () => [],
  enigeOfGekozen: () => undefined,
  fetchOpenstaandeMeldingen: async () => MELDINGEN,
  handelMeldingAf: async () => ({ ok: true }),
  meldredenLabels: () => ({ spam: 'Spam' }),
  // QS8-1089: de naam boven een melding komt uit de module; hier is niemand vertrokken.
  onderwerpNaam: (m: { onderwerp_naam: string | null }) => m.onderwerp_naam ?? '',
}));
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
  verwijderTaak: async () => ({ ok: true }),
  verzetTaak: async () => ({ ok: true }),
  zetAfgevinkt: async () => ({ ok: true }),
  zetTekst: async () => ({ ok: true }),
}));

const ids = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];

beforeEach(() => vi.resetModules());
afterEach(() => ruimAllesOp());

describe('De Lijst', () => {
  it('toont elke taak als regel, en het afvinken is het vinkje links en geen knop meer', async () => {
    const { default: Scherm } = await import('../../app/(tabs)/lijst');
    const scherm = await renderScherm(Scherm);

    expect(ids('regel-rij')).toHaveLength(TAKEN.length);
    for (const taak of TAKEN) {
      const kolom = ids('regel-tekst').find((k) => k.textContent?.includes(taak.body));
      expect(kolom, taak.body).toBeDefined();
    }

    const vinkjes = [...document.querySelectorAll('[role="checkbox"]')];
    expect(vinkjes.map((v) => v.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true']);
    // Het afvinken is het vinkje en niet meer een knop in de rij eronder: er is geen knop die een taak afvinkt.
    expect(scherm.knoppen().filter((k) => /vink/i.test(k))).toEqual([]);
  });

  it('zet het vinkje links van de tekst, niet erin', async () => {
    const { default: Scherm } = await import('../../app/(tabs)/lijst');
    await renderScherm(Scherm);
    const rij = ids('regel-rij')[0]!;
    expect(rij.firstElementChild?.getAttribute('data-testid')).toBe('regel-vak');
    expect(rij.firstElementChild?.querySelector('[role="checkbox"]')).not.toBeNull();
    expect(ids('regel-tekst')[0]!.querySelector('[role="checkbox"]')).toBeNull();
  });
});

describe('Meldingen', () => {
  it('toont elke melding als regel, en beide uitkomstknoppen staan in de tekstkolom', async () => {
    const { default: Scherm } = await import('../../app/meldingen');
    await renderScherm(Scherm);

    expect(ids('regel-rij')).toHaveLength(MELDINGEN.length);
    for (const kolom of ids('regel-tekst')) {
      expect(kolom.textContent).toContain('Hardlopers');
      expect(kolom.querySelectorAll('[role="button"]').length).toBeGreaterThanOrEqual(2);
    }
  });

  // QS8-948: de platformbeheerder leest waaróm hij hem ziet, en bij een afspraak is dat niet "over een beheerder".
  it('zegt bij een doorgestuurde melding over een afspraak dat niemand anders hem kan beoordelen', async () => {
    const { t } = await import('@/shared/i18n');
    const eerder = MELDINGEN.map((m) => ({ ...m }));
    Object.assign(MELDINGEN[0]!, { via_escalatie: true, soort: 'uitdaging' });
    Object.assign(MELDINGEN[1]!, { via_escalatie: true, soort: 'lid' });
    const { default: Scherm } = await import('../../app/meldingen');
    await renderScherm(Scherm);
    const [afspraak, lid] = ids('regel-tekst');
    expect(afspraak!.textContent).toContain(t('meldingen.escalatie_afspraak'));
    expect(afspraak!.textContent).not.toContain(t('meldingen.escalatie'));
    expect(lid!.textContent).toContain(t('meldingen.escalatie'));
    MELDINGEN.splice(0, MELDINGEN.length, ...eerder);
  });
});
