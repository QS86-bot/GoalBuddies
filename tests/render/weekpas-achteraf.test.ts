// @vitest-environment jsdom
import { createElement } from 'react';
import { freezeNow, toonMoment, unfreezeNow } from '@/shared/time';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { opmaaktaal, t } from '@/shared/i18n';

import { focus, openToelichtingen, renderScherm, ruimAllesOp } from './scherm';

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
 *    `vensters`, `tz`, `onKlaar` en `onAdempauzeAchteraf` daarin is dus alleen door de typecheck gedekt.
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

const acties = { onKlaar: vi.fn(), onAdempauzeAchteraf: vi.fn() };

async function toon(opties: {
  standen: ReadonlyMap<string, ReturnType<typeof doelStand>>;
  vensters?: ReadonlyMap<string, { cycleStart: string; tot: string }>;
  routes?: ReadonlyMap<string, { cycleStart: string; pasTerug: boolean }>;
}) {
  const { StandBlok } = await import('@/schermen/vandaag/StandBlok');
  return renderScherm(() =>
    createElement(StandBlok, {
      standen: opties.standen,
      titels: TITELS,
      afgeslotenCyclus: '2026-11-30',
      loading: false,
      vensters: opties.vensters ?? VENSTERS,
      routes: opties.routes ?? new Map(),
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
  acties.onAdempauzeAchteraf.mockReset();
});

afterEach(() => {
  focus.aan = false;
  unfreezeNow();
  ruimAllesOp();
});

describe('het aanbod in het weekpasblok', () => {
  it('verschijnt bij een open venster en een pas in voorraad, met de reeks en het moment', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });

    expect(scherm.knoppen()).toContain(t('weekpas.achteraf_knop'));
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_reeks_meer', { n: 5 }));
    await openToelichtingen();
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_twee_routes'));
    expect(scherm.knoppen().indexOf(t('weekpas.achteraf_adempauze_knop'))).toBeGreaterThanOrEqual(0);
    expect(scherm.knoppen().indexOf(t('weekpas.achteraf_adempauze_knop'))).toBeLessThan(
      scherm.knoppen().indexOf(t('weekpas.achteraf_knop')),
    );
    expect(scherm.tekst()).toMatch(/Je hebt nog 1 weekpas\. Een weekpas inzetten kan nog tot .*2026/);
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
    // QS8-861: sinds 0353 geeft een adempauze ná de pas die pas terug, dus er staat geen "doe dat dan eerst" meer.
    expect(scherm.tekst()).not.toMatch(/doe dat dan eerst/);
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
    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_adempauze_knop'));
  });

  it('toont geen aanbod als het venster al voorbij is', async () => {
    const scherm = await toon({
      standen: new Map([['g-1', doelStand('g-1')]]),
      vensters: new Map([['g-1', { cycleStart: '2026-11-30', tot: '2026-12-06T11:59:59.000Z' }]]),
      routes: new Map(),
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

  it('verwijst met een tweede knop naar de adempauze achteraf, met de gemiste week erbij (QS8-849)', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });

    await scherm.klik(t('weekpas.achteraf_adempauze_knop'));

    expect(acties.onAdempauzeAchteraf).toHaveBeenCalledWith('g-1', '2026-11-30');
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
        routes: new Map(),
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

/**
 * QS8-850: de tekst noemt de voorraad, de termijn hoort bij de weekpas, een weigering overleeft de herlading, en een
 * terugkeer naar Vandaag laadt opnieuw.
 */
describe('na de milestone-review (QS8-850)', () => {
  it.each([
    [1, 'weekpas.een', {}],
    [2, 'weekpas.meer', { n: 2 }],
    [3, 'weekpas.meer', { n: 3 }],
  ] as const)('noemt een voorraad van %i zoals hij is', async (voorraad, sleutel, params) => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1', { voorraad, maximum: 3 })]]) });

    expect(scherm.tekst()).toContain(t('weekpas.achteraf_reeks_meer', { n: 5 }));
    const moment = toonMoment(VENSTERS.get('g-1')!.tot, 'Europe/Amsterdam', opmaaktaal());
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_tot', { wat: t(sleutel, params), moment }));
  });

  it('de termijn noemt de weekpas, niet de adempauze', () => {
    expect(t('weekpas.achteraf_tot', { moment: 'X' })).toMatch(/weekpas/i);
  });

  it('een definitieve weigering blijft staan als het aanbod na de herlading weg is', async () => {
    mocks.rpc.mockResolvedValue({ data: { ok: false, reason: 'niet_gemist' }, error: null });
    const { StandBlok } = await import('@/schermen/vandaag/StandBlok');
    // Wat de herlading doet: eerst laden, dan staat het venster er niet meer.
    const stand = { vensters: VENSTERS as ReadonlyMap<string, { cycleStart: string; tot: string }>, loading: false };
    const herlaad = vi.fn(() => {
      stand.vensters = new Map();
      stand.loading = true;
    });
    const scherm = await renderScherm(() =>
      createElement(StandBlok, {
        standen: new Map([['g-1', doelStand('g-1')]]),
        titels: TITELS,
        afgeslotenCyclus: '2026-11-30',
        loading: stand.loading,
        vensters: stand.vensters,
        routes: new Map(),
        tz: 'Europe/Amsterdam',
        onKlaar: herlaad,
        onAdempauzeAchteraf: vi.fn(),
      }),
    );

    await scherm.klik(t('weekpas.achteraf_knop'));
    await scherm.klik(t('weekpas.achteraf_bevestig_knop'));
    expect(herlaad).toHaveBeenCalledTimes(1);

    await scherm.herrender();
    stand.loading = false;
    await scherm.herrender();

    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_knop'));
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_niet_gemist'));
  });

  it.each([
    ['geen_weekpas', 'weekpas.achteraf_geen_weekpas', true],
    ['niet_gemist', 'weekpas.achteraf_niet_gemist', false],
  ] as const)(
    'weigering %s: de adempauzeknop staat er alleen als de melding hem belooft, ook na de herlading',
    async (reden, sleutel, metKnop) => {
      mocks.rpc.mockResolvedValue({ data: { ok: false, reason: reden }, error: null });
      const { StandBlok } = await import('@/schermen/vandaag/StandBlok');
      const stand = { vensters: VENSTERS as ReadonlyMap<string, { cycleStart: string; tot: string }> };
      const naarAdempauze = vi.fn();
      const scherm = await renderScherm(() =>
        createElement(StandBlok, {
          standen: new Map([['g-1', doelStand('g-1')]]),
          titels: TITELS,
          afgeslotenCyclus: '2026-11-30',
          loading: false,
          vensters: stand.vensters,
          routes: new Map(),
          tz: 'Europe/Amsterdam',
          onKlaar: () => {
            stand.vensters = new Map();
          },
          onAdempauzeAchteraf: naarAdempauze,
        }),
      );

      await scherm.klik(t('weekpas.achteraf_knop'));
      await scherm.klik(t('weekpas.achteraf_bevestig_knop'));
      const knopMeteen = scherm.knoppen().includes(t('weekpas.achteraf_adempauze_knop'));
      await scherm.herrender();

      expect(scherm.tekst()).toContain(t(sleutel));
      expect(knopMeteen).toBe(metKnop);
      expect(scherm.knoppen().includes(t('weekpas.achteraf_adempauze_knop'))).toBe(metKnop);
      if (metKnop) {
        await scherm.klik(t('weekpas.achteraf_adempauze_knop'));
        expect(naarAdempauze).toHaveBeenCalledWith('g-1', '2026-11-30');
      }
    },
  );

  it('de kopzin noemt beide routes, de adempauze eerst (besluit Quinten 08-12-2026)', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]) });
    const kop = t('weekpas.achteraf_reeks_meer', { n: 5 });

    expect(scherm.tekst()).toContain(kop);
    expect(kop.indexOf('adempauze')).toBeGreaterThanOrEqual(0);
    expect(kop.indexOf('adempauze')).toBeLessThan(kop.indexOf('weekpas'));
  });

  it('Vandaag herlaadt alleen na een vertrek via het aanbod, niet bij elke terugkeer (besluit Quinten 08-12-2026)', async () => {
    // De keten: de knop in `VandaagStandBlok` markeert het vertrek, `useHerlaadNaVertrek` herlaadt bij de volgende
    // focus, en daarna niet nog eens. Breek: laat `VandaagStandBlok` `markeerVertrek()` niet aanroepen, en er komt
    // geen herlading; of laat de hook bij elke focus herladen, en de eerste terugkeer zonder vertrek herlaadt al.
    focus.aan = true;
    const { useHerlaadNaVertrek } = await import('@/schermen/vandaag/herlaad-bij-terugkeer');
    const { VandaagStandBlok } = await import('@/schermen/vandaag/StandBlok');
    const herlaad = vi.fn();
    const naarAdempauze = vi.fn();
    function Proef() {
      const { focusRonde, markeerVertrek } = useHerlaadNaVertrek(herlaad);
      const v = {
        standen: new Map([['g-1', doelStand('g-1')]]),
        doeltitels: TITELS,
        geslotenStart: '2026-11-30',
        loading: false,
        vensters: VENSTERS,
        adempauzeRoutes: new Map(),
        klok: { tz: 'Europe/Amsterdam', weekStartDay: 1 },
        herlaad,
        focusRonde,
        markeerVertrek,
      };
      return createElement(VandaagStandBlok, { v: v as never, onAdempauzeAchteraf: naarAdempauze });
    }
    const scherm = await renderScherm(Proef);

    await focus.opnieuw();
    expect(herlaad).not.toHaveBeenCalled();

    await scherm.klik(t('weekpas.achteraf_adempauze_knop'));
    expect(naarAdempauze).toHaveBeenCalledWith('g-1', '2026-11-30');
    await focus.opnieuw();
    expect(herlaad).toHaveBeenCalledTimes(1);

    await focus.opnieuw();
    expect(herlaad).toHaveBeenCalledTimes(1);
  });

  it('een terugkeer wist een weigering van vóór het vertrek', async () => {
    mocks.rpc.mockResolvedValue({ data: { ok: false, reason: 'niet_gemist' }, error: null });
    const { VandaagStandBlok } = await import('@/schermen/vandaag/StandBlok');
    const v = {
      standen: new Map([['g-1', doelStand('g-1')]]),
      doeltitels: TITELS,
      geslotenStart: '2026-11-30',
      loading: false,
      vensters: VENSTERS,
      adempauzeRoutes: new Map(),
      klok: { tz: 'Europe/Amsterdam', weekStartDay: 1 },
      herlaad: vi.fn(),
      focusRonde: 0,
      markeerVertrek: vi.fn(),
    };
    const scherm = await renderScherm(() =>
      createElement(VandaagStandBlok, { v: v as never, onAdempauzeAchteraf: vi.fn() }),
    );

    await scherm.klik(t('weekpas.achteraf_knop'));
    await scherm.klik(t('weekpas.achteraf_bevestig_knop'));
    v.vensters = new Map();
    await scherm.herrender();
    expect(scherm.tekst()).toContain(t('weekpas.achteraf_niet_gemist'));

    v.focusRonde = 1;
    await scherm.herrender();
    expect(scherm.tekst()).not.toContain(t('weekpas.achteraf_niet_gemist'));
  });
});

