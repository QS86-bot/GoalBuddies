// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { opmaaktaal, t } from '@/shared/i18n';
import { freezeNow, toonDatum, unfreezeNow } from '@/shared/time';

import { openToelichtingen, renderScherm, routeParams, router, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * "Adempauze achteraf instellen": van de knop op Vandaag tot `plan_adempauze` met de gemiste week — QS8-849.
 *
 * ⚠️ De belofte is de keten en niet een onderdeel. Vóór QS8-849 klopte elk onderdeel: de knop opende het doel, het
 *    formulier plande wat erin stond, en de RPC toetste de week. Alleen kwam de gemiste week nooit in het formulier,
 *    en stond er de datum van vandaag als voorbeeld. Wie die overnam, zette een pauze op de lopende week die niet meer
 *    te annuleren was. Deze test loopt daarom de hele weg: de echte `StandBlok` en `WeekpasAchteraf` op Vandaag, de
 *    route die `app/(tabs)/index.tsx` ervan maakt (`doelMetAdempauze`, zoals daar), en het echte doelscherm
 *    `app/doel/[id].tsx` met het echte formulier, `periodeUitDatums()` en `planAdempauze()`. Alleen de netwerkgrens
 *    (`@/lib/supabase`) en de sessie zijn vervangen.
 *
 * ⚠️ `app/(tabs)/index.tsx` zelf laadt niet onder jsdom (zie `./scherm.ts`). De ene regel daarin die de route bouwt is
 *    door de typecheck gedekt en hier nagebootst met dezelfde functie.
 *
 * ⚠️ Twee week-starts (domeinregel 1): maandag en zondag. De week die de RPC krijgt is die van het venster, ook als
 *    vandaag in een andere week valt.
 */

const mocks = vi.hoisted(() => ({
  rpc: undefined as unknown as Mock<(...a: unknown[]) => unknown>,
  weekStartDay: 1,
  /** Rijen van `week_pass_events` (eigen rijen; RLS zit niet in deze nep-database). */
  passen: [] as { goal_id: string; event: string; cycle_start_date: string }[],
  /** De voorraad die `weekpas_standen` geeft (maximum 2), of `null` voor een storing. */
  voorraad: 0 as number | null,
  /** Laat de volgende lezingen van `weekpas_standen` openstaan, zoals een trage verbinding. */
  standenHangt: false,
  /** De rijen die `breathers` teruggeeft (QS8-873). */
  pauzes: [] as { id: string; goal_id: string; starts_cycle: string; ends_cycle: string; announced_at: string }[],
}));

const DOEL = {
  id: 'g-1',
  owner_id: 'u-1',
  title: 'Hardlopen',
  description: null,
  category: 'health',
  identity_statement: null,
  target_date: '2027-03-01',
  status: 'active',
  milestones_done: 0,
  milestones_total: 0,
  weekly_approved: 0,
  weekly_total: 0,
};

/**
 * `laatst_verbruikt` zoals `weekpas_standen()` hem sinds 0353 geeft: de laatste `spent`-week van dit doel zonder
 * `returned` ervoor. `tests/rls/weekpas-teruggave.test.ts` toetst dat de database dat echt doet.
 */
function laatstVerbruikt(): string | null {
  const terug = new Set(mocks.passen.filter((r) => r.event === 'returned').map((r) => r.cycle_start_date));
  const weken = mocks.passen
    .filter((r) => r.goal_id === 'g-1' && r.event === 'spent' && !terug.has(r.cycle_start_date))
    .map((r) => r.cycle_start_date)
    .sort();
  return weken.at(-1) ?? null;
}

/** Elke tabelquery levert leeg op, behalve het doel zelf; elke RPC gaat langs `mocks.rpc`. */
function keten(tabel: string): unknown {
  const uitkomst =
    tabel === 'goal_dashboard'
      ? { data: DOEL, error: null }
      : tabel === 'breathers'
        ? { data: mocks.pauzes, error: null, count: mocks.pauzes.length }
        : { data: [], error: null, count: 0 };
  const proxy: unknown = new Proxy(() => proxy, {
    get: (_doel, sleutel) => {
      if (sleutel === 'then') return (ok: (w: unknown) => unknown) => Promise.resolve(uitkomst).then(ok);
      // Eén rij of null, zoals PostgREST: een lege lijst als "één rij" gaf het doelscherm een uitstelverzoek zonder datums
      // (QS8-1061: dat viel pas op toen die datums door `toonDatum()` gingen).
      if (sleutel === 'maybeSingle' || sleutel === 'single') {
        return () => Promise.resolve(Array.isArray(uitkomst.data) ? { ...uitkomst, data: uitkomst.data[0] ?? null } : uitkomst);
      }
      return () => proxy;
    },
    apply: () => proxy,
  });
  return proxy;
}

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    from: (tabel: string) => keten(tabel),
    rpc: (naam: string, ...a: unknown[]) =>
      naam === 'weekpas_standen'
        ? mocks.standenHangt
          ? new Promise(() => undefined)
          : Promise.resolve(
            mocks.voorraad === null
              ? { data: null, error: { code: '57014', message: 'timeout' } }
              : {
                  data: [
                    { goal_id: 'g-1', voorraad: mocks.voorraad, maximum: 2, voltooide_cycli: 6, tot_volgende: 4, laatst_verbruikt: laatstVerbruikt() },
                  ],
                  error: null,
                },
          )
        : mocks.rpc(naam, ...a),
    channel: () => ({ on: () => ({ subscribe: () => ({}) }), subscribe: () => ({}) }),
    removeChannel: () => undefined,
    storage: { from: () => keten('storage') },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<typeof import('@/modules/auth')>()),
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({
    profiel: { id: 'u-1', display_name: 'Ik', tz: 'Europe/Amsterdam', week_start_day: mocks.weekStartDay },
    loading: false,
  }),
}));

