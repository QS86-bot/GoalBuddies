// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routeParams, router, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * Van het blok "Organisatie archiveren" tot `archiveer_organisatie()` (0364), en terug — QS8-880.
 *
 * ⚠️ **De naad is de hele weg.** Alleen de Supabase-client is nagemaakt; het scherm, `archiveren.ts` en de catalogus
 *    zijn de echte. De RLS-suite (`tests/rls/organisatie-archiveren.test.ts`) toetst wat de RPC in de database doet;
 *    deze test wordt rood als het scherm de verkeerde RPC of id stuurt, als het zonder bevestiging stuurt, als een lid
 *    het blok ziet, of als het na afloop niet naar het profiel gaat.
 */

const ORG = '00000000-0000-4000-a000-0000000008aa';
const IK = '00000000-0000-4000-a000-000000000001';

const db = vi.hoisted(() => ({
  rol: 'admin' as 'admin' | 'member',
  antwoorden: {} as Record<string, unknown>,
  rpc: undefined as unknown as ReturnType<typeof vi.fn>,
  from: undefined as unknown as ReturnType<typeof vi.fn>,
}));

function keten(data: unknown) {
  const k: Record<string, unknown> = {};
  for (const m of ['select', 'order', 'limit', 'eq']) k[m] = () => k;
  k.then = (ok: (u: unknown) => unknown, nee?: (e: unknown) => unknown) =>
    Promise.resolve({ data, error: null }).then(ok, nee);
  return k;
}

function tabel(naam: string) {
  if (naam === 'organizations') return keten([{ id: ORG, name: 'Bakkerij Noord' }]);
  return keten([{ organization_id: ORG, role: db.rol }]);
}

function antwoord(naam: string) {
  if (naam === 'organisatieleden') return [{ user_id: IK, display_name: 'Sanne', role: db.rol }];
  if (naam === 'organisatieteams') return [];
  if (naam === 'organisatie_uitnodigcode') return { code: 'K7Q2M9XD', ingetrokken: false };
  return db.antwoorden[naam] ?? { ok: true };
}

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({ rpc: db.rpc, from: db.from }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', () => ({ useSession: () => ({ userId: IK }) }));

beforeEach(() => {
  db.rol = 'admin';
  db.antwoorden = {};
  db.rpc = vi.fn(async (naam: string) => ({ data: antwoord(naam), error: null }));
  db.from = vi.fn((naam: string) => tabel(naam));
  routeParams.id = ORG;
});

afterEach(() => {
  ruimAllesOp();
});

async function open(): Promise<GerenderdScherm> {
  const { default: Scherm } = await import('../../app/organisatie/[id]');
  const s = await renderScherm(Scherm);
  await s.wacht();
  return s;
}

const aanroepen = (naam: string) => db.rpc.mock.calls.filter(([n]) => n === naam);

describe('archiveren: van het blok tot archiveer_organisatie()', () => {
  it('stuurt pas na de bevestiging één rpc met de organisatie en de vlag, en gaat naar Privacy en groepen, waar de organisaties sinds QS8-1038 staan', async () => {
    const s = await open();
    expect(s.tekst()).toContain(t('organisatie.archief_kop'));

    await s.klik(t('organisatie.archiveren_knop'));
    expect(s.tekst()).toContain(t('organisatie.archiveren_titel', { naam: 'Bakkerij Noord' }));
    expect(aanroepen('archiveer_organisatie')).toHaveLength(0);

    await s.klik(t('organisatie.archiveren_bevestig', { naam: 'Bakkerij Noord' }));
    await s.wacht();

    expect(aanroepen('archiveer_organisatie')).toEqual([
      ['archiveer_organisatie', { p_organization_id: ORG, p_bevestigd: true }],
    ]);
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/instellingen/[onderdeel]',
      params: { onderdeel: 'privacy', organisatie: 'gearchiveerd' },
    });
  });

  it('annuleren stuurt niets', async () => {
    const s = await open();
    await s.klik(t('organisatie.archiveren_knop'));
    await s.klik(t('bevestiging.annuleren'));
    expect(aanroepen('archiveer_organisatie')).toHaveLength(0);
    expect(s.tekst()).toContain(t('organisatie.archiveren_knop'));
  });

  it('een weigering blijft op het scherm staan, met de zin uit de catalogus', async () => {
    db.antwoorden.archiveer_organisatie = { ok: false, reason: 'niet_toegestaan' };
    const s = await open();
    await s.klik(t('organisatie.archiveren_knop'));
    await s.klik(t('organisatie.archiveren_bevestig', { naam: 'Bakkerij Noord' }));
    await s.wacht();
    expect(s.tekst()).toContain(t('organisatie.niet_toegestaan'));
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('een lid ziet het blok niet en heeft geen pad naar de rpc', async () => {
    db.rol = 'member';
    const s = await open();
    expect(s.tekst()).not.toContain(t('organisatie.archief_kop'));
    expect(s.tekst()).not.toContain(t('organisatie.archiveren_knop'));
  });
});
