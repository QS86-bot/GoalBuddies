// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SJABLONEN, sjabloonTeksten } from '@/modules/goals';
import { t } from '@/shared/i18n';

import { renderScherm, router, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * Van de tik op "Start" tot de rijen in de database — QS8-934.
 *
 * ⚠️ **De naad is de hele weg.** Alleen de Supabase-client is nagemaakt; het scherm, `pasPlanToe()`, `maakDoel()` en
 *    `maakWeekdoel()` zijn de echte. De belofte is dat een sjabloon een gewoon doel maakt via de bestaande route:
 *    dezelfde insert op `goals`, drie mijlpalen en één weekdoel met vloer en plafond onder mijlpaal 1, in de cyclus
 *    van de gebruiker, en geen AI-aanroep en geen `rpc`.
 */

const IK = '00000000-0000-4000-a000-000000000001';
const DOEL = '00000000-0000-4000-a000-0000000000d1';

const mijlpaalId = (n: number) => `00000000-0000-4000-a000-00000000010${n}`;

const db = vi.hoisted(() => ({
  weekStart: 1,
  inserts: [] as { tabel: string; rij: unknown }[],
  faalOp: null as string | null,
  rpc: undefined as unknown as ReturnType<typeof vi.fn>,
}));

function insertKeten(tabel: string, rij: unknown) {
  db.inserts.push({ tabel, rij });
  const fout = db.faalOp === tabel ? { message: 'kapot', code: '42501' } : null;
  const data =
    tabel === 'goals'
      ? { id: DOEL, title: (rij as { title: string }).title }
      : tabel === 'milestones'
        ? (rij as unknown[]).map((_, i) => ({ id: mijlpaalId(i + 1), order_index: i + 1 }))
        : { id: 'w-1' };
  const uit = { data: fout ? null : data, error: fout };
  const k: Record<string, unknown> = { select: () => k, single: () => Promise.resolve(uit) };
  k.then = (ok: (u: unknown) => unknown, nee?: (e: unknown) => unknown) => Promise.resolve(uit).then(ok, nee);
  return k;
}

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: db.rpc,
    from: (tabel: string) => ({ insert: (rij: unknown) => insertKeten(tabel, rij) }),
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: IK }),
  useProfiel: () => ({ profiel: { id: IK, tz: 'Europe/Amsterdam', week_start_day: db.weekStart } }),
  userClock: (p: { week_start_day: number; tz: string }) => ({ weekStartDay: p.week_start_day, tz: p.tz }),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-21T10:00:00Z')); // een maandag
  db.weekStart = 1;
  db.inserts = [];
  db.faalOp = null;
  db.rpc = vi.fn(async () => ({ data: null, error: null }));
});

afterEach(() => {
  ruimAllesOp();
  vi.useRealTimers();
});

async function open(): Promise<GerenderdScherm> {
  const { default: Scherm } = await import('../../app/doel/sjablonen');
  const s = await renderScherm(Scherm);
  await s.wacht();
  return s;
}

const rij = (tabel: string) => db.inserts.filter((i) => i.tabel === tabel).map((i) => i.rij as Record<string, unknown>);
const sjabloon = SJABLONEN[0]!;
const startLabel = () => t('sjablonen.start_label', { titel: sjabloonTeksten(sjabloon.id).titel });