/**
 * De route naar een adempauze achteraf, los van het aanbod — QS8-874.
 *
 * ⚠️ De belofte is dat er op Vandaag een route naar het ingevulde formulier staat zolang `open_adempauzeroutes()` hem
 *    teruggeeft, óók zonder aanbod (verlopen venster, automatische pas, geen voorraad), en dat er nooit twee
 *    adempauzeknoppen voor één doel staan. Welke week, beslist de database; hier gaat de week ongewijzigd mee.
 */
describe('de route naar een adempauze achteraf (QS8-874)', () => {
  const ROUTE_ZONDER_PAS = new Map([['g-1', { cycleStart: '2026-11-30', pasTerug: false }]]);
  const ROUTE_MET_PAS = new Map([['g-1', { cycleStart: '2026-11-30', pasTerug: true }]]);

  it('staat er zonder aanbod, en opent het formulier voor die week', async () => {
    const scherm = await toon({
      standen: new Map([['g-1', doelStand('g-1', { voorraad: 0 })]]),
      vensters: new Map(),
      routes: ROUTE_ZONDER_PAS,
    });

    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_knop'));
    expect(scherm.tekst()).toContain(t('adempauze.route'));
    await scherm.klik(t('weekpas.achteraf_adempauze_knop'));
    expect(acties.onAdempauzeAchteraf).toHaveBeenCalledExactlyOnceWith('g-1', '2026-11-30');
  });

  it('noemt de weekpas die terugkomt na een automatische inzet, onder de melding dat hij de reeks redde', async () => {
    const scherm = await toon({
      standen: new Map([['g-1', doelStand('g-1', { laatstVerbruikt: '2026-11-30' })]]),
      routes: ROUTE_MET_PAS,
    });

    expect(scherm.tekst()).toContain(t('weekpas.gered'));
    expect(scherm.tekst()).toContain(t('adempauze.route_pas_terug'));
    expect(scherm.tekst().indexOf(t('weekpas.gered'))).toBeLessThan(scherm.tekst().indexOf(t('adempauze.route_pas_terug')));
  });

  it('staat er ook als het doel nog geen weekpasstand heeft', async () => {
    const scherm = await toon({
      standen: new Map([['g-1', { ...doelStand('g-1'), weekpas: null as never }]]),
      vensters: new Map(),
      routes: ROUTE_ZONDER_PAS,
    });

    expect(scherm.knoppen()).toContain(t('weekpas.achteraf_adempauze_knop'));
  });

  it('komt er niet bij naast het aanbod: één adempauzeknop per doel', async () => {
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]), routes: ROUTE_ZONDER_PAS });

    expect(scherm.knoppen()).toContain(t('weekpas.achteraf_knop'));
    expect(scherm.knoppen().filter((k) => k === t('weekpas.achteraf_adempauze_knop'))).toHaveLength(1);
    expect(scherm.tekst()).not.toContain(t('adempauze.route'));
  });

  it('komt er niet bij naast een weigering die zelf de adempauzeknop draagt', async () => {
    mocks.rpc.mockResolvedValue({ data: { ok: false, reason: 'geen_weekpas' }, error: null });
    const scherm = await toon({ standen: new Map([['g-1', doelStand('g-1')]]), routes: ROUTE_ZONDER_PAS });

    await scherm.klik(t('weekpas.achteraf_knop'));
    await scherm.klik(t('weekpas.achteraf_bevestig_knop'));

    expect(scherm.knoppen().filter((k) => k === t('weekpas.achteraf_adempauze_knop'))).toHaveLength(1);
  });

  it('staat er niet zonder route', async () => {
    const scherm = await toon({
      standen: new Map([['g-1', doelStand('g-1', { voorraad: 0 })]]),
      vensters: new Map(),
    });

    expect(scherm.knoppen()).not.toContain(t('weekpas.achteraf_adempauze_knop'));
    expect(scherm.tekst()).toContain('Hardlopen');
  });
});

