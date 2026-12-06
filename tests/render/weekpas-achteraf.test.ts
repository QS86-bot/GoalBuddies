// @vitest-environment jsdom
import { createElement } from 'react';
import { freezeNow, unfreezeNow } from '@/shared/time';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Het aanbod "weekpas achteraf inzetten" in het weekpasblok van Vandaag — QS8-827.
 *
 * ⚠️ De belofte is de keten van aanbod tot database-aanroep, en niet een eigenschap van een onderdeel: het aanbod
 *    verschijnt alleen bij een open venster, een pas in voorraad en een week die nog niet gered is; een tik zet
 *    nog niets in (er is eerst een bevestiging); en pas de bevestiging roept `zet_weekpas_achteraf_in` aan, precies
 *    één keer, met het doel en de week van het venster. De echte `StandBlok`, `DoelStandKaart`, `Weekpas`,
 *    `WeekpasAchteraf` en datalaag draaien; alleen de netwerkgrens (`@/lib/supabase`) is vervangen.
 *
 * ⚠️ `app/(tabs)/index.tsx` is onder jsdom niet te renderen (zie `tests/render/scherm.ts`); het doorgeven van
 *    `vensters`, `tz`, `onKlaar` en `onOpenDoel` daarin is dus alleen door de typecheck gedekt.
 */

const mocks = vi.hoisted(() => ({
  rpc: undefined as unknown as Mock<(...a: unknown[]) => unknown>,
  vensterLezing: undefined as unknown as Mock<() => unknown>,
}));

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: (naam: string, ...a: unknown[]) => (naam === 'open_weekpasvensters' ? mocks.vensterLezing() : mocks.rpc(naam, ...a)),
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

const STAND = { voorraad: 1, maximum: 2, voltooideCycli: 6, totVolgende: 4, laatstVerbruikt: null as string | null };

function doelStand(goalId: string, weekpas: Partial<typeof STAND> = {}, huidigeReeks = 5) {
  return { goalId, huidigeReeks, besteReeks: 7, punten: 12, weekpas: { ...STAND, ...weekpas } };
}

const TITELS = new Map([
  ['g-1', 'Hardlopen'],
  ['g-2', 'Lezen'],
]);

// Twee verschillende week-starts: het doel en de week gaan samen de RPC in.
const VENSTERS = new Map([
  ['g-1', { cycleStart: '2026-11-30', tot: '2026-12-08T10:00:00.000Z' }],
  ['g-2', { cycleStart: '2026-11-29', tot: '2026-12-08T11:00:00.000Z' }],
]);

const acties = { onKlaar: vi.fn(), onOpenDoel: vi.fn() };

async function toon(opties: {
  standen: ReadonlyMap<string, ReturnType<typeof doelStand>>;
  vensters?: ReadonlyMap<string, { cycleStart: string; tot: string }>;
}) {
  const { StandBlok } = await import('@/schermen/vandaag/StandBlok');
  return renderScherm(() =>
    createElement(StandBlok, {
      standen: opties.standen,
      titels: TITELS,
      afgeslotenCyclus: '2026-11-30',
      loading: false,
      vensters: opties.vensters ?? VENSTERS,
      tz: 'Europe/Amsterdam',
      ...acties,
    }),
  );
}

beforeEach(() => {
  freezeNow(new Date('2026-12-06T12:00:00Z'));
  mocks.rpc = vi.fn().mockResolvedValue({ data: { ok: true }, error: null });
  mocks.vensterLezing = vi.fn().mockResolvedValue({ data: [], error: null });
  acties.onKlaar.mockReset();
  acties.onOpenDoel.mockReset();
});

afterEach(() => {
  unfreezeNow();
  ruimAllesOp();
});

