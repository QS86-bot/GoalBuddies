import { describe, expect, it, vi } from 'vitest';

import { klassementPlek, type KlassementUitkomstVorm } from './klassement';

vi.mock('../../lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

/**
 * Wat er op de plek van het klassement staat — QS8-666 (A57), deel 3b.
 *
 * IJKING (met de hand, 22-11-2026): in `klassementPlek` de uitnodiging vóór de lijst zetten -> 'data wint van een
 * verouderde vlag' valt om; `groep !== null &&` weghalen -> 'zonder groep' valt om.
 * QS8-784: `if (weggeklikt) return 'niets'` weghalen -> 'weggeklikt: geen uitnodiging meer' valt om; hem vóór de lijst zetten
 * -> 'weggeklikt verbergt geen lijst' valt om.
 */
const groep = { status: 'active', automatisch: false, klassement_aan: false, organization_id: null };
const leeg: KlassementUitkomstVorm = { staat: 'ok', pagina: { rijen: [] } };
const met: KlassementUitkomstVorm = { staat: 'ok', pagina: { rijen: [{}, {}] } };

describe('klassementPlek', () => {
  it('toont de lijst als de RPC rijen geeft', () => {
    expect(klassementPlek(met, { ...groep, klassement_aan: true }, false, false)).toBe('lijst');
  });

  it('data wint van een verouderde vlag: rijen terwijl klassement_aan nog false zegt, is een lijst en geen kaart', () => {
    expect(klassementPlek(met, groep, true, false)).toBe('lijst');
  });

  it('een fout blijft een fout, ook voor een beheerder die de uitnodiging had gekregen', () => {
    expect(klassementPlek({ staat: 'fout' }, groep, true, false)).toBe('fout');
  });

  it('nul rijen, klassement uit, beheerder: de uitnodiging', () => {
    expect(klassementPlek(leeg, groep, true, false)).toBe('uitnodiging');
  });

  it('nul rijen, klassement uit, gewoon lid: niets', () => {
    expect(klassementPlek(leeg, groep, false, false)).toBe('niets');
  });

  it('nul rijen terwijl het klassement aan staat (niet-lid, storing): niets, geen kaart', () => {
    expect(klassementPlek(leeg, { ...groep, klassement_aan: true }, true, false)).toBe('niets');
  });

  it.each([
    ['een teamgroep', { organization_id: 'org-1' }],
    ['een automatisch gevormde groep', { automatisch: true }],
    ['een gearchiveerde groep', { status: 'archived' }],
  ])('geen uitnodiging voor %s', (_naam, extra) => {
    expect(klassementPlek(leeg, { ...groep, ...extra }, true, false)).toBe('niets');
  });

  // QS8-784: de eigen weggeklikt-rij verbergt alleen de uitnodiging; een lijst of een fout gaat voor.
  it('weggeklikt: geen uitnodiging meer, wel niets', () => {
    expect(klassementPlek(leeg, groep, true, true)).toBe('niets');
  });

  it('weggeklikt verbergt geen lijst en geen fout', () => {
    expect(klassementPlek(met, { ...groep, klassement_aan: true }, true, true)).toBe('lijst');
    expect(klassementPlek({ staat: 'fout' }, groep, true, true)).toBe('fout');
  });

  // QS8-959 (0371): aan, maar nog niemand zei ja. Ook als de uitnodiging ooit weggeklikt is.
  it('aan en leeg in een groep die per ja telt: de kaart die dat zegt, voor elk lid', () => {
    const nieuw = { ...groep, klassement_aan: true, klassement_vanaf_ja: true };
    for (const beheerder of [true, false]) expect(klassementPlek(leeg, nieuw, beheerder, true)).toBe('niemand');
    expect(klassementPlek(met, nieuw, false, false)).toBe('lijst');
    expect(klassementPlek(leeg, { ...nieuw, klassement_aan: false }, false, false)).toBe('niets');
  });

  it('een groep die vindbaar is of was krijgt geen uitnodiging (MC3)', () => {
    expect(klassementPlek(leeg, { ...groep, ooit_vindbaar: true }, true, false)).toBe('niets');
    expect(klassementPlek(leeg, { ...groep, ontdekbaar: true }, true, false)).toBe('niets');
  });

  it('zonder groep: niets', () => {
    expect(klassementPlek(leeg, null, true, false)).toBe('niets');
  });
});
