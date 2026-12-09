// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routeParams, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * Van de knop in de ledenlijst tot de RPC van 0318, en terug — QS8-879.
 *
 * ⚠️ **De naad is de hele weg, niet een van de onderdelen.** De rendertest
 *    (`organisatie-ledenlijst.test.ts`) vervangt de module en toetst de knoppen; de RLS-suite
 *    (`tests/rls/organisatiebeheer.test.ts`) toetst de RPC's. Hier is alleen de Supabase-client
 *    nagemaakt: het scherm, `api.ts` en de catalogus zijn de echte. Zo wordt deze test rood als
 *    het scherm de verkeerde RPC of de verkeerde id stuurt, als `api.ts` het antwoord
 *    `laatste_beheerder` naar een andere zin vertaalt, of als het scherm na terugtreden je rol
 *    niet opnieuw leest en de beheerdersknoppen laat staan.
 *
 * ⚠️ De weigering voor de laatste beheerder is een antwoord van de server. De app telt zelf
 *    niet: de ledenlijst bladert per 20, en een telling op de geladen rijen zou liegen.
 */

const ORG = '00000000-0000-4000-a000-0000000000aa';
const IK = '00000000-0000-4000-a000-000000000001';
const DAAN = '00000000-0000-4000-a000-000000000002';

const db = vi.hoisted(() => ({
  rol: 'admin' as 'admin' | 'member',
  antwoorden: {} as Record<string, unknown>,
  rpc: undefined as unknown as ReturnType<typeof vi.fn>,
  from: undefined as unknown as ReturnType<typeof vi.fn>,
}));

/** Een query-bouwer die zich laat ketenen en als belofte afloopt, zoals die van supabase-js. */
function keten(data: unknown) {
  const k: Record<string, unknown> = {};
  for (const m of ['select', 'order', 'limit', 'eq']) k[m] = () => k;
  k.then = (ok: (u: unknown) => unknown, nee?: (e: unknown) => unknown) =>
    Promise.resolve({ data, error: null }).then(ok, nee);
  return k;
}

function tabel(naam: string) {
  if (naam === 'organizations') return keten([{ id: ORG, name: 'Studio Noord' }]);
  return keten([{ organization_id: ORG, role: db.rol }]);
}