describe('het aanbod in het weekpasblok', () => {
  it('verschijnt bij een open venster en een pas in voorraad, met de reeks en het moment', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });

    expect(scherm.knoppen()).toContain(t('weekpas.achteraf_knop'));
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_reeks_meer', { n: 5 }));
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_twee_routes'));
    expect(scherm.knoppen().indexOf(t('weekpas.achteraf_adempauze_knop'))).toBeGreaterThanOrEqual(0);
    expect(scherm.knoppen().indexOf(t('weekpas.achteraf_adempauze_knop'))).toBeLessThan(
      scherm.knoppen().indexOf(t('weekpas.achteraf_knop')),
    );
    expect(scherm.tekst()).toMatch(/Dit kan nog tot .*2026/);
  });

  it('verschijnt niet zonder venster, zonder pas, of als die week al door een pas gered is', async () => {
    for (const [standen, vensters] of [
      [new Map([['g-1', doelStand('g-1')]]), new Map()],
      [new Map([['g-1', doelStand('g-1', { voorraad: 0 })]]), VENSTERS],
      [new Map([['g-1', doelStand('g-1', { laatstVerbruikt: '2026-11-30' })]]), VENSTERS],
    ] as const) {
      const scherm = await toon({ standen, vensters });
      expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_knop'));
      expect(scherm.tekst()).toContain('Hardlopen');
      ruimAllesOp();
    }
  });

  it('een tik opent de bevestiging en zet nog niets in', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });

    await scherm.klik(t('weekpas.achteraf_knop'));

    expect(scherm.tekst()).toContain(t('weekpas.achteraf_bevestig_titel'));
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_groep_ziet_niets'));
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_na_nul'));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('bevestigen roept de RPC precies één keer aan, voor het doel en de week van dat venster, en laadt dan opnieuw', async () => {
    const scherm = await toon({
      standen: new Map([['g-1', doelStand('g-1')], ['g-2', doelStand('g-2')]]),
    });

    // Het tweede doel heeft een eigen aanbod; de eerste knop hoort bij `Hardlopen` (alfabetisch: eerst Hardlopen).
    await scherm.klik(t('weekpas.achteraf_knop'));
    await scherm.klik(t('weekpas.achteraf_bevestig_knop'));

    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith('zet_weekpas_achteraf_in', {
      p_goal_id: 'g-1',
      p_cycle_start_date: '2026-11-30',
    });
    expect(acties.onKlaar).toHaveBeenCalledTimes(1);
  });

  it('gebruikt bij een ander doel de week-start van díe week', async () => {
    const scherm = await toon({ standen: new Map([['g-2', doelStand('g-2')]]) });

    await scherm.klik(t('weekpas.achteraf_knop'));
    await scherm.klik(t('weekpas.achteraf_bevestig_knop'));

    expect(mocks.rpc).toHaveBeenCalledWith('zet_weekpas_achteraf_in', {
      p_goal_id: 'g-2',
      p_cycle_start_date: '2026-11-29',
    });
  });

  it.each([
    ['geen_weekpas', 'weekpas.achteraf_geen_weekpas'],
    ['buiten_venster', 'weekpas.achteraf_buiten_venster'],
    ['weekbelofte_op_deze_week', 'weekpas.achteraf_weekbelofte'],
    ['keuring_loopt', 'weekpas.achteraf_keuring_loopt'],
    ['al_beschermd', 'weekpas.achteraf_week_al_gedekt'],
    ['niet_gemist', 'weekpas.achteraf_niet_gemist'],
    ['not_owner', 'doel.niet_van_jou'],
  ] as const)('definitieve weigering %s: knop en bevestiging weg, neutrale tekst, en het scherm laadt opnieuw', async (reden, sleutel) => {
    mocks.rpc.mockResolvedValue({ data: { ok: false, reason: reden }, error: null });
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });

    await scherm.klik(t('weekpas.achteraf_knop'));
    await scherm.klik(t('weekpas.achteraf_bevestig_knop'));

    expect(scherm.tekst()).toContain(t(sleutel));
    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_knop'));
    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_bevestig_knop'));
    expect(scherm.tekst()).not.toContain(t('weekpas.achteraf_bevestig_titel'));
    expect(acties.onKlaar).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['een serverfout', { data: null, error: { code: '57014', message: 'timeout' } }],
    ['niet ingelogd', { data: { ok: false, reason: 'not_signed_in' }, error: null }],
  ])('bij %s blijft de bevestiging staan, met de fout, en laadt het scherm niet opnieuw', async (_naam, antwoord) => {
    mocks.rpc.mockResolvedValue(antwoord);
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });

    await scherm.klik(t('weekpas.achteraf_knop'));
    await scherm.klik(t('weekpas.achteraf_bevestig_knop'));

    expect(scherm.tekst()).toContain(t('weekpas.achteraf_bevestig_titel'));
    expect(scherm.knoppen()).toContain(t('weekpas.achteraf_bevestig_knop'));
    expect(acties.onKlaar).not.toHaveBeenCalled();
  });

  it('zet "je groep ziet hier niets van" in de bevestiging zelf', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });

    expect(scherm.tekst()).not.toContain(t('weekpas.achteraf_groep_ziet_niets'));
    await scherm.klik(t('weekpas.achteraf_knop'));
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_groep_ziet_niets'));
  });

  it('toont geen aanbod bij reeks 0', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1', {}, 0)]]) });

    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_knop'));
    expect(scherm.tekst()).not.toContain(t('weekpas.achteraf_adempauze_knop'));
  });

  it('toont geen aanbod als het venster al voorbij is', async () => {
    const scherm = await toon({
      standen: new Map([['g-1', doelStand('g-1')]]),
      vensters: new Map([['g-1', { cycleStart: '2026-11-30', tot: '2026-12-06T11:59:59.000Z' }]]),
    });

    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_knop'));
    expect(scherm.tekst()).toContain('Hardlopen');
  });

  it('annuleren roept geen RPC aan en brengt het aanbod terug', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });

    await scherm.klik(t('weekpas.achteraf_knop'));
    await scherm.klik(t('bevestiging.annuleren'));

    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(scherm.knoppen()).toContain(t('weekpas.achteraf_knop'));
  });

  it('verwijst met een tweede knop naar het doel, waar de adempauze achteraf staat', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });

    await scherm.klik(t('weekpas.achteraf_adempauze_knop'));

    expect(acties.onOpenDoel).toHaveBeenCalledWith('g-1');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe('de lezing van de vensters', () => {
  it('geeft bij een storing een lege lijst, en de rest van het blok rendert gewoon', async () => {
    mocks.vensterLezing.mockResolvedValue({ data: null, error: { code: '42883', message: 'function does not exist' } });
    const { fetchWeekpasVensters } = await import('@/modules/goals');

    const vensters = await fetchWeekpasVensters();
    expect(vensters.size).toBe(0);

    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]), vensters });
    expect(scherm.tekst()).toContain('Hardlopen');
    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_knop'));
  });

  it('tijdens het laden geen aanbod, en de rest van het blok rendert; daarna verschijnt het aanbod', async () => {
    // ⚠️ AC 4 (regel 16): het aanbod is een deel van het bestaande weekpasblok en heeft geen eigen laad- of
    //    foutstand. `useVandaag` leest de vensters met `useAsyncMetTerugval` en een lege terugval; dit is die
    //    keten met de echte hook en de echte terugval `GEEN_VENSTERS`, tot de lezing antwoordt. Breek: zet in
    //    `constanten.ts` een venster voor 'g-1' in `GEEN_VENSTERS`, en "tijdens het laden" toont een knop.
    let antwoord: (w: unknown) => void = () => {};
    mocks.vensterLezing.mockReturnValue(new Promise((r) => (antwoord = r)));
    const { fetchWeekpasVensters } = await import('@/modules/goals');
    const { useAsyncMetTerugval } = await import('@/shared/ui');
    const { StandBlok } = await import('@/schermen/vandaag/StandBlok');
    // De terugval van het scherm zelf, en geen kopie: verandert `useVandaag` hem, dan ziet deze test dat.
    const { GEEN_VENSTERS } = await import('@/schermen/vandaag/constanten');
    const standen = new Map([['g-1', doelStand('g-1')]]);

    function MetLezing() {
      const vensters = useAsyncMetTerugval(() => fetchWeekpasVensters(), GEEN_VENSTERS, []);
      return createElement(StandBlok, {
        standen,
        titels: TITELS,
        afgeslotenCyclus: '2026-11-30',
        loading: false,
        vensters,
        tz: 'Europe/Amsterdam',
        ...acties,
      });
    }
    const scherm = await renderScherm(MetLezing);

    expect(scherm.tekst()).toContain('Hardlopen');
    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_knop'));

    antwoord({
      data: [{ goal_id: 'g-1', cycle_start_date: '2026-11-30', venster_tot: '2026-12-08T10:00:00Z' }],
      error: null,
    });
    await scherm.wacht();
    expect(scherm.knoppen()).toContain(t('weekpas.achteraf_knop'));
  });

  it('houdt per doel één venster, het eerst verlopende', async () => {
    mocks.vensterLezing.mockResolvedValue({
      data: [
        { goal_id: 'g-1', cycle_start_date: '2026-11-30', venster_tot: '2026-12-08T10:00:00Z' },
        { goal_id: 'g-1', cycle_start_date: '2026-12-07', venster_tot: '2026-12-09T10:00:00Z' },
      ],
      error: null,
    });
    const { fetchWeekpasVensters } = await import('@/modules/goals');

    const vensters = await fetchWeekpasVensters();
    expect(vensters.get('g-1')?.cycleStart).toBe('2026-11-30');
  });
});