describe('routeVoor (QS8-874): wanneer de route erbij komt', () => {
  const ROUTES = new Map([['g-1', { cycleStart: '2026-11-30', pasTerug: true }]]);
  const AANBOD = { tot: '', tz: 'Europe/Amsterdam', reeks: 1, zetIn: vi.fn(), onKlaar: vi.fn(), onOpenDoel: vi.fn() };

  it('alleen zonder aanbod en zonder weigering met eigen adempauzeknop', async () => {
    // Breek: haal een van de twee wachters uit `routeVoor()`, en hier staat er een route naast een tweede knop.
    const { routeVoor } = await import('@/schermen/vandaag/StandBlok');
    const open = vi.fn();

    expect(routeVoor('g-1', ROUTES, AANBOD, null, open)).toBeNull();
    expect(routeVoor('g-1', ROUTES, null, { tekst: 'x', onAdempauze: vi.fn() }, open)).toBeNull();
    expect(routeVoor('g-2', ROUTES, null, null, open)).toBeNull();

    const zonderKnop = routeVoor('g-1', ROUTES, null, { tekst: 'x', onAdempauze: null }, open);
    expect(zonderKnop?.pasTerug).toBe(true);
    zonderKnop?.onOpen();
    expect(open).toHaveBeenCalledExactlyOnceWith('g-1', '2026-11-30');
  });
});