async function vandaag(cycleStart: string) {
  const { StandBlok } = await import('@/schermen/vandaag/StandBlok');
  const { doelMetAdempauze } = await import('@/schermen/doel');
  const onAdempauzeAchteraf = vi.fn((id: string, week: string) => router.push(doelMetAdempauze(id, week)));
  const scherm = await renderScherm(() =>
    createElement(StandBlok, {
      standen: new Map([
        [
          'g-1',
          {
            goalId: 'g-1',
            huidigeReeks: 5,
            besteReeks: 7,
            punten: 12,
            weekpas: { voorraad: 1, maximum: 2, voltooideCycli: 6, totVolgende: 4, laatstVerbruikt: null },
          },
        ],
      ]),
      titels: new Map([['g-1', 'Hardlopen']]),
      afgeslotenCyclus: cycleStart,
      loading: false,
      vensters: new Map([['g-1', { cycleStart, tot: '2026-12-08T10:00:00.000Z' }]]),
      routes: new Map(),
      tz: 'Europe/Amsterdam',
      onKlaar: vi.fn(),
      onAdempauzeAchteraf,
    }),
  );
  return { scherm, onAdempauzeAchteraf };
}

/** Wat `router.push` kreeg, als de parameters die expo-router aan het doelscherm geeft. */
function paramsUitPush(): Record<string, string> {
  const href = router.push.mock.calls.at(-1)?.[0] as string;
  const url = new URL(href, 'https://x');
  const [, , id] = url.pathname.split('/');
  return { id: decodeURIComponent(id ?? ''), ...Object.fromEntries(url.searchParams) };
}

async function doelscherm(params: Record<string, string>): Promise<GerenderdScherm> {
  for (const k of Object.keys(routeParams)) delete routeParams[k];
  Object.assign(routeParams, params);
  const { default: Scherm } = await import('../../app/doel/[id]');
  const scherm = await renderScherm(Scherm);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return scherm;
}

/** De twee datumvelden van de adempauze: de enige met vandaag als voorbeeld. */
function veldwaarden(): string[] {
  return [...document.querySelectorAll('input')].filter((i) => i.placeholder === VANDAAG).map((i) => i.value);
}

const VANDAAG = '2026-12-07';

beforeEach(async () => {
  // react-native-web geeft hier geen abonnement terug, en het doelscherm ruimt er een op bij het weghalen.
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  freezeNow(new Date('2026-12-07T09:00:00Z'));
  mocks.rpc = vi.fn().mockResolvedValue({ data: { ok: true, id: 'b-1' }, error: null });
  mocks.weekStartDay = 1;
  mocks.passen = [];
  mocks.voorraad = 0;
  mocks.standenHangt = false;
  mocks.pauzes = [];
  router.push.mockReset();
});

afterEach(() => {
  unfreezeNow();
  ruimAllesOp();
});

// De drie schermen worden in de toetsen lazy geladen, en de eerste toets betaalde dat laden binnen zijn eigen limiet van
// 5 s. 📏 Los kostte die toets 3,7 s (deel a) en 4,1 s (deel b, met Lucide), en in de volle suite liep hij erover,
// waarna de rest omviel op wat er van zijn render bleef hangen. Hier laden ze één keer vooraf, met een eigen limiet:
// de limiet van een toets meet de toets en niet de eerste import (QS8-1064).
beforeAll(async () => {
  await Promise.all([import('@/schermen/vandaag/StandBlok'), import('@/schermen/doel'), import('../../app/doel/[id]')]);
}, 60_000);

