// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routeParams, ruimAllesOp } from './scherm';

/**
 * Wie is deze week al bezig, op het groepsscherm — QS8-927.
 *
 * ⚠️ **De naad: een lid dat niet in de uitkomst van de RPC staat, ziet er precies uit als vóór dit issue.** De RPC toetst
 *    wie erin staat (`tests/rls/groep-deze-week.test.ts`) en `MemberRow` tekent wat hij krijgt; dat het scherm een
 *    ontbrekend lid niet stil als "nog niet" invult, staat alleen hier. Het scherm, `fetchDezeWeek()` en `MemberRow`
 *    zijn de echte; alleen de RPC en de andere bronnen van het scherm zijn een stand in het geheugen.
 */
const net = vi.hoisted(() => ({
  antwoord: { data: [] as unknown, error: null as { message: string; code?: string } | null },
  args: [] as unknown[],
}));

const lid = (user_id: string, display_name: string) => ({
  user_id,
  display_name,
  member_status: 'active',
  role: 'member',
  current_streak: 2,
  best_streak: null,
  closed_this_period: false,
  goal_id: null,
});

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: unknown) => {
      if (naam !== 'groep_deze_week') return { data: null, error: null };
      net.args.push(args);
      return net.antwoord;
    },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/lib/env', () => ({ clientEnv: () => ({ appUrl: 'https://voorbeeld.test' }) }));
vi.mock('@/modules/auth', () => ({ useSession: () => ({ userId: 'u-anna' }), useProfiel: () => ({ profiel: null }) }));
vi.mock('@/modules/commitments', () => ({ fetchStrafDoelen: async () => [] }));
vi.mock('@/modules/helden', () => ({
  fetchGroepshelden: async () => ({ rijen: [], totaal: 0, meer: false }),
  heldTekstSleutel: () => 'x',
}));
vi.mock('@/modules/goals', () => ({
  beslisDeadlineVerzoek: vi.fn(),
  fetchKoppelbareDoelen: async () => [],
  fetchOpenVerzoekenVoorGroep: async () => [],
}));
vi.mock('@/modules/organisaties', () => ({ fetchIsTeamgroep: async () => false }));
vi.mock('@/schermen/groep', () => ({
  DempGroep: () => null,
  KlassementUitnodiging: () => null,
  ToestemmingVraag: () => null,
  groepInhoud: () => [],
}));
vi.mock('@/schermen/klassementen', () => ({ AlleKlassementenKnop: () => null, KlassementRegel: () => null }));
vi.mock('@/modules/buddies', async () => ({
  ...(await vi.importActual<object>('@/modules/buddies/schemas')),
  ...(await vi.importActual<object>('@/modules/buddies/periods')),
  ...(await vi.importActual<object>('@/modules/buddies/deze-week')),
  fetchGroep: async () => ({
    id: 'g-1', name: 'Woensdagclub', huddle_day: 3, tz: 'Europe/Amsterdam', zichtbaarheid: 'beschermd', status: 'active',
  }),
  fetchGroepsoverzicht: async () => ({ rijen: [lid('u-bram', 'Bram'), lid('u-cor', 'Cor'), lid('u-dee', 'Dee')], totaal: 3, meer: false }),
  fetchMijnLidmaatschap: async () => ({ role: 'member' }),
  fetchKettingStand: async () => null,
  fetchGroepsteller: async () => null,
  fetchKlassement: async () => ({ rijen: [], totaal: 0, meer: false }),
  fetchUitnodigingWeg: async () => true,
  klassementPlek: () => 'niets',
  deelbaarBericht: () => null,
  isTeamgroep: () => false,
}));

async function scherm() {
  const { default: GroepDetail } = await import('../../app/groep/[id]');
  const s = await renderScherm(GroepDetail);
  await s.wacht();
  return s;
}

/** Hoe vaak staat deze zin op het scherm? */
const keer = (tekst: string, zin: string) => tekst.split(zin).length - 1;

beforeEach(() => {
  routeParams.id = 'g-1';
  net.antwoord = { data: [], error: null };
  net.args = [];
});
afterEach(() => ruimAllesOp());

describe('de weekregel op het groepsscherm', () => {
  it('staat bij wie het deelt en bij niemand anders', async () => {
    net.antwoord.data = [{ user_id: 'u-bram', bezig: true }, { user_id: 'u-cor', bezig: false }];
    const tekst = (await scherm()).tekst();
    expect(tekst).toContain('Dee');
    expect(keer(tekst, t('lid.deze_week_bezig'))).toBe(1);
    expect(keer(tekst, t('lid.deze_week_nog_niet'))).toBe(1);
    expect(net.args).toEqual([{ p_group_id: 'g-1', p_period_start: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) }]);
  });

  it('is er niet als niemand het deelt, en dan staat er ook geen melding', async () => {
    const tekst = (await scherm()).tekst();
    expect(tekst).toContain('Bram');
    expect(tekst).not.toContain(t('lid.deze_week_bezig'));
    expect(tekst).not.toContain(t('lid.deze_week_nog_niet'));
    expect(tekst).not.toContain(t('groepdetail.deze_week_mislukt'));
  });

  it('meldt geen storing zolang de database de functie nog niet kent', async () => {
    net.antwoord = { data: null, error: { message: 'onbekend', code: 'PGRST202' } };
    expect((await scherm()).tekst()).not.toContain(t('groepdetail.deze_week_mislukt'));
  });

  it('zegt bij een storing dat het een storing is, en van niemand "nog niet"', async () => {
    net.antwoord = { data: null, error: { message: 'weg' } };
    const tekst = (await scherm()).tekst();
    expect(tekst).toContain('Bram');
    expect(tekst).toContain(t('groepdetail.deze_week_mislukt'));
    expect(tekst).not.toContain(t('lid.deze_week_nog_niet'));
  });
});
