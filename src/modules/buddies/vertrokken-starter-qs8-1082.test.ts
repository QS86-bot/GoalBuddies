import { beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../shared/i18n';
import { fetchUitdaging } from './uitdaging';
import { meldbareUitdaging } from './uitdaging-vorm';

const rpc = vi.fn();
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

/**
 * Een vertrokken starter heet "Een oud-lid", en zijn afspraak blijft te melden — QS8-1082, migratie 0449.
 *
 * De database geeft voor een vertrokken starter `schrijver: null` met `schrijver_vertrokken: true`. Deze toets eist
 * de vier toestanden die de client daaruit leest, en dat de meldknop blijft waar het account nog bestaat (besluit
 * Quinten 30-12). Wat de database teruggeeft, staat in `tests/rls/uitdaging-vertrokken-starter-qs8-1082.test.ts`.
 *
 * 📏 IJKING (30-12-2026): in `schrijverNaam()` de regel `if (vertrokken) …` weggehaald maakte de eerste toets rood
 *    ("Nog geen naam" in plaats van "Een oud-lid"); `vertrokken` als `null` laten teruggeven maakte de meldknoptoets rood.
 */
const basis = { id: 'u1', starts_on: '2026-12-28', ends_on: '2027-01-24', regels: 'Elke week plannen', van_mij: false };

async function lees(velden: Record<string, unknown>) {
  rpc.mockResolvedValue({ data: { actief: { ...basis, ...velden }, laatste: null }, error: null });
  const stand = await fetchUitdaging('g1');
  const a = stand.actief!;
  return { schrijver: a.schrijver, meldbaar: meldbareUitdaging({ soort: 'loopt', uitdaging: a } as Parameters<typeof meldbareUitdaging>[0]) };
}

describe('de schrijver van een afspraak (QS8-1082)', () => {
  beforeEach(() => rpc.mockReset());

  it('vertrokken: "Een oud-lid", en de afspraak blijft te melden', async () => {
    expect(await lees({ schrijver: null, schrijver_bestaat: true, schrijver_vertrokken: true })).toEqual({
      schrijver: t('algemeen.oud_lid'),
      meldbaar: 'u1',
    });
  });

  it('nog lid met naam: de naam', async () => {
    expect(await lees({ schrijver: 'Anna', schrijver_bestaat: true, schrijver_vertrokken: false })).toEqual({
      schrijver: 'Anna',
      meldbaar: 'u1',
    });
  });

  it('nog lid zonder naam: "Nog geen naam" (0447), te melden', async () => {
    const uit = await lees({ schrijver: null, schrijver_bestaat: true, schrijver_vertrokken: false });
    expect(uit.schrijver).not.toBe(t('algemeen.oud_lid'));
    expect(uit.meldbaar).toBe('u1');
  });

  it('geen account meer: geen naam en geen meldknop (0398), ook zonder de nieuwe sleutel', async () => {
    expect(await lees({ schrijver: null, schrijver_bestaat: false })).toEqual({ schrijver: null, meldbaar: null });
  });
});