describe('van "Adempauze achteraf instellen" tot plan_adempauze', () => {
  for (const geval of [
    { naam: 'maandag', weekStartDay: 1, gemist: '2026-11-30' },
    { naam: 'zondag', weekStartDay: 0, gemist: '2026-11-29' },
  ]) {
    it(`plant de gemiste week en niet de lopende — week-start ${geval.naam}`, async () => {
      mocks.weekStartDay = geval.weekStartDay;

      const op = await vandaag(geval.gemist);
      await op.scherm.klik(t('weekpas.achteraf_adempauze_knop'));
      expect(op.onAdempauzeAchteraf).toHaveBeenCalledWith('g-1', geval.gemist);
      const naarDoel = paramsUitPush();
      ruimAllesOp();

      const scherm = await doelscherm(naarDoel);

      // Ingevuld en open, en de afronding noemt de gemiste week.
      expect(veldwaarden()).toEqual([geval.gemist, geval.gemist]);
      expect(scherm.tekst()).toContain(t('adempauze.wordt_een_week', { van: toonDatum(geval.gemist, opmaaktaal()) }));
      // Niets ingepland zolang de gebruiker niet zelf drukt (domeinregel 5).
      expect(mocks.rpc).not.toHaveBeenCalledWith('plan_adempauze', expect.anything());

      await scherm.klik(t('adempauze.inplannen'));

      const planningen = mocks.rpc.mock.calls.filter(([naam]) => naam === 'plan_adempauze');
      expect(planningen).toEqual([
        ['plan_adempauze', { p_goal_id: 'g-1', p_starts_cycle: geval.gemist, p_ends_cycle: geval.gemist }],
      ]);
      // Na een gelukte planning gaat de week uit de route: verversen opent het formulier niet opnieuw.
      expect(router.setParams).toHaveBeenCalledWith({ adempauze: undefined });
    });
  }

  it('zonder week in de route blijft het formulier dicht, zoals altijd', async () => {
    const scherm = await doelscherm({ id: 'g-1' });

    expect(veldwaarden()).toEqual([]);
    expect(scherm.knoppen()).toContain(t('adempauze.inplannen_knop'));
  });

  it('een week van een oud raster opent het formulier niet (week-start intussen gewijzigd)', async () => {
    // Het venster ligt op maandag 30-11; het profiel staat nu op donderdag. Afgerond naar donderdag zou de pauze
    // 26-11 worden, en die dekt het gemiste weekdoel van 30-11 niet (naadreview 08-12-2026).
    mocks.weekStartDay = 4;
    await doelscherm({ id: 'g-1', adempauze: '2026-11-30' });

    expect(veldwaarden()).toEqual([]);
  });

  it('een ongeldige week in de route opent het formulier niet', async () => {
    await doelscherm({ id: 'g-1', adempauze: '2026-02-30' });

    expect(veldwaarden()).toEqual([]);
  });

  // De security-review van QS8-849: een link van een ander mag het formulier niet invullen op de week die loopt.
  for (const geval of [
    { naam: 'maandag', weekStartDay: 1, lopend: '2026-12-07', toekomst: '2026-12-14' },
    { naam: 'zondag', weekStartDay: 0, lopend: '2026-12-06', toekomst: '2026-12-13' },
  ]) {
    it(`een week die nog loopt of nog komt, opent het formulier niet — week-start ${geval.naam}`, async () => {
      mocks.weekStartDay = geval.weekStartDay;

      for (const week of [geval.lopend, geval.toekomst]) {
        await doelscherm({ id: 'g-1', adempauze: week });
        expect(veldwaarden()).toEqual([]);
        ruimAllesOp();
      }
    });
  }
});

/**
 * QS8-848 en QS8-861: ligt er op de week al een verbruikte weekpas, dan zegt het formulier vóórdat je drukt wat er met
 * die pas gebeurt. Sinds 0353 komt hij terug, behalve bij een volle voorraad; zonder pas staat er niets.
 */
/** De tekst van het scherm met elke uitleg achter een i open (QS8-920): `not.toContain` blijft zo iets bewaken. */
async function metToelichting(scherm: GerenderdScherm): Promise<string> {
  await openToelichtingen();
  return scherm.tekst();
}

