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
 *
 * Sinds QS8-957 ook niveau en XP (`groep_xp()`), met `fetchGroepXp()` als echte.
 * Sinds QS8-958 ook de adempauze en de weekpas (`groep_pauzes()`), met `fetchPauzes()` als echte.
 */
const net = vi.hoisted(() => ({
  antwoord: { data: [] as unknown, error: null as { message: string; code?: string } | null },
  args: [] as unknown[],
  pauzes: { data: [] as unknown, error: null as { message: string; code?: string } | null },
  pauzeArgs: [] as unknown[],
  xp: { data: [] as unknown, error: null as { message: string; code?: string } | null },
  gemeld: [] as unknown[],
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
      if (naam === 'groep_pauzes') {
        net.pauzeArgs.push(args);
        return net.pauzes;
      }
      if (naam === 'groep_xp') return net.xp;
      if (naam !== 'groep_deze_week') return { data: null, error: null };
      net.args.push(args);
      return net.antwoord;
    },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: (...a: unknown[]) => net.gemeld.push(a[1]) }));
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
vi.mock('@/schermen/groep', async () => ({
  // De echte: hij draagt de foutbundel van dit scherm (QS8-1072).
  ...(await vi.importActual<object>('@/schermen/groep/GroepLijst')),
  DempGroep: () => null,
  GedeeldBlok: () => null,
  GroepsDagzetten: () => null,
  GroepstakenKaart: () => null,
  KlassementNiemand: () => null,
  KlassementUitnodiging: () => null,
  laadKoppelbaar: async () => ({ rijen: [], stand: 'geen_doel' }),
  NuBlok: ({ children }: { children?: unknown }) => children,
  ToestemmingVraag: () => null,
  UitdagingBanner: () => null,
  groepInhoud: () => [],
}));
vi.mock('@/schermen/klassementen', () => ({ AlleKlassementenKnop: () => null, KlassementRegel: () => null }));
vi.mock('@/modules/buddies', async () => ({
  ...(await vi.importActual<object>('@/modules/buddies/schemas')),
  ...(await vi.importActual<object>('@/modules/buddies/periods')),
  ...(await vi.importActual<object>('@/modules/buddies/deze-week')),
  ...(await vi.importActual<object>('@/modules/buddies/pauzes')),
  ...(await vi.importActual<object>('@/modules/buddies/groep-xp')),
  ...(await vi.importActual<object>('@/modules/buddies/klassement-poort')),
  fetchGroep: async () => ({
    id: 'g-1', name: 'Woensdagclub', huddle_day: 3, tz: 'Europe/Amsterdam', zichtbaarheid: 'beschermd', status: 'active',
  }),
  fetchGroepsoverzicht: async () => ({ rijen: [lid('u-bram', 'Bram'), lid('u-cor', 'Cor'), lid('u-dee', 'Dee')], totaal: 3, meer: false }),
  fetchMijnLidmaatschap: async () => ({ role: 'member' }),
  // Het privacyoverzicht van QS8-1066 (K09); zonder stub valt het in de foutbundel van QS8-1072 (naad batch R4b).
  fetchPrivacystanden: async () => [],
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
  net.pauzes = { data: [], error: null };
  net.pauzeArgs = [];
  net.xp = { data: [], error: null };
  net.gemeld = [];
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
    expect(tekst).not.toContain(t('groepdetail.deel_mislukt'));
  });

  it('meldt geen storing zolang de database de functie nog niet kent', async () => {
    net.antwoord = { data: null, error: { message: 'onbekend', code: 'PGRST202' } };
    expect((await scherm()).tekst()).not.toContain(t('groepdetail.deel_mislukt'));
  });

  it('zegt bij een storing dat het een storing is, en van niemand "nog niet"', async () => {
    net.antwoord = { data: null, error: { message: 'weg' } };
    const tekst = (await scherm()).tekst();
    expect(tekst).toContain('Bram');
    expect(tekst).toContain(t('groepdetail.deel_mislukt'));
    expect(tekst).not.toContain(t('lid.deze_week_nog_niet'));
  });
});

