import { describe, expect, it, vi } from 'vitest';

import { Periodefout, standVoor, type Statistiek } from './useStatistiek';

// vitest zet deze mocks vóór de imports.
vi.mock('@/modules/auth', () => ({}));
vi.mock('@/modules/completions', () => ({}));
vi.mock('@/modules/goals', () => ({}));
vi.mock('@/shared/ui', () => ({ useAsync: () => undefined }));

/** QS8-1025: wat het scherm toont, per combinatie van gegevens, fout en periode. */
const stat = (periode: Statistiek['periode']): Statistiek => ({ weken: [], tijdstippen: [], periode, afgekapt: false });

describe('standVoor (QS8-1025)', () => {
  it('een fout van deze periode zonder gegevens is een fout en geen lader', () => {
    expect(standVoor('30', { data: undefined, loading: false, error: new Periodefout('30', new Error('x')) })).toMatchObject({ loading: false, data: undefined });
    expect(standVoor('30', { data: undefined, loading: false, error: new Periodefout('30', new Error('x')) }).error).toBeInstanceOf(Periodefout);
  });

  it('een fout van een andere periode is nog geen fout van deze: dan wacht hij op de ronde die loopt', () => {
    expect(standVoor('90', { data: stat('30'), loading: false, error: new Periodefout('30', new Error('x')) })).toEqual({ data: undefined, error: null, loading: true });
  });

  it('een fout zonder periode wordt altijd getoond, zodat er geen eindeloze lader kan ontstaan', () => {
    const fout = new Error('onverwacht');
    expect(standVoor('90', { data: stat('30'), loading: false, error: fout })).toEqual({ data: undefined, error: fout, loading: false });
  });

  it('gegevens van deze periode winnen van een oude fout', () => {
    const s = stat('30');
    expect(standVoor('30', { data: s, loading: false, error: new Periodefout('30', new Error('x')) })).toEqual({ data: s, error: null, loading: false });
  });

  it('gegevens van een andere periode en geen fout: laden', () => {
    expect(standVoor('90', { data: stat('30'), loading: false, error: null })).toEqual({ data: undefined, error: null, loading: true });
  });
});
