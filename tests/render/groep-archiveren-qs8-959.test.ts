// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import type { BeheerContext } from '@/schermen/groepbeheer';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De bevestiging van archiveren en terughalen noemt wat er vervalt — QS8-959 (MC6), op de naad: de echte kaart met de echte
 * poort. Dat de database het ook echt laat vervallen staat in `tests/rls/klassement-vanaf-ja.test.ts`.
 *
 * IJKING (met de hand, 23-12-2026): `metVervalt(` om `groepHeropenen` weghalen -> de rijen met `archived` rood; in
 * `vervaltBijArchiveren` de teamtoets weg -> 'team' rood; `leesVanafJa` omkeren -> 'nieuwe regel' en 'oude regel' rood.
 */
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/buddies', async () => ({
  ...(await vi.importActual<object>('@/modules/buddies/klassement-poort')),
  archiveerGroep: vi.fn(),
  heropenGroep: vi.fn(),
}));

const groep = {
  id: 'g-1',
  status: 'active',
  automatisch: false,
  organization_id: null as string | null,
  klassement_aan: true,
  ontdekbaar: false,
  ooit_vindbaar: false,
  klassement_vanaf_ja: true,
};

async function bevestiging(anders: Partial<typeof groep>): Promise<string> {
  const { StatusKaart } = await import('@/schermen/groepbeheer/StatusKaart');
  const ctx = { groep: { ...groep, ...anders }, meldingen: {}, bijwerken: vi.fn(), vervang: vi.fn() } as unknown as BeheerContext;
  const kaart = await renderScherm(() => createElement(StatusKaart, { ctx }));
  await kaart.klik(t(anders.status === 'archived' ? 'beheer.heropenen' : 'beheer.archiveren'));
  return kaart.tekst();
}

afterEach(() => ruimAllesOp());

describe.each(['active', 'archived'])('een groep die %s is', (status) => {
  const hele = t('beheer.archief_opnieuw');
  const halve = t('beheer.archief_opnieuw_oud');

  it('nieuwe regel: opnieuw kiezen, en het klassement begint opnieuw', async () => {
    expect(await bevestiging({ status })).toContain(hele);
  });

  it('oude regel: opnieuw kiezen, maar het klassement loopt door', async () => {
    const tekst = await bevestiging({ status, klassement_vanaf_ja: false });
    expect(tekst).toContain(halve);
    expect(tekst).not.toContain(hele);
  });

  it.each([
    ['team', { organization_id: 'o-1' }],
    ['automatisch', { automatisch: true }],
    ['ooit vindbaar', { ooit_vindbaar: true }],
  ])('%s: daar is geen antwoord dat kan vervallen', async (_naam, anders) => {
    expect(await bevestiging({ status, ...anders })).not.toContain(halve.slice(0, 20));
  });
});
