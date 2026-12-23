import { expect, it, vi } from 'vitest';

import { t } from '../../shared/i18n';

import { deelTaak } from './api';

/**
 * De reden uit `zet_taakzichtbaarheid()` als zin — QS8-1013 (0368).
 *
 * IJKING — met de hand, 23-12-2026: de tak `teamgroep` weg uit `deelmelding()` -> 1 rood, die van 'teamgroep'.
 */
const rpc = vi.hoisted(() => vi.fn());
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

it.each([
  ['teamgroep', 'lijst.niet_in_teamgroep'],
  ['geen_groepsgenoot', 'lijst.geen_groepsgenoot'],
  ['not_found', 'lijst.bestaat_niet'],
  ['iets nieuws', 'lijst.delen_mislukt'],
] as const)('de reden %s krijgt zijn eigen melding', async (reason, sleutel) => {
  rpc.mockResolvedValue({ data: { ok: false, reason }, error: null });
  expect(await deelTaak('taak', 'groep')).toEqual({ ok: false, melding: t(sleutel) });
});