describe('een sjabloon starten', () => {
  it('maakt via de bestaande route een doel, drie mijlpalen en een weekdoel met vloer en plafond', async () => {
    const s = await open();
    await s.klik(startLabel());

    const x = sjabloonTeksten(sjabloon.id);
    expect(rij('goals')).toHaveLength(1);
    expect(rij('goals')[0]).toMatchObject({
      title: x.titel,
      category: sjabloon.categorie,
      target_date: '2027-03-15',
      owner_id: IK,
    });

    const mijlpalen = rij('milestones')[0] as unknown as { goal_id: string; order_index: number; title: string }[];
    expect(mijlpalen.map((m) => m.order_index)).toEqual([1, 2, 3]);
    expect(mijlpalen.every((m) => m.goal_id === DOEL)).toBe(true);
    expect(mijlpalen.map((m) => m.title)).toEqual([...x.mijlpalen]);

    expect(rij('weekly_goals')).toHaveLength(1);
    expect(rij('weekly_goals')[0]).toMatchObject({
      goal_id: DOEL,
      milestone_id: mijlpaalId(1),
      floor_text: x.vloer,
      ceiling_text: x.plafond,
      cycle_start_date: '2026-12-21',
    });

    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(String(router.replace.mock.calls[0]?.[0])).toContain(DOEL);
    expect(db.rpc).not.toHaveBeenCalled();
    expect(db.inserts.some((i) => i.tabel === 'ai_jobs')).toBe(false);
  });

  it('legt de cyclus naar de weekstart van de gebruiker, zonder dat het scherm rekent (domeinregel 1)', async () => {
    db.weekStart = 0; // zondag
    const s = await open();
    await s.klik(startLabel());
    expect(rij('weekly_goals')[0]?.cycle_start_date).toBe('2026-12-20');
  });

  it('maakt precies één doel bij dubbel tikken, ook op een ander sjabloon', async () => {
    const s = await open();
    const tweede = sjabloonTeksten(SJABLONEN[1]!.id).titel;
    await act(async () => {
      void s.klik(startLabel());
      void s.klik(t('sjablonen.start_label', { titel: tweede })).catch(() => undefined);
    });
    await s.wacht();
    expect(rij('goals')).toHaveLength(1);
  });

  it('blijft bij een mislukte doel-insert op het scherm, met de melding, en de knoppen werken weer', async () => {
    db.faalOp = 'goals';
    const s = await open();
    await s.klik(startLabel());
    expect(s.tekst()).toContain(t('doel.opslaan_mislukt'));
    expect(router.replace).not.toHaveBeenCalled();
    expect(s.isUitgeschakeld(startLabel())).toBe(false);
  });

  it('gaat bij een mislukt weekdoel toch verder, naar het doel zelf en niet naar de uitnodigingsstap', async () => {
    db.faalOp = 'weekly_goals';
    const s = await open();
    await s.klik(startLabel());
    const doel = String(router.replace.mock.calls[0]?.[0]);
    expect(doel).toContain(DOEL);
    expect(doel).not.toContain('samen');
  });
});

describe('zoeken op het scherm', () => {
  async function typ(waarde: string) {
    const veld = document.querySelector('input')!;
    const zet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      zet?.call(veld, waarde);
      veld.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it('toont de hele lijst, filtert, en toont bij niets de lege staat met twee uitwegen', async () => {
    const s = await open();
    expect(s.knoppen().filter((k) => k === startLabel())).toHaveLength(0);
    for (const x of SJABLONEN) expect(s.tekst()).toContain(sjabloonTeksten(x.id).titel);

    await typ('HARDLOPEN');
    expect(s.tekst()).toContain(sjabloonTeksten('hardlopen_5k').titel);
    expect(s.tekst()).not.toContain(sjabloonTeksten('meditatie').titel);

    await typ('zzzqq');
    expect(s.tekst()).toContain(t('sjablonen.geen_resultaat_titel'));
    expect(s.knoppen()).toContain(t('sjablonen.naar_coach'));
    expect(s.knoppen()).toContain(t('sjablonen.zelf'));
    await s.klik(t('sjablonen.naar_coach'));
    expect(router.push).toHaveBeenCalledWith('/doel/plan');
  });
});

describe('geen tweede pad en geen AI', () => {
  it('importeert in het scherm en de lijst geen AI-aanroep en geen Supabase-client', async () => {
    const { readFileSync } = await import('node:fs');
    for (const pad of ['app/doel/sjablonen.tsx', 'src/modules/goals/sjablonen.ts']) {
      const bron = readFileSync(pad, 'utf8');
      for (const verboden of ['vraagPlan', 'werkJobAf', 'fetchJob', 'lib/supabase', 'supabase()']) {
        expect(bron.includes(verboden), `${pad} noemt ${verboden}`).toBe(false);
      }
    }
  });
});
