import { beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../shared/i18n';
import { fetchOpenstaandeMeldingen, onderwerpNaam } from './veiligheid';

const rpc = vi.fn();
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

/**
 * De naam boven een melding — QS8-1089, migratie 0449.
 *
 * De database geeft voor een onderwerp dat geen lid meer is `onderwerp_naam: null` met `onderwerp_vertrokken: true`.
 * Deze toets eist "Een oud-lid" daarvoor, "Nog geen naam" voor een lid zonder naam (0447), en dat een server zonder
 * 0449 (de kolom ontbreekt) niemand vertrokken maakt. Wat de database teruggeeft, staat in
 * `tests/rls/melding-vertrokken-onderwerp-qs8-1089.test.ts`.
 *
 * 📏 IJKING (30-12-2026): in `onderwerpNaam()` de tak `onderwerp_vertrokken ?` weggehaald maakte de eerste toets rood;
 *    in de brug `=== true` vervangen door `!== false` maakte de laatste rood.
 */
const basis = {
  id: 'm1', group_id: 'g1', groepsnaam: 'Hardlopers', subject_id: 'u1', reden: 'spam', toelichting: null,
  bericht_kopie: null, status: 'open', created_at: '2026-12-30T10:00:00Z', meldingen_over_onderwerp: 1,
  via_escalatie: false, soort: 'uitdaging',
};

describe('de naam boven een melding (QS8-1089)', () => {
  beforeEach(() => rpc.mockReset());

  it('vertrokken: "Een oud-lid"', async () => {
    rpc.mockResolvedValue({ data: [{ ...basis, onderwerp_naam: null, onderwerp_vertrokken: true }], error: null });
    const [m] = await fetchOpenstaandeMeldingen();
    expect(onderwerpNaam(m!)).toBe(t('algemeen.oud_lid'));
  });

  it('nog lid met naam: de naam', async () => {
    rpc.mockResolvedValue({ data: [{ ...basis, onderwerp_naam: 'Anna', onderwerp_vertrokken: false }], error: null });
    const [m] = await fetchOpenstaandeMeldingen();
    expect(onderwerpNaam(m!)).toBe('Anna');
  });

  it('nog lid zonder naam: "Nog geen naam", niet "Een oud-lid"', async () => {
    rpc.mockResolvedValue({ data: [{ ...basis, onderwerp_naam: null, onderwerp_vertrokken: false }], error: null });
    const [m] = await fetchOpenstaandeMeldingen();
    expect(onderwerpNaam(m!)).toBe(t('naam.nog_geen'));
  });

  it('een server zonder 0449 (geen kolom): niemand is vertrokken', async () => {
    rpc.mockResolvedValue({ data: [{ ...basis, onderwerp_naam: 'Anna' }], error: null });
    const [m] = await fetchOpenstaandeMeldingen();
    expect(m!.onderwerp_vertrokken).toBe(false);
  });
});
