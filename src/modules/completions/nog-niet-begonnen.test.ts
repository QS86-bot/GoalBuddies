import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Wat de gebruiker leest als hij vooruit afvinkt of indient — QS8-944.
 *
 * ⚠️ Langs de functies die het scherm aanroept en niet langs `meldingNogNietBegonnen()`
 *    zelf: die kan kloppen terwijl niemand hem aanroept. Dat de databasetekst echt zo
 *    luidt, staat in `tests/rls/niet-vooruit.test.ts`.
 *
 * IJKING — met de hand gedraaid op 22-12-2026: de aanroep uit `vinkDagAf()` → 1 rood; de
 * tak uit `afrondFout()` → 1 rood.
 */

let fout: { code: string; message: string } | null = null;

vi.mock('../../lib/supabase', () => {
  const antwoord = () => Promise.resolve({ data: null, error: fout });
  return {
    supabase: () => ({
      from: () => ({
        insert: () => Object.assign(antwoord(), { select: () => ({ single: antwoord }) }),
      }),
    }),
  };
});
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('./bewijsfoto', () => ({ uploadBewijsfoto: vi.fn(), verwijderBewijsfoto: vi.fn() }));

const { vinkDagAf } = await import('./afvinken');
const { rondAf } = await import('./api');

const WEEK = '00000000-0000-4000-a000-000000000001';
const WIE = '00000000-0000-4000-a000-000000000002';

const afvinken = () => vinkDagAf(WEEK, '2026-12-23');
const indienen = () => rondAf(WEEK, WIE, { achieved_level: 'ceiling', note: 'gedaan' });

describe('de melding bij iets wat nog moet beginnen', () => {
  beforeEach(() => {
    fout = null;
  });

  it('een dag die nog moet komen', async () => {
    fout = { code: '23514', message: 'Deze dag is nog niet begonnen' };
    expect(await afvinken()).toEqual({ ok: false, melding: 'Deze dag is nog niet begonnen.' });
  });

  it('een week die nog moet komen', async () => {
    fout = { code: '23514', message: 'Deze week is nog niet begonnen' };
    expect(await indienen()).toEqual({ ok: false, melding: 'Deze week is nog niet begonnen.' });
  });

  it('een andere 23514 houdt zijn eigen zin', async () => {
    fout = { code: '23514', message: 'Een afvinking van 2026-12-23 valt buiten de week' };
    expect(await afvinken()).toEqual({ ok: false, melding: 'Die dag hoort niet bij deze week.' });

    fout = { code: '23514', message: 'Deze groep vraagt een korte notitie' };
    const uit = await indienen();
    expect(uit.ok ? '' : uit.melding).toContain('Je afronding werd geweigerd.');
  });
});