function antwoord(naam: string) {
  if (naam === 'organisatieleden') {
    return [
      { user_id: IK, display_name: 'Noor de Vries', role: db.rol },
      { user_id: DAAN, display_name: 'Daan Bakker', role: 'member' },
    ];
  }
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

async function tikLabel(label: string): Promise<void> {
  const el = document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  if (el === null) throw new Error(`Geen knop met het label "${label}".`);
  await act(async () => el.click());
}

const aanroepen = (naam: string) => db.rpc.mock.calls.filter(([n]) => n === naam);
/** Hoeveel rijen het rollabel "beheerder" dragen (een losse tekst, geen deel van een zin). */
const rolLabels = () =>
  [...document.querySelectorAll('*')].filter(
    (e) => e.childElementCount === 0 && e.textContent === t('organisatie.rol_beheerder'),
  ).length;
const eigenKnop = () => t('organisatie.eigen_acties_label');

describe('benoemen: van de knop tot benoem_organisatiebeheerder()', () => {
  it('stuurt pas na de bevestiging één rpc met de organisatie en het lid, en laadt de lijst opnieuw', async () => {
    const s = await open();

    await tikLabel(t('organisatie.acties_label', { naam: 'Daan Bakker' }));
    await s.klik(t('organisatie.benoemen_knop'));
    expect(s.tekst()).toContain(t('organisatie.benoemen_titel'));
    expect(aanroepen('benoem_organisatiebeheerder')).toHaveLength(0);

    const ledenVoor = aanroepen('organisatieleden').length;
    await s.klik(t('organisatie.benoemen_bevestig'));
    await s.wacht();

    expect(aanroepen('benoem_organisatiebeheerder')).toEqual([
      ['benoem_organisatiebeheerder', { p_organization_id: ORG, p_user_id: DAAN }],
    ]);
    expect(aanroepen('organisatieleden').length).toBeGreaterThan(ledenVoor);
    expect(s.tekst()).not.toContain(t('organisatie.benoemen_titel'));
  });
});

describe('benoemen geweigerd', () => {
  it('toont de weigering van de server in de bevestiging en laat de lijst staan', async () => {
    db.antwoorden.benoem_organisatiebeheerder = { ok: false, reason: 'niet_toegestaan' };
    const s = await open();

    await tikLabel(t('organisatie.acties_label', { naam: 'Daan Bakker' }));
    await s.klik(t('organisatie.benoemen_knop'));
    const ledenVoor = aanroepen('organisatieleden').length;
    await s.klik(t('organisatie.benoemen_bevestig'));
    await s.wacht();

    expect(s.tekst()).toContain(t('organisatie.niet_toegestaan'));
    expect(s.tekst()).toContain(t('organisatie.benoemen_titel'));
    expect(aanroepen('organisatieleden').length).toBe(ledenVoor);
  });
});

describe('terugtreden: van de knop op je eigen rij tot treed_terug_als_organisatiebeheerder()', () => {
  it('stuurt alleen de organisatie, leest daarna je rol opnieuw en haalt de beheerdersknoppen weg', async () => {
    const s = await open();

    await tikLabel(eigenKnop());
    await s.klik(t('organisatie.terugtreden_knop'));
    db.rol = 'member'; // wat de database na een geslaagde terugtreding teruggeeft
    await s.klik(t('organisatie.terugtreden_bevestig'));
    await s.wacht();
    await s.wacht();

    expect(aanroepen('treed_terug_als_organisatiebeheerder')).toEqual([
      ['treed_terug_als_organisatiebeheerder', { p_organization_id: ORG }],
    ]);
    expect(s.tekst()).toContain(t('organisatie.jouw_rol_lid'));
    // Je eigen rij zegt na terugtreden geen "beheerder" meer: de lijst wordt ook opnieuw gelezen.
    expect(rolLabels()).toBe(0);
    expect(document.querySelector(`[aria-label="${eigenKnop()}"]`)).toBeNull();
    expect(
      document.querySelector(`[aria-label="${t('organisatie.acties_label', { naam: 'Daan Bakker' })}"]`),
    ).toBeNull();
    expect(s.tekst()).not.toContain(t('organisatie.code_kop'));
  });

  it('de laatste beheerder: de server weigert, het scherm toont de uitweg en blijft beheerder', async () => {
    db.antwoorden.treed_terug_als_organisatiebeheerder = { ok: false, reason: 'laatste_beheerder' };
    const s = await open();
    const mijnVoor = db.from.mock.calls.length;

    await tikLabel(eigenKnop());
    await s.klik(t('organisatie.terugtreden_knop'));
    await s.klik(t('organisatie.terugtreden_bevestig'));
    await s.wacht();

    expect(aanroepen('treed_terug_als_organisatiebeheerder')).toHaveLength(1);
    expect(s.tekst()).toContain(t('organisatie.terugtreden_laatste_beheerder'));
    // Niet de zin over verlaten: die klopt hier niet.
    expect(s.tekst()).not.toContain(t('organisatie.laatste_beheerder'));
    expect(s.tekst()).toContain(t('organisatie.jouw_rol_beheerder'));
    expect(db.from.mock.calls.length).toBe(mijnVoor);
  });
});

describe('verlaten als laatste beheerder — V3 van QS8-879', () => {
  it('noemt dezelfde uitweg: eerst een ander lid beheerder maken', async () => {
    db.antwoorden.verlaat_organisatie = { ok: false, reason: 'laatste_beheerder' };
    const s = await open();

    await s.klik(t('organisatie.verlaten_knop'));
    await s.klik(t('organisatie.verlaten_bevestig'));
    await s.wacht();

    expect(s.tekst()).toContain(t('organisatie.laatste_beheerder'));
  });
});

describe('een lid — besluit 6', () => {
  it('kan langs dit scherm geen van beide rpc’s bereiken', async () => {
    db.rol = 'member';
    const s = await open();

    expect(s.knoppen()).not.toContain(t('organisatie.benoemen_knop'));
    expect(s.knoppen()).not.toContain(t('organisatie.terugtreden_knop'));
    expect(document.querySelector(`[aria-label="${eigenKnop()}"]`)).toBeNull();
    expect(
      document.querySelector(`[aria-label="${t('organisatie.acties_label', { naam: 'Daan Bakker' })}"]`),
    ).toBeNull();
    expect(aanroepen('benoem_organisatiebeheerder')).toHaveLength(0);
    expect(aanroepen('treed_terug_als_organisatiebeheerder')).toHaveLength(0);
  });
});