describe('de zin over een verbruikte weekpas (QS8-848, QS8-861)', () => {
  const zin = () => t('adempauze.weekpas_komt_terug');
  const nietTerug = () => t('adempauze.weekpas_komt_niet_terug');

  for (const geval of [
    { naam: 'maandag', weekStartDay: 1, gemist: '2026-11-30' },
    { naam: 'zondag', weekStartDay: 0, gemist: '2026-11-29' },
  ]) {
    it(`staat er bij een verbruikte pas op die week — week-start ${geval.naam}`, async () => {
      mocks.weekStartDay = geval.weekStartDay;
      mocks.passen = [{ goal_id: 'g-1', event: 'spent', cycle_start_date: geval.gemist }];

      const scherm = await doelscherm({ id: 'g-1', adempauze: geval.gemist });

      expect((await metToelichting(scherm))).toContain(zin());
    });
  }

  it.each([
    ['geen pas', []],
    ['een verbruikte pas op de week ervoor', [{ goal_id: 'g-1', event: 'spent', cycle_start_date: '2026-11-23' }]],
    ['een verbruikte pas op de week erna', [{ goal_id: 'g-1', event: 'spent', cycle_start_date: '2026-12-07' }]],
    [
      'een pas die al teruggegeven is',
      [
        { goal_id: 'g-1', event: 'spent', cycle_start_date: '2026-11-30' },
        { goal_id: 'g-1', event: 'returned', cycle_start_date: '2026-11-30' },
      ],
    ],
  ])('staat er niet bij %s', async (_naam, passen) => {
    mocks.passen = passen;

    const scherm = await doelscherm({ id: 'g-1', adempauze: '2026-11-30' });

    expect(scherm.tekst()).toContain(t('adempauze.wordt_een_week', { van: toonDatum('2026-11-30', opmaaktaal()) }));
    expect((await metToelichting(scherm))).not.toContain(zin());
    expect((await metToelichting(scherm))).not.toContain(nietTerug());
  });

  it('bij een volle voorraad zegt hij dat de pas niet terugkomt, en waarom', async () => {
    mocks.passen = [{ goal_id: 'g-1', event: 'spent', cycle_start_date: '2026-11-30' }];
    mocks.voorraad = 2;

    const scherm = await doelscherm({ id: 'g-1', adempauze: '2026-11-30' });

    expect((await metToelichting(scherm))).toContain(nietTerug());
    expect((await metToelichting(scherm))).not.toContain(zin());
  });

  it('kan de stand niet gelezen worden, dan staat er geen zin', async () => {
    mocks.passen = [{ goal_id: 'g-1', event: 'spent', cycle_start_date: '2026-11-30' }];
    mocks.voorraad = null;

    const scherm = await doelscherm({ id: 'g-1', adempauze: '2026-11-30' });

    expect((await metToelichting(scherm))).not.toContain(zin());
    expect((await metToelichting(scherm))).not.toContain(nietTerug());
  });

  it('de zin houdt niets tegen: inplannen roept plan_adempauze gewoon aan', async () => {
    mocks.passen = [{ goal_id: 'g-1', event: 'spent', cycle_start_date: '2026-11-30' }];
    const scherm = await doelscherm({ id: 'g-1', adempauze: '2026-11-30' });

    await scherm.klik(t('adempauze.inplannen'));

    expect(mocks.rpc).toHaveBeenCalledWith('plan_adempauze', {
      p_goal_id: 'g-1',
      p_starts_cycle: '2026-11-30',
      p_ends_cycle: '2026-11-30',
    });
  });

  it('wisselt de week terwijl de nieuwe lezing nog loopt, dan blijft de oude zin niet staan', async () => {
    mocks.passen = [{ goal_id: 'g-1', event: 'spent', cycle_start_date: '2026-11-30' }];
    const scherm = await doelscherm({ id: 'g-1', adempauze: '2026-11-30' });
    expect((await metToelichting(scherm))).toContain(zin());

    mocks.standenHangt = true;
    const zet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    for (const veld of [...document.querySelectorAll('input')].filter((i) => i.placeholder === VANDAAG)) {
      await act(async () => {
        zet?.call(veld, '2026-11-23');
        veld.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }

    expect(scherm.tekst()).toContain(t('adempauze.wordt_een_week', { van: toonDatum('2026-11-23', opmaaktaal()) }));
    expect((await metToelichting(scherm))).not.toContain(zin());
  });
});

/**
 * QS8-873: na het inplannen staat er wat er gebeurde, een achteraf gezette pauze heet niet "Voorbij", en de regel over
 * "alleen de afgelopen week" staat er alleen als hij ook geweigerd gaat worden.
 */
describe('na het inplannen (QS8-873)', () => {
  it('zegt wat er gebeurde, en dat blijft staan als het blok na het opruimen van de route opnieuw mount', async () => {
    // Breek: zet de bevestiging in de state van het adempauzeblok in plaats van het doelscherm, en ze verdwijnt bij
    // de herrender zonder ?adempauze=.
    mocks.rpc = vi.fn().mockResolvedValue({ data: { ok: true, id: 'b-1', hersteld: 1, teruggegeven: 1 }, error: null });
    const scherm = await doelscherm({ id: 'g-1', adempauze: '2026-11-30' });

    await scherm.klik(t('adempauze.inplannen'));
    const zin = `${t('adempauze.gelukt')} ${t('adempauze.gelukt_minpunt_terug')} ${t('adempauze.gelukt_weekpas_terug')}`;
    expect(scherm.tekst()).toContain(zin);

    delete routeParams.adempauze;
    await scherm.herrender();
    expect(scherm.tekst()).toContain(zin);
  });

  it('een pauze die niets vrijstelde, zegt alleen dat hij staat', async () => {
    mocks.rpc = vi.fn().mockResolvedValue({ data: { ok: true, id: 'b-1', hersteld: 0, teruggegeven: 0 }, error: null });
    const scherm = await doelscherm({ id: 'g-1', adempauze: '2026-11-30' });

    await scherm.klik(t('adempauze.inplannen'));
    expect(scherm.tekst()).toContain(t('adempauze.gelukt'));
    expect(scherm.tekst()).not.toContain(t('adempauze.gelukt_minpunt_terug'));
  });

  it('een achteraf gezette pauze heet "Achteraf ingesteld", een vooraf geplande die voorbij is "Voorbij"', async () => {
    mocks.pauzes = [
      { id: 'b-1', goal_id: 'g-1', starts_cycle: '2026-11-30', ends_cycle: '2026-11-30', announced_at: '2026-12-07T08:00:00Z' },
      { id: 'b-2', goal_id: 'g-1', starts_cycle: '2026-11-16', ends_cycle: '2026-11-16', announced_at: '2026-11-10T08:00:00Z' },
    ];
    const scherm = await doelscherm({ id: 'g-1' });

    expect(scherm.tekst()).toContain(t('adempauze.achteraf_ingesteld'));
    expect(scherm.tekst()).toContain(t('adempauze.voorbij'));
  });

  // Breek: vergelijk in `pauzeVoorbij()` weer met `ends_cycle`, en dag 2 en de laatste dag heten "Voorbij".
  it.each([
    ['maandag', 1, '2026-11-30', ['2026-11-30', '2026-12-01', '2026-12-06'], '2026-12-07'],
    ['donderdag', 4, '2026-12-03', ['2026-12-03', '2026-12-04', '2026-12-09'], '2026-12-10'],
  ] as const)(
    'week vanaf %s: een lopende pauze heet "Loopt nu" tot en met haar laatste dag, en pas daarna "Voorbij" (QS8-1009)',
    async (_, startdag, week, lopend, daarna) => {
      mocks.weekStartDay = startdag;
      mocks.pauzes = [{ id: 'b-1', goal_id: 'g-1', starts_cycle: week, ends_cycle: week, announced_at: '2026-11-20T08:00:00Z' }];

      for (const dag of [...lopend, daarna]) {
        freezeNow(new Date(`${dag}T12:00:00Z`));
        const scherm = await doelscherm({ id: 'g-1' });
        const loopt = dag !== daarna;
        expect(scherm.tekst().includes(t('adempauze.loopt')), `loopt op ${dag}`).toBe(loopt);
        expect(scherm.tekst().includes(t('adempauze.voorbij')), `voorbij op ${dag}`).toBe(!loopt);
      }
    },
  );

  it('de regel over "alleen de afgelopen week" staat er alleen als de week verder terug ligt', async () => {
    const scherm = await doelscherm({ id: 'g-1', adempauze: '2026-11-30' });
    expect(scherm.tekst()).not.toContain(t('adempauze.te_ver_terug'));

    const zet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    for (const veld of [...document.querySelectorAll('input')].filter((i) => i.placeholder === VANDAAG)) {
      await act(async () => {
        zet?.call(veld, '2026-11-23');
        veld.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    expect(scherm.tekst()).toContain(t('adempauze.te_ver_terug'));
  });
});

