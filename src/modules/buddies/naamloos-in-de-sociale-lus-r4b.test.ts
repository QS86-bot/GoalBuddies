import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchGroepskaartSignalen } from './groepskaart';
import { fetchMijnPorantwoorden } from './porantwoord';
import { fetchMijnGroepsuitnodigingen } from './profiel-uitnodiging';

const rpc = vi.fn();
const reportError = vi.fn();
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: (...args: unknown[]) => reportError(...args) }));
vi.mock('../auth/avatar', () => ({
  tekenAvatars: async () => new Map(),
  metGetekendeAvatars: async (rijen: unknown) => rijen,
}));

/**
 * Een lid zonder naam in de sociale lus — de naad tussen QS8-1074 (0447) en QS8-1065/QS8-1066 (0441, 0442, 0445),
 * batch R4b.
 *
 * Elk onderdeel klopte los: QS8-1065 en QS8-1066 lazen een naam als verplichte tekst, omdat `profiles.display_name`
 * NOT NULL was toen ze gebouwd werden. QS8-1074 maakte hem nullable. Samen faalde de hele lading op één lid zonder naam:
 * de groepskaart verloor haar gezichten, de gever zag geen enkel antwoord op zijn porren, en de lijst met uitnodigingen
 * werd een laadfout. De belofte is die van QS8-1074: zo iemand heet "Nog geen naam", en de rest blijft staan.
 *
 * ⚠️ Ijking (24-12-2026, met de hand): `.nullable()` per schema weggehaald → telkens alleen de toets van dát schema
 *    valt om.
 */
describe('een lid zonder naam in de sociale lus (batch R4b)', () => {
  beforeEach(() => {
    rpc.mockReset();
    reportError.mockReset();
  });

  it('houdt de gezichten op de groepskaart', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          group_id: 'g1',
          leden: [
            { display_name: 'Anna', avatar_url: null },
            { display_name: null, avatar_url: null },
          ],
          laatste_bericht_op: null,
          laatste_applaus_op: null,
        },
      ],
      error: null,
    });
    const uit = await fetchGroepskaartSignalen(['g1']);
    expect(uit.get('g1')?.leden.map((l) => l.naam)).toEqual(['Anna', 'Nog geen naam']);
    expect(reportError).not.toHaveBeenCalled();
  });

  it('toont het antwoord op een por van iemand zonder naam', async () => {
    rpc.mockResolvedValue({
      data: [
        { id: 'p1', ontvanger_id: 'u1', display_name: null, avatar_url: null, antwoord: 'bedankt' },
        { id: 'p2', ontvanger_id: 'u2', display_name: 'Bram', avatar_url: null, antwoord: 'ik_ga_ervoor' },
      ],
      error: null,
    });
    const uit = await fetchMijnPorantwoorden();
    expect(uit.map((a) => a.display_name)).toEqual(['Nog geen naam', 'Bram']);
  });

  it('houdt een uitnodiging van iemand zonder naam in de lijst', async () => {
    rpc.mockResolvedValue({
      data: [{ id: 'i1', groepsnaam: 'Woensdagclub', uitnodiger_voornaam: null, created_at: '2026-12-24T10:00:00Z' }],
      error: null,
    });
    const uit = await fetchMijnGroepsuitnodigingen();
    expect(uit.map((u) => u.uitnodigerVoornaam)).toEqual(['Nog geen naam']);
  });
});
