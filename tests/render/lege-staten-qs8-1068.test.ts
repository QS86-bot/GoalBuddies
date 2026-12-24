// @vitest-environment jsdom
/**
 * Een lege staat wijst een weg, en de uitweg staat er stil onder — QS8-1068, K05.
 *
 * Echt zijn de schermen Doelen en Groep, `KaartenLijst`, `EmptyState` en `heeftActiefDoel()`; alleen de netwerkgrens is
 * vervangen.
 */
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../src/shared/i18n';
import { renderScherm, router, ruimAllesOp } from './scherm';

vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const net = vi.hoisted(() => ({
  actief: { data: [] as unknown[] | null, error: null as unknown },
  vragen: [] as unknown[][],
  doelen: [] as unknown[],
  doelenFout: false,
  groepen: [] as unknown[],
}));

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    from: (tabel: string) => {
      const stappen: unknown[] = [tabel];
      const keten = {
        select: (k: string) => (stappen.push(['select', k]), keten),
        eq: (k: string, w: unknown) => (stappen.push(['eq', k, w]), keten),
        limit: (n: number) => {
          stappen.push(['limit', n]);
          net.vragen.push(stappen);
          return Promise.resolve(net.actief);
        },
      };
      return keten;
    },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<object>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: { week_start_day: 1, tz: 'Europe/Amsterdam' } }),
}));
vi.mock('@/modules/goals', async (echt) => ({
  ...(await echt<object>()),
  fetchDoelen: async () => {
    if (net.doelenFout) throw new Error('stuk');
    return { rijen: net.doelen, totaal: net.doelen.length, meer: false };
  },
  fetchRisicos: async () => new Map(),
}));
vi.mock('@/modules/completions', async (echt) => ({
  ...(await echt<object>()),
  useTeBeoordelen: () => ({ aantal: 0, mislukt: false }),
}));
vi.mock('@/schermen/belofte', () => ({ Belofteverwijzing: () => null, verwijzingsdoel: () => null }));
// GroepUitlegKaart (T2, QS8-1063) staat ook op dit scherm; hij heeft geen knop voor aanmaken of de link, en telt hier niet mee.
vi.mock('@/schermen/groep', () => ({
  laadGroepenlijst: async () => ({ groepen: net.groepen, secties: [] }),
  GroepUitlegKaart: () => null,
}));
vi.mock('@/schermen/klassementen', () => ({ AlleKlassementenKnop: () => null }));

const { default: Doelen } = await import('../../app/(tabs)/doelen');
const { default: GroepTab } = await import('../../app/(tabs)/groep');
const { KaartenLijst } = await import('../../src/schermen/vandaag/delen');
const { EmptyState } = await import('../../src/shared/ui/EmptyState');

beforeEach(() => {
  net.actief = { data: [], error: null };
  net.vragen = [];
  net.doelen = [];
  net.doelenFout = false;
  net.groepen = [];
});
afterEach(() => ruimAllesOp());

const DOEL = {
  id: 'd1', title: 'Halve marathon', status: 'active', category: 'gezondheid', target_date: null,
  mijlpalen_totaal: 0, mijlpalen_gehaald: 0, voortgang: { totaal: 0, gehaald: 0 }, punten_totaal: 0, punten_plafond: 0,
};
const hoeVaak = (knoppen: readonly string[], naam: string) => knoppen.filter((k) => k === naam).length;

describe('EmptyState in de grote vorm', () => {
  const hoofd = vi.fn();
  const stil = vi.fn();
  const toon = (metStil: boolean) =>
    renderScherm(() =>
      h(EmptyState, {
        symbool: 'doelen',
        title: 'T',
        body: 'B',
        action: { label: 'Hoofd', onPress: hoofd },
        stilleActie: metStil ? { label: 'Stil', onPress: stil } : undefined,
      }),
    );

  it('toont beide knoppen, en elke knop doet zijn eigen ding', async () => {
    const scherm = await toon(true);
    expect(scherm.knoppen()).toEqual(['Hoofd', 'Stil']);
    await scherm.klik('Stil');
    expect(stil).toHaveBeenCalledTimes(1);
    expect(hoofd).not.toHaveBeenCalled();
    await scherm.klik('Hoofd');
    expect(hoofd).toHaveBeenCalledTimes(1);
  });

  it('zonder stille actie is er alleen de hoofdknop', async () => {
    expect((await toon(false)).knoppen()).toEqual(['Hoofd']);
  });
});

