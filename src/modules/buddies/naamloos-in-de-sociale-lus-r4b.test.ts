import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchBevestigingen } from '../completions/bevestigingen';
import { fetchGroepskaartSignalen } from './groepskaart';
import { fetchMijnPorantwoorden } from './porantwoord';
import { beantwoordGroepsuitnodiging, fetchMijnGroepsuitnodigingen } from './profiel-uitnodiging';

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
 * Sinds de security-review van de batch ook B1 en B2: een beoordelaar zonder naam is geen oud-lid
 * (`beoordelaar_bestaat`, 0447), en wie zonder naam een uitnodiging aanneemt, hoort dat hij eerst een naam kiest.
 *
 * ⚠️ Ijking (24-12-2026, met de hand): `.nullable()` per schema weggehaald → telkens alleen de toets van dát schema
 *    valt om; `rij.beoordelaar_bestaat ?` weggehaald → de toets van B1 valt om; de regel met `naam_ontbreekt` weg →
 *    de toets van B2 valt om.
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

  it('noemt een beoordelaar zonder naam niet een oud-lid (B1)', async () => {
    const rij = { weekly_goal_id: 'w1', avatar_url: null, zin: null, bevestigd_op: '2026-12-24T10:00:00Z' };
    rpc.mockResolvedValue({
      data: [
        { ...rij, naam: null, beoordelaar_bestaat: true },
        { ...rij, naam: null, beoordelaar_bestaat: false },
        // Een server vóór 0447 stuurt de vlag niet mee; daar is null altijd een oud-lid.
        { ...rij, naam: null },
      ],
      error: null,
    });
    const uit = await fetchBevestigingen(['w1']);
    expect(uit.map((b) => b.naam)).toEqual(['Nog geen naam', null, null]);
    expect(reportError).not.toHaveBeenCalled();
  });

  it('zegt bij een uitnodiging zonder naam dat er eerst een naam moet komen, zonder storing (B2)', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'naam_ontbreekt', code: 'P0001' } });
    expect(await beantwoordGroepsuitnodiging('i1', true)).toEqual({ ok: false, reden: 'naam_ontbreekt' });
    expect(reportError).not.toHaveBeenCalled();
  });
});
