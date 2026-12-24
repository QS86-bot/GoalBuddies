// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routeParams, ruimAllesOp } from './scherm';

/**
 * K34 (QS8-1066, besluit Quinten 24-12-2026): het groepsscherm begint met een blok "Nu" — de weekafsluiting, de chat en
 * wie iets vroeg — en de inhoudsopgave is alleen voor schermlezers.
 *
 * ⚠️ De belofte van domeinregel 7 hier: het blok verplaatst en haalt niets op. Een verzoek om uitstel stond al op dit
 *    scherm; de test legt vast dat het nu vóór De Ketting en de ledenlijst staat, en dat er in het blok geen woord over
 *    missen, achterstand of een minpunt staat.
 *
 * IJKING — met de hand, 24-12-2026: `<NuBlok>` terug onder de ledenlijst → "staat bovenaan" rood; `AlleenSchermlezer`
 * om de inhoud weg → "alleen voor schermlezers" rood.
 *
 * Mockframe overgenomen uit `groep-deze-week.test.ts` (QS8-927); hieronder staat dat bestand zijn kop.
 *
 * Oorspronkelijk: Wie is deze week al bezig, op het groepsscherm — QS8-927.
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
vi.mock('@/modules/commitments', () => ({ fetchStrafDoelen: async () => new Set<string>() }));
vi.mock('@/modules/helden', () => ({
  fetchGroepshelden: async () => ({ rijen: [], totaal: 0, meer: false }),
  heldTekstSleutel: () => 'x',
}));
vi.mock('@/modules/goals', () => ({
  beslisDeadlineVerzoek: vi.fn(),
  fetchKoppelbareDoelen: async () => [],
  fetchOpenVerzoekenVoorGroep: async () => [
    { id: 'v-1', goal_id: 'd-1', group_id: 'g-1', requester_id: 'u-bram', old_date: '2027-01-31', new_date: '2027-02-28', reason: 'Ik was ziek.', status: 'open', created_at: '2026-12-20T10:00:00Z' },
  ],
}));
vi.mock('@/modules/organisaties', () => ({ fetchIsTeamgroep: async () => false }));
vi.mock('@/schermen/groep', async () => ({
  DempGroep: () => null,
  GedeeldBlok: () => null,
  GroepLijst: (await vi.importActual<{ GroepLijst: unknown }>('@/schermen/groep/GroepLijst')).GroepLijst,
  GroepsDagzetten: () => null,
  GroepstakenKaart: () => null,
  KlassementNiemand: () => null,
  KlassementUitnodiging: () => null,
  NuBlok: (await vi.importActual<{ NuBlok: unknown }>('@/schermen/groep/NuBlok')).NuBlok,
  ToestemmingVraag: () => null,
  UitdagingBanner: () => null,
  groepInhoud: (await vi.importActual<{ groepInhoud: unknown }>('@/schermen/groep/inhoud')).groepInhoud,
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
  fetchKettingStand: async () => ({ weken: 3 }),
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

beforeEach(() => {
  routeParams.id = 'g-1';
  net.antwoord = { data: [], error: null };
  net.pauzes = { data: [], error: null };
  net.xp = { data: [], error: null };
});
afterEach(() => ruimAllesOp());

/** Ligt `a` in de documentvolgorde vóór `b`? */
const voor = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('K34: het blok "Nu" op het groepsscherm', () => {
  it('staat bovenaan, vóór de ledenlijst, met weekafsluiting, chat en het verzoek om uitstel', async () => {
    await scherm();
    const blok = document.querySelector('[data-testid="nu-blok"]');
    expect(blok).not.toBeNull();
    const tekst = blok?.textContent ?? '';
    expect(tekst).toContain(t('groepdetail.nu_kop'));
    expect(blok?.querySelector(`[aria-label="${t('groepdetail.naar_weekafsluiting')}"]`)).not.toBeNull();
    expect(blok?.querySelector(`[aria-label="${t('groepdetail.naar_chat')}"]`)).not.toBeNull();
    expect(tekst).toContain('Ik was ziek.');

    const leden = [...document.querySelectorAll('div')].find((e) => e.textContent === t('groepscherm.wie_meedoen'));
    expect(leden).toBeDefined();
    if (blok && leden) expect(voor(blok, leden)).toBe(true);
  });

  it('de kaart "Het gesprek" bestaat niet meer los: één weg naar de weekafsluiting', async () => {
    const s = await scherm();
    expect(s.knoppen().filter((k) => k === t('groepdetail.naar_weekafsluiting'))).toHaveLength(1);
    expect(s.tekst()).not.toContain('Het gesprek');
  });

  it('noemt niets over missen, achterstand of een minpunt (domeinregel 7)', async () => {
    await scherm();
    const tekst = (document.querySelector('[data-testid="nu-blok"]')?.textContent ?? '').toLowerCase();
    for (const woord of ['gemist', 'mist', 'achter', 'minpunt', 'nog niet', '−1', '-1']) expect(tekst).not.toContain(woord);
  });

  it('de inhoudsopgave is alleen voor schermlezers', async () => {
    await scherm();
    const verborgen = document.querySelector('[data-testid="alleen-schermlezer"]');
    expect(verborgen?.textContent).toContain(t('groepdetail.inhoud', { onderdelen: '' }).trim().replace(/:$/, ''));
  });
});
