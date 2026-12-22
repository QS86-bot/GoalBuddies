import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MIJLPAAL_TERUG_UREN, TERUGZET_WEIGERINGEN, terugzetstand } from '../../src/modules/goals/mijlpalen';
import { freezeNow, unfreezeNow } from '../../src/shared/time';

/**
 * Het scherm en de database zijn het eens over het terugzetvenster — QS8-919.
 *
 * ⚠️ De naad: de knop volgt een getal in TypeScript, de weigering een getal in
 *    0367. Lopen die uiteen, dan staat er een knop die niet werkt, en zijn beide
 *    kanten op zichzelf groen.
 */
// Alleen om React Native buiten deze test te houden; er gaat geen verzoek uit.
vi.mock('../../src/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('../../src/lib/observability', () => ({ reportError: () => undefined }));

const migratie = readFileSync(
  'supabase/migrations/0367_een_gehaalde_mijlpaal_mag_een_dag_terug.sql',
  'utf8',
);

describe('het terugzetvenster van een mijlpaal', () => {
  afterEach(() => unfreezeNow());

  it('is op het scherm even lang als in de database', () => {
    const uren = [...migratie.matchAll(/interval '(\d+) hours'/g)].map((m) => Number(m[1]));
    expect(uren).toEqual([MIJLPAAL_TERUG_UREN]);
  });

  it.each(TERUGZET_WEIGERINGEN)('herkent precies één weigering aan "$fragment"', ({ fragment }) => {
    const meldingen = [...migratie.matchAll(/raise exception '([^']+)'/g)].map((m) => m[1] ?? '');
    expect(meldingen.filter((m) => m.includes(fragment))).toHaveLength(1);
  });

  it('staat open tot 24 uur en is daarna dicht', () => {
    freezeNow(new Date('2026-12-22T12:00:00Z'));
    expect(terugzetstand({ completed_at: '2026-12-21T12:01:00Z' }, 'active')).toBe('kan');
    expect(terugzetstand({ completed_at: '2026-12-21T11:59:00Z' }, 'active')).toBe('verlopen');
    expect(terugzetstand({ completed_at: null }, 'active')).toBe('verlopen');
  });

  it('is dicht onder een afgerond doel, ook meteen', () => {
    freezeNow(new Date('2026-12-22T12:00:00Z'));
    expect(terugzetstand({ completed_at: '2026-12-22T11:59:00Z' }, 'completed')).toBe('doel_afgerond');
  });
});
