// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import { freezeNow, unfreezeNow } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De weekkaart op Vandaag noemt wat er is ingediend, vloer of plafond — QS8-1016.
 *
 * ⚠️ De naad: `useVandaag()` haalt de niveaus op voor de weken in de lijst, en `KaartenLijst` zet de echte
 *    `WeekdoelKaart` neer. Alleen de netwerkgrens is vervangen; de query staat onder `ingediende-niveaus.test.ts`.
 *
 * IJKING — met de hand, 23-12-2026: zie de eindmelding in de PR.
 *   A  `achieved="none"` terug in de kaart -> rood: de vier plafondgevallen.
 *   B  `ingediendNiveau` niet doorgeven in `delen.tsx` -> rood: idem (en `tsc` rood, de prop is verplicht).
 *   C  `useVandaag` vraagt de niveaus niet op -> rood: idem.
 *   D  de `heeftVloer`-voorwaarde weg -> rood: de twee gevallen zonder vloer.
 *   F  `labelFor` terug naar "alles wat geen plafond is, is de vloer" -> rood: de twee gevallen 'niet geladen'.
 */

vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
// QS8-1065: de meldingenkaart trekt de pushmodule mee, en die laadt in node niet.
vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const db = vi.hoisted(() => ({
  profiel: null as Record<string, unknown> | null,
  weekdoelen: [] as Record<string, unknown>[],
  niveaus: new Map<string, 'floor' | 'ceiling'>(),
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

async function toon(status: string, vloer: string | null, niveau: 'floor' | 'ceiling' | null) {
  db.weekdoelen = [
    {
      id: 'w1',
      goal_id: 'g1',
      title: 'Hardlopen',
      status,
      floor_text: vloer,
      ceiling_text: 'vijf keer',
      floor_days: null,
      ceiling_days: null,
      cycle_start_date: (db.profiel as { week_start_day: number }).week_start_day === 1 ? '2026-11-23' : '2026-11-22',
    },
  ];
  db.niveaus = new Map(niveau === null ? [] : [['w1', niveau]]);
  const scherm = await renderScherm(Scherm);
  for (let i = 0; i < 4; i += 1) await scherm.wacht();
  return scherm.tekst();
}

const wacht = (wat: string) => t('weekdoel.wacht_op_buddy', { wat });
const PLAFOND = () => t('weekdoel.plafond_gehaald');
const VLOER = () => t('weekdoel.vloer_gehaald');

beforeEach(async () => {
  freezeNow(new Date('2026-11-25T11:00:00Z'));
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
});

afterEach(() => {
  ruimAllesOp();
  unfreezeNow();
});

for (const g of [
  { naam: 'maandag', dag: 1 },
  { naam: 'zondag', dag: 0 },
]) {
  describe(`de weekkaart noemt het ingediende niveau (startdag ${g.naam})`, () => {
    beforeEach(() => {
      db.profiel = { week_start_day: g.dag, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z' };
    });

    it('plafond ingediend', async () => {
      const tekst = await toon('pending', 'drie keer', 'ceiling');
      expect(tekst).toContain(wacht(PLAFOND()));
      expect(tekst).not.toContain(VLOER());
    });

    it('vloer ingediend', async () => {
      const tekst = await toon('pending', 'drie keer', 'floor');
      expect(tekst).toContain(wacht(VLOER()));
      expect(tekst).not.toContain(PLAFOND());
    });

    it('plafond goedgekeurd', async () => {
      const tekst = await toon('approved', 'drie keer', 'ceiling');
      expect(tekst).toContain(PLAFOND());
      expect(tekst).not.toContain(VLOER());
    });

    it('niveau niet geladen: beweert geen vloer en geen plafond', async () => {
      const tekst = await toon('pending', 'drie keer', null);
      expect(tekst).toContain(wacht(t('weekdoel.gehaald')));
      expect(tekst).not.toContain(VLOER());
      expect(tekst).not.toContain(PLAFOND());
    });

    it('zonder vloer', async () => {
      const tekst = await toon('pending', null, 'ceiling');
      expect(tekst).toContain(wacht(t('weekdoel.gehaald')));
      expect(tekst).not.toContain(VLOER());
      expect(tekst).not.toContain(PLAFOND());
    });
  });
}
