// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routeParams, ruimAllesOp } from './scherm';

/**
 * Het weekdoel op het profiel van een groepsgenoot — QS8-960, op de naad.
 *
 * ⚠️ Alleen de netwerkgrens is vervangen: elke RPC antwoordt met rijen zoals de database ze geeft. Module, parsers en scherm
 *    zijn de echte. Wat de database afdwingt staat in `tests/rls/profiel-weekdoelen.test.ts`.
 */
const db = vi.hoisted(() => ({ weekdoelen: [] as unknown[], weekFout: null as { code?: string; message: string } | null }));

vi.mock('@/modules/auth', () => ({ useSession: () => ({ userId: 'ik' }) }));
vi.mock('@/modules/auth/avatar', () => ({ metGetekendeAvatars: async (rijen: unknown) => rijen }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string) => {
      const doel = (id: string, titel: string) => ({
        goal_id: id, titel, categorie: 'health', voltooid: false, mijlpalen_totaal: 2, mijlpalen_klaar: 1,
      });
      if (naam === 'profiel_van_lid') {
        return { data: [{ id: 'anna', display_name: 'Anna', avatar_url: null, ben_ik: false }], error: null };
      }
      if (naam === 'profiel_doelen_van_lid') return { data: [doel('d-1', 'Marathon'), doel('d-2', 'Spaans')], error: null };
      if (naam !== 'profiel_weekdoelen_van_lid') throw new Error(`onverwachte RPC ${naam}`);
      return db.weekFout ? { data: null, error: db.weekFout } : { data: db.weekdoelen, error: null };
    },
  }),
}));
vi.mock('@/modules/buddies', async () => await vi.importActual<object>('@/modules/buddies/profiel'));
vi.mock('@/schermen/profiel', async () => ({
  ...(await vi.importActual<object>('@/schermen/profiel/DezeWeek')),
  // QS8-1075: het profiel toont ook de knop Blokkeren.
  ...(await vi.importActual<object>('@/schermen/profiel/BlokkeerKnop')),
}));

async function profiel(): Promise<string> {
  const { default: Scherm } = await import('../../app/mensen/[id]');
  const scherm = await renderScherm(Scherm);
  return scherm.tekst();
}

beforeEach(() => {
  db.weekdoelen = [];
  db.weekFout = null;
  routeParams.id = 'anna';
});
afterEach(() => ruimAllesOp());

describe('het weekdoel op het profiel', () => {
  it('staat onder het doel waar het bij hoort, met vloer en plafond en zonder stand', async () => {
    db.weekdoelen = [{
      goal_id: 'd-2', titel: 'Woorden oefenen', vloer: 'vijf woorden', plafond: null, vloer_dagen: null, plafond_dagen: 7,
      status: 'missed',
    }];
    const tekst = await profiel();
    const plek = (deel: string) => {
      expect(tekst).toContain(deel);
      return tekst.indexOf(deel);
    };
    expect(plek('Marathon')).toBeLessThan(plek('Spaans'));
    expect(plek('Spaans')).toBeLessThan(plek(t('profiel_ander.deze_week')));
    expect(plek(t('profiel_ander.deze_week'))).toBeLessThan(plek('Woorden oefenen'));
    plek(t('weekdoel.vloer_regel', { tekst: 'vijf woorden' }));
    plek(t('weekdoel.plafond_regel', { tekst: '7 dagen' }));
    expect(tekst.split(t('profiel_ander.deze_week'))).toHaveLength(2);
    expect(tekst).not.toContain('missed');
  });

  it('zegt niets als er geen rij is: niet dat er geen weekdoel is, en niet dat iemand nee zei', async () => {
    const zonder = await profiel();
    expect(zonder).toContain('Marathon');
    expect(zonder).not.toContain(t('profiel_ander.deze_week'));
    expect(zonder).not.toContain('Vloer');
  });

  it('toont een fout als het weekdoel niet laadt, en geen lijst die er volledig uitziet', async () => {
    db.weekFout = { code: 'PGRST202', message: 'Could not find the function public.iets_anders' };
    const tekst = await profiel();
    expect(tekst).toContain(t('laden.kop_mislukt'));
    expect(tekst).not.toContain('Marathon');
  });

  it('werkt als voorheen zolang de migratie er nog niet is: de webclient gaat in de uitrol voor', async () => {
    db.weekFout = { code: 'PGRST202', message: 'Could not find the function public.profiel_weekdoelen_van_lid(p_user)' };
    const tekst = await profiel();
    expect(tekst).toContain('Marathon');
    expect(tekst).not.toContain(t('laden.kop_mislukt'));
  });
});