/**
 * QS8-853 — vóór de uitrol van 0346 bestaat `open_weekpasvensters` niet, en dan hoort Vandaag géén Sentry-event per
 * laadbeurt neer te zetten. Elke andere fout wel: die betekent dat de functie er is en hapert.
 *
 * IJKING (06-12-2026): `rpcOntbreekt()` met de hand op `return false` gezet → precies "meldt een ontbrekende
 * open_weekpasvensters niet" valt om; de twee "meldt wél"-gevallen blijven groen. Met `return fout.code === 'PGRST202'`
 * (zonder de naamtoets) valt precies "meldt een PGRST202 over een andere functie wél" om.
 */
describe('de ontbrekende RPC is geen Sentry-event (QS8-853)', () => {
  const ontbreekt = {
    code: 'PGRST202',
    message: 'Could not find the function public.open_weekpasvensters without parameters in the schema cache',
  };

  async function meldingenNa(fout: { code: string; message: string }) {
    const { reportError } = await import('@/lib/observability');
    vi.mocked(reportError).mockClear();
    mocks.vensterLezing.mockResolvedValue({ data: null, error: fout });
    const { fetchWeekpasVensters } = await import('@/modules/goals');
    const vensters = await fetchWeekpasVensters();
    expect(vensters.size).toBe(0);
    return vi.mocked(reportError).mock.calls.length;
  }

  it('meldt een ontbrekende open_weekpasvensters niet', async () => {
    expect(await meldingenNa(ontbreekt)).toBe(0);
  });

  it('meldt een PGRST202 over een andere functie wél', async () => {
    expect(await meldingenNa({ code: 'PGRST202', message: 'Could not find the function public.iets_anders' })).toBe(1);
  });

  it('meldt een andere fout op open_weekpasvensters wél', async () => {
    expect(await meldingenNa({ code: '42501', message: 'permission denied for function open_weekpasvensters' })).toBe(1);
  });
});