describe('de adempauze en de weekpas op het groepsscherm (QS8-958)', () => {
  it('toont bij een adempauze alleen dat woord, ook als er al iets gedaan is', async () => {
    net.antwoord.data = [{ user_id: 'u-bram', bezig: true }, { user_id: 'u-cor', bezig: true }];
    net.pauzes.data = [{ user_id: 'u-bram', soort: 'adempauze' }];
    const tekst = (await scherm()).tekst();
    expect(keer(tekst, t('lid.deze_week_bezig')), 'alleen Cor').toBe(1);
    expect(tekst).toMatch(new RegExp(`Bram(?:(?!Cor).)*${t('lid.adempauze')}(?:(?!Cor).)*Cor`));
    expect(net.pauzeArgs).toEqual([{ p_group_id: 'g-1' }]);
  });

  it('toont de adempauze ook bij wie geen rij over deze week heeft', async () => {
    net.pauzes.data = [{ user_id: 'u-dee', soort: 'adempauze' }];
    const tekst = (await scherm()).tekst();
    expect(tekst).toMatch(new RegExp(`Dee.*${t('lid.adempauze')}`));
  });

  it('zet een weekpas naast wat er deze week gebeurt', async () => {
    net.antwoord.data = [{ user_id: 'u-dee', bezig: false }];
    net.pauzes.data = [{ user_id: 'u-dee', soort: 'weekpas' }];
    const tekst = (await scherm()).tekst();
    const deel = tekst.slice(tekst.indexOf('Dee'));
    expect(deel).toContain(t('lid.deze_week_nog_niet'));
    expect(deel).toContain(t('lid.weekpas'));
  });

  it('zegt van niemand "nog niet" als de pauzes niet geladen konden worden', async () => {
    net.antwoord.data = [{ user_id: 'u-bram', bezig: false }];
    net.pauzes = { data: null, error: { message: 'weg' } };
    const tekst = (await scherm()).tekst();
    expect(tekst).toContain('Bram');
    expect(tekst).toContain(t('groepdetail.deel_mislukt'));
    expect(tekst).not.toContain(t('lid.deze_week_nog_niet'));
  });

  it('gaat door zonder pauzes zolang de database de functie nog niet kent', async () => {
    net.antwoord.data = [{ user_id: 'u-bram', bezig: true }];
    net.pauzes = { data: null, error: { message: 'onbekend', code: 'PGRST202' } };
    const tekst = (await scherm()).tekst();
    expect(tekst).toContain(t('lid.deze_week_bezig'));
    expect(tekst).not.toContain(t('groepdetail.deel_mislukt'));
  });
});

describe('niveau en XP op het groepsscherm (QS8-957)', () => {
  const zin = (niveau: number, xp: number) => t('lid.niveau', { niveau, xp });
  // Met een getal ervoor: de uitleg bij het koppelen noemt "je niveau en je XP" ook.
  const standen = (tekst: string) => tekst.match(/\d+ XP/g) ?? [];

  it('staat bij wie het deelt, en bij wie ontbreekt staat er niets', async () => {
    net.xp.data = [{ user_id: 'u-bram', totaal: 210, niveau: 4 }];
    const tekst = (await scherm()).tekst();
    expect(tekst).toMatch(new RegExp(`Bram(?:(?!Cor).)*${zin(4, 210)}(?:(?!Cor).)*Cor`));
    expect(standen(tekst), 'bij Cor en Dee geen woord over niveau').toEqual(['210 XP']);
  });

  it('zwijgt bij een storing, en meldt die wel', async () => {
    net.xp = { data: null, error: { message: 'weg' } };
    const tekst = (await scherm()).tekst();
    expect(tekst).toContain('Bram');
    expect(standen(tekst)).toEqual([]);
    expect(net.gemeld).toEqual(['groups.xp']);
  });

  it('toont niets als het antwoord een andere vorm heeft dan afgesproken', async () => {
    net.xp.data = [{ user_id: 'u-bram', totaal: '210', niveau: 4 }];
    expect(standen((await scherm()).tekst())).toEqual([]);
    expect(net.gemeld).toEqual(['groups.xp']);
  });
});
