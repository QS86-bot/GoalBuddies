import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchGroepsdagzetten } from '../completions/dagzet-groep';
import { fetchUitdaging } from './uitdaging';
import { meldbareUitdaging } from './uitdaging-vorm';

const rpc = vi.fn();
const reportError = vi.fn();
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: (...args: unknown[]) => reportError(...args) }));

/**
 * Een lid zonder naam in een groep — QS8-1074, migratie 0447, security-review M1 en M2.
 *
 * Wie in stap 3 van 0447 zijn naam kwijtraakte, blijft lid. De RPC's geven dan `null` als naam. De belofte gaat over
 * de groep eromheen: één zo'n lid breekt de lijst van de anderen niet, en wat hij schrijft blijft te melden.
 *
 * ⚠️ Ijking (24-12-2026, met de hand): `naam: z.string()` terug in `dagzet-groep.ts` → de eerste toets valt om;
 *    de `transform` uit `uitdaging.ts` weg → de tweede valt om (geen meldknop).
 */
describe('een lid zonder naam (QS8-1074)', () => {
  beforeEach(() => {
    rpc.mockReset();
    reportError.mockReset();
  });

  it('breekt de Dagzetten van de groep niet, en heet daar "Nog geen naam"', async () => {
    rpc.mockResolvedValue({
      data: [
        { id: 'd1', naam: 'Anna', local_date: '2026-12-24', body: 'Gelopen', van_mij: false },
        { id: 'd2', naam: null, local_date: '2026-12-24', body: 'Gelezen', van_mij: false },
      ],
      error: null,
    });
    const uit = await fetchGroepsdagzetten('g1');
    expect(uit.rijen.map((r) => r.naam)).toEqual(['Anna', 'Nog geen naam']);
  });

  it('wat hij als afspraak schrijft, blijft te melden', async () => {
    const actief = { id: 'u1', starts_on: '2026-12-21', ends_on: '2026-12-31', regels: 'Elke dag lopen', schrijver: null, van_mij: false };
    rpc.mockResolvedValue({ data: { actief: { ...actief, schrijver_bestaat: true }, laatste: null }, error: null });
    const stand = await fetchUitdaging('g1');
    expect(stand.actief?.schrijver).toBe('Nog geen naam');
    expect(meldbareUitdaging({ soort: 'loopt', uitdaging: stand.actief! } as Parameters<typeof meldbareUitdaging>[0])).toBe('u1');
  });

  it('maar een schrijver die geen account meer heeft, blijft een oud-lid zonder meldknop', async () => {
    const actief = { id: 'u1', starts_on: '2026-12-21', ends_on: '2026-12-31', regels: 'Elke dag lopen', schrijver: null, van_mij: false };
    rpc.mockResolvedValue({ data: { actief: { ...actief, schrijver_bestaat: false }, laatste: null }, error: null });
    const stand = await fetchUitdaging('g1');
    expect(stand.actief?.schrijver).toBeNull();
    expect(meldbareUitdaging({ soort: 'loopt', uitdaging: stand.actief! } as Parameters<typeof meldbareUitdaging>[0])).toBeNull();
  });
});
