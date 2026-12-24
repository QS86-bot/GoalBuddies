// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import { freezeNow, unfreezeNow } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De weekkaart zegt het als er niemand is die kan goedkeuren — QS8-1035, besluit Quinten 23-12-2026: plafond, vloer en
 * "Gehaald" (V1a, V2a).
 *
 * ⚠️ **De naad.** `useVandaag()` vraagt de koppelingen op met de echte `fetchDoelenZonderBeoordelaar()`, die de echte
 *    `doelenZonderBeoordelaar()` draait, de spiegel van `heeft_nog_beoordelaar()` (0147); `KaartenLijst` zet de echte
 *    `WeekdoelKaart` neer. Alleen `supabase()` is vervangen, door een antwoord in de vorm die PostgREST geeft. Dat de
 *    spiegel en de databasefunctie hetzelfde zeggen, legt `tests/rls/wachtende-weken.test.ts` vast.
 *
 * IJKING — met de hand, 23-12-2026 (zie de PR):
 *   A  `zonderBeoordelaar` niet doorgeven in `KaartKop` -> rood: de drie gevallen "niemand".
 *   B  in `doelenZonderBeoordelaar()` de toets `m.user_id !== userId` weg -> rood: "alleen ikzelf in de groep".
 *   C  `useZonderBeoordelaar` filtert niet meer op `pending` en vraagt niets op -> rood: de vier gevallen met een koppeling.
 *   D  in `labelFor` weer alleen het plafond (`zonderBeoordelaar && achieved === 'ceiling'`) -> rood: vloer en "Gehaald".
 */

vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
// QS8-1065: de meldingenkaart trekt de pushmodule mee, en die laadt in node niet.
vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

type Koppeling = { goal_id: string; groups: { status: string; group_members: { user_id: string; status: string }[] } | null };

const db = vi.hoisted(() => ({
  profiel: null as Record<string, unknown> | null,
  weekdoelen: [] as Record<string, unknown>[],
  niveaus: new Map<string, 'floor' | 'ceiling'>(),
  koppelingen: [] as unknown[],
  koppelingFout: false,
  gevraagd: [] as string[],
}));

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    from: (tabel: string) => {
      db.gevraagd.push(tabel);
      const keten = {
        select: () => keten,
        in: () => keten,
        order: () => keten,
        limit: () =>
          Promise.resolve(
            tabel === 'goal_group_links' && !db.koppelingFout
              ? { data: db.koppelingen, error: null }
              : { data: null, error: { message: 'stuk' } },
          ),
      };
      return keten;
    },
  }),
}));

vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<typeof import('@/modules/auth')>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: db.profiel }),
}));
vi.mock('@/modules/completions', async (echt) => ({
  ...(await echt<typeof import('@/modules/completions')>()),
  fetchAfvinkingenPerWeekdoel: () => Promise.resolve(new Map()),
  fetchAfgevinktOp: () => Promise.resolve(new Set()),
  fetchBevestigingsstanden: () => Promise.resolve(new Map()),
  fetchIngediendeNiveaus: (ids: readonly string[]) =>
    Promise.resolve(new Map([...db.niveaus].filter(([id]) => ids.includes(id)))),
  fetchDagzetten: () => Promise.resolve([]),
  fetchVragen: () => Promise.resolve([]),
  bewijseisVoorDoel: () => Promise.resolve('none'),
}));
vi.mock('@/modules/goals', async (echt) => ({
  ...(await echt<typeof import('@/modules/goals')>()),
  fetchWeekdoelen: () => Promise.resolve(db.weekdoelen),
  fetchDoelStanden: () => Promise.resolve(new Map()),
  fetchDoelnamen: () => Promise.resolve(new Map()),
  fetchBadges: () => Promise.resolve([]),
  fetchDoorschuifbaar: () => Promise.resolve([]),
  fetchIngeschovenDezeCyclus: () => Promise.resolve(new Set()),
  fetchPuntenDezeWeek: () => Promise.resolve(0),
  fetchWeekpasVensters: () => Promise.resolve(new Map()),
  fetchAdempauzeRoutes: () => Promise.resolve(new Map()),
}));
vi.mock('@/modules/commitments', async (echt) => ({
  ...(await echt<typeof import('@/modules/commitments')>()),
  fetchGetuigenissen: () => Promise.resolve([]),
}));
vi.mock('@/modules/helden', async (echt) => ({
  ...(await echt<typeof import('@/modules/helden')>()),
  laatsteVerschijning: () => Promise.resolve(null),
}));

const { useVandaag, KaartenLijst } = await import('@/schermen/vandaag');

function Scherm() {
  return createElement(KaartenLijst, { v: useVandaag() });
}

const groep = (status: string, leden: [string, string][]): Koppeling => ({
  goal_id: 'g1',
  groups: { status, group_members: leden.map(([user_id, s]) => ({ user_id, status: s })) },
});

