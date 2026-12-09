import { beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../shared/i18n';

/**
 * De datalaag van de afrondkaart — QS8-878.
 *
 * ⚠️ **De belofte is dat de client geen persoon kent.** `afrondstandUit()` maakt van de rij een van drie woorden, en
 *    elke reden van 0326 krijgt een eigen zin. Een onbekende reden valt terug op de algemene melding, nooit op de
 *    ruwe sleutel. De naad met de echte database staat in `tests/rls/teamafronding.test.ts`.
 */

const rpc = vi.fn();
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

const afronding = await import('./teamafronding');

const DOEL = '11111111-1111-4111-8111-111111111111';

beforeEach(() => rpc.mockReset());

describe('afrondstandUit', () => {
  it('geen rij is buiten (geen kaart), een rij zonder aanvraag is geen aanvraag', () => {
    expect(afronding.afrondstandUit(null)).toBe('buiten');
    expect(afronding.afrondstandUit([])).toBe('buiten');
    expect(afronding.afrondstandUit([{ gevraagd: false, door_mij: false }])).toBe('geen');
  });

  it('een aanvraag is van jou of van een teamgenoot, en verder weet de client niets', () => {
    expect(afronding.afrondstandUit([{ gevraagd: true, door_mij: true }])).toBe('eigen');
    expect(afronding.afrondstandUit([{ gevraagd: true, door_mij: false }])).toBe('ander');
  });

  it('meer dan één rij is geen stand die de server belooft, en dan geldt buiten', () => {
    const twee = [
      { gevraagd: true, door_mij: false },
      { gevraagd: true, door_mij: true },
    ];
    expect(afronding.afrondstandUit(twee)).toBe('buiten');
  });
});

describe('afrondUitkomst', () => {
  it.each([
    ['niet_toegestaan', 'teamdoel.niet_toegestaan'],
    ['niet_actief', 'teamdoel.afronden_niet_actief'],
    ['al_gevraagd', 'teamdoel.afronden_al_gevraagd'],
    ['nog_geen_stap', 'teamdoel.afronden_geen_stap'],
    ['niet_gevraagd', 'teamdoel.afronden_niet_gevraagd'],
    ['eigen_afronding', 'teamdoel.afronden_eigen'],
    ['niet_eigen_aanvraag', 'teamdoel.intrekken_niet_eigen'],
  ] as const)('%s krijgt een eigen zin', (reden, sleutel) => {
    expect(afronding.afrondUitkomst({ ok: false, reason: reden }, 'terug')).toEqual({ ok: false, melding: t(sleutel) });
  });

  it('een onbekende reden of een vreemd antwoord valt terug op de algemene melding', () => {
    expect(afronding.afrondUitkomst({ ok: false, reason: 'iets_nieuws' }, 'terug')).toEqual({ ok: false, melding: 'terug' });
    expect(afronding.afrondUitkomst(null, 'terug')).toEqual({ ok: false, melding: 'terug' });
    expect(afronding.afrondUitkomst({ ok: true }, 'terug')).toEqual({ ok: true, waarde: true });
  });
});

describe('de aanroepen', () => {
  it('roepen de RPC\'s van 0326 en 0350 en de leesfunctie van 0349 aan met het teamdoel, en niets anders', async () => {
    rpc.mockResolvedValue({ data: { ok: true }, error: null });
    await afronding.vraagTeamafronding(DOEL);
    await afronding.keurTeamafrondingGoed(DOEL);
    await afronding.trekTeamafrondingIn(DOEL);
    rpc.mockResolvedValue({ data: [{ gevraagd: true, door_mij: false }], error: null });
    expect(await afronding.laadAfrondstand(DOEL)).toBe('ander');
    expect(rpc.mock.calls).toEqual([
      ['vraag_teamdoel_afronding', { p_team_goal_id: DOEL }],
      ['keur_teamdoel_goed', { p_team_goal_id: DOEL }],
      ['trek_teamdoel_afronding_in', { p_team_goal_id: DOEL }],
      ['teamdoel_afrondstand', { p_team_goal_id: DOEL }],
    ]);
  });

  it('een ongeldig id gaat de deur niet uit', async () => {
    expect(await afronding.vraagTeamafronding('geen-uuid')).toEqual({ ok: false, melding: t('teamdoel.afronden_mislukt') });
    expect(await afronding.keurTeamafrondingGoed('geen-uuid')).toEqual({ ok: false, melding: t('teamdoel.goedkeuren_mislukt') });
    expect(await afronding.trekTeamafrondingIn('geen-uuid')).toEqual({ ok: false, melding: t('teamdoel.intrekken_mislukt') });
    expect(await afronding.laadAfrondstand('geen-uuid')).toBe('buiten');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('een fout van de server bij het lezen is een fout en geen stille "geen aanvraag"', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'kapot' } });
    await expect(afronding.laadAfrondstand(DOEL)).rejects.toThrow(t('teamdoel.laden_mislukt'));
  });
});