describe('Doelen', () => {
  const COACH = 'Maak een doel met de Doelcoach';
  const ZELF = 'Liever zelf invullen';

  it('leeg: de Doelcoach is de weg en zelf invullen staat er een keer, eronder', async () => {
    const scherm = await renderScherm(Doelen);
    const knoppen = scherm.knoppen();
    expect(hoeVaak(knoppen, COACH)).toBe(1);
    expect(hoeVaak(knoppen, ZELF)).toBe(1);
    expect(knoppen.indexOf(COACH)).toBeLessThan(knoppen.indexOf(ZELF));

    await scherm.klik(COACH);
    expect(router.push).toHaveBeenLastCalledWith('/doel/plan');
    await scherm.klik(ZELF);
    expect(router.push).toHaveBeenLastCalledWith('/doel/nieuw');
  });

  it('gevuld: de knop "zelf invullen" staat boven de lijst', async () => {
    net.doelen = [DOEL];
    const scherm = await renderScherm(Doelen);
    expect(scherm.tekst()).toContain('Halve marathon');
    expect(scherm.knoppen()).not.toContain(COACH);
    expect(hoeVaak(scherm.knoppen(), ZELF)).toBe(1);
    await scherm.klik(ZELF);
    expect(router.push).toHaveBeenLastCalledWith('/doel/nieuw');
  });

  it('laden mislukt: de uitweg zelf invullen blijft staan', async () => {
    net.doelenFout = true;
    const scherm = await renderScherm(Doelen);
    expect(scherm.tekst()).toContain(t('laden.kop_mislukt'));
    expect(hoeVaak(scherm.knoppen(), ZELF)).toBe(1);
  });
});

describe('Groep', () => {
  const LINK = 'Ik heb een uitnodigingslink';
  const CODE = 'Ik heb een uitnodiging';

  it('leeg: aanmaken als hoofdknop, de link als stille knop, en die weg staat er niet dubbel', async () => {
    const scherm = await renderScherm(GroepTab);
    const knoppen = scherm.knoppen();
    expect(hoeVaak(knoppen, 'Groep aanmaken')).toBe(1);
    expect(hoeVaak(knoppen, LINK)).toBe(1);
    expect(knoppen).not.toContain(CODE);
    expect(knoppen.indexOf('Groep aanmaken')).toBeLessThan(knoppen.indexOf(LINK));

    await scherm.klik(LINK);
    expect(router.push).toHaveBeenLastCalledWith('/groep/deelnemen');
    await scherm.klik('Groep aanmaken');
    expect(router.push).toHaveBeenLastCalledWith('/groep/nieuw');
  });

  it('met een groep staat de weg naar binnen onder de lijst', async () => {
    net.groepen = [{ id: 'g1', name: 'Lopers', huddle_day: 1, tz: 'Europe/Amsterdam', zichtbaarheid: 'beschermd' }];
    const scherm = await renderScherm(GroepTab);
    expect(scherm.knoppen()).not.toContain(LINK);
    await scherm.klik(CODE);
    expect(router.push).toHaveBeenLastCalledWith('/groep/deelnemen');
  });
});

describe('Vandaag: zonder een enkel doel is de stap een doel', () => {
  const lijst = () =>
    renderScherm(() =>
      h(KaartenLijst, { v: { loading: false, error: null, weekdoelen: [], herlaad: () => undefined } as never }),
    );

  it('geen actief doel: een knop naar de Doelcoach en stil zelf invullen', async () => {
    const scherm = await lijst();
    expect(scherm.tekst()).toContain('Begin met één doel');
    expect(scherm.tekst()).not.toContain('Nog geen weekdoelen');
    expect(scherm.knoppen()).toEqual(['Mijn eerste doel maken', 'Liever zelf invullen']);
    await scherm.klik('Mijn eerste doel maken');
    expect(router.push).toHaveBeenLastCalledWith('/doel/plan');
    await scherm.klik('Liever zelf invullen');
    expect(router.push).toHaveBeenLastCalledWith('/doel/nieuw');
  });

  it('vraagt alleen naar eigen actieve doelen, en hoogstens een rij', async () => {
    await lijst();
    expect(net.vragen).toEqual([['goals', ['select', 'id'], ['eq', 'owner_id', 'ik'], ['eq', 'status', 'active'], ['limit', 1]]]);
  });

  it('met een actief doel: de gewone uitleg over weekdoelen', async () => {
    net.actief = { data: [{ id: 'd1' }], error: null };
    const scherm = await lijst();
    expect(scherm.tekst()).toContain('Nog geen weekdoelen');
    expect(scherm.tekst()).not.toContain('Begin met één doel');
    expect(scherm.knoppen()).toEqual([]);
  });

  it('bij een leesfout wordt niet beweerd dat je geen doel hebt', async () => {
    net.actief = { data: null, error: { message: 'stuk' } };
    const scherm = await lijst();
    expect(scherm.tekst()).toContain('Nog geen weekdoelen');
    expect(scherm.tekst()).not.toContain('Begin met één doel');
  });
});