async function toon(o: {
  status: string;
  niveau: 'floor' | 'ceiling' | null;
  koppelingen: Koppeling[];
  fout?: boolean;
  vloer?: string | null;
}) {
  db.weekdoelen = [
    {
      id: 'w1',
      goal_id: 'g1',
      title: 'Hardlopen',
      status: o.status,
      floor_text: o.vloer === undefined ? 'drie keer' : o.vloer,
      ceiling_text: 'vijf keer',
      floor_days: null,
      ceiling_days: null,
      cycle_start_date: '2026-11-23',
    },
  ];
  db.niveaus = new Map(o.niveau === null ? [] : [['w1', o.niveau]]);
  db.koppelingen = o.koppelingen;
  db.koppelingFout = o.fout ?? false;
  const scherm = await renderScherm(Scherm);
  for (let i = 0; i < 4; i += 1) await scherm.wacht();
  laatste = scherm;
  return scherm.tekst();
}
let laatste: Awaited<ReturnType<typeof renderScherm>> | null = null;
const knoppen = () => laatste?.knoppen() ?? [];

const NIEMAND = () => t('weekdoel.niemand_kan_goedkeuren', { wat: t('weekdoel.plafond_gehaald') });
const wacht = (wat: string) => t('weekdoel.wacht_op_buddy', { wat });

beforeEach(async () => {
  freezeNow(new Date('2026-11-25T11:00:00Z'));
  db.profiel = { week_start_day: 1, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z' };
  db.gevraagd = [];
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
});

afterEach(() => {
  ruimAllesOp();
  unfreezeNow();
});

describe('de weekkaart van deze week, plafond ingediend (QS8-1035)', () => {
  it('met een buddy die kan goedkeuren: wacht op je buddy', async () => {
    const tekst = await toon({ status: 'pending', niveau: 'ceiling', koppelingen: [groep('active', [['ik', 'active'], ['jij', 'active']])] });
    expect(tekst).toContain(wacht(t('weekdoel.plafond_gehaald')));
    expect(tekst).not.toContain(NIEMAND());
    expect(db.gevraagd).toContain('goal_group_links');
  });

  it('alleen ikzelf in de groep: niemand kan nu goedkeuren', async () => {
    const tekst = await toon({ status: 'pending', niveau: 'ceiling', koppelingen: [groep('active', [['ik', 'active']])] });
    expect(tekst).toContain(NIEMAND());
    expect(tekst).not.toContain(wacht(t('weekdoel.plafond_gehaald')));
  });

  it('de buddy is vertrokken: niemand kan nu goedkeuren', async () => {
    const tekst = await toon({ status: 'pending', niveau: 'ceiling', koppelingen: [groep('active', [['ik', 'active'], ['jij', 'left']])] });
    expect(tekst).toContain(NIEMAND());
  });

  it('geen koppeling meer (ontkoppeld): niemand kan nu goedkeuren', async () => {
    const tekst = await toon({ status: 'pending', niveau: 'ceiling', koppelingen: [] });
    expect(tekst).toContain(NIEMAND());
  });

  it('de ophaal mislukt: de kaart blijft bij wacht op je buddy', async () => {
    const tekst = await toon({ status: 'pending', niveau: 'ceiling', koppelingen: [], fout: true });
    expect(tekst).toContain(wacht(t('weekdoel.plafond_gehaald')));
    expect(tekst).not.toContain(NIEMAND());
  });
});

describe('vloer en "Gehaald" zonder beoordelaar (QS8-1035, V1a en V2a)', () => {
  const niemand = (wat: string) => t('weekdoel.niemand_kan_goedkeuren', { wat });

  it('vloer ingediend: Vloer gehaald, niemand kan nu goedkeuren', async () => {
    const tekst = await toon({ status: 'pending', niveau: 'floor', koppelingen: [] });
    expect(tekst).toContain(niemand(t('weekdoel.vloer_gehaald')));
    expect(tekst).not.toContain(wacht(t('weekdoel.vloer_gehaald')));
  });

  it('doel zonder vloer: Gehaald, niemand kan nu goedkeuren', async () => {
    const tekst = await toon({ status: 'pending', niveau: 'ceiling', koppelingen: [], vloer: null });
    expect(tekst).toContain(niemand(t('weekdoel.gehaald')));
    expect(tekst).not.toContain(wacht(t('weekdoel.gehaald')));
  });

  it('niveau niet geladen: Gehaald, niemand kan nu goedkeuren', async () => {
    const tekst = await toon({ status: 'pending', niveau: null, koppelingen: [] });
    expect(tekst).toContain(niemand(t('weekdoel.gehaald')));
  });

  it('vloer met een buddy: blijft wacht op je buddy', async () => {
    const tekst = await toon({ status: 'pending', niveau: 'floor', koppelingen: [groep('active', [['ik', 'active'], ['jij', 'active']])] });
    expect(tekst).toContain(wacht(t('weekdoel.vloer_gehaald')));
    expect(tekst).not.toContain(niemand(''));
  });

  it('een goedgekeurde week: geen woord over goedkeuren', async () => {
    const tekst = await toon({ status: 'approved', niveau: 'ceiling', koppelingen: [] });
    expect(tekst).not.toContain(niemand(''));
  });
});

describe('plafond gehaald zonder buddy: één knop naar een groep (QS8-1067, K24)', () => {
  it('zonder buddy staat er precies één knop "Delen met een groep"', async () => {
    await toon({ status: 'pending', niveau: 'ceiling', koppelingen: [] });
    expect(knoppen().filter((k) => k === t('weekdoel.delen_met_groep'))).toHaveLength(1);
  });

  it('met een buddy is die knop er niet', async () => {
    await toon({ status: 'pending', niveau: 'ceiling', koppelingen: [groep('active', [['ik', 'active'], ['jij', 'active']])] });
    expect(knoppen()).not.toContain(t('weekdoel.delen_met_groep'));
  });
});
