import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { uitdagingMeldingen } from '../../src/modules/buddies/uitdaging';

vi.mock('../../src/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('../../src/lib/observability', () => ({ reportError: vi.fn() }));

/**
 * Elke weigerreden van de twee schrijvers van de uitdaging heeft een eigen zin — QS8-935.
 *
 * ⚠️ **De naad tussen SQL en scherm**, zelfde vorm als `klassement-zet-redenen.test.ts`: een migratie die een reden
 *    toevoegt, valt anders stil terug op "Dat lukte niet".
 */
const MIGRATIES = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));

function redenenVan(functie: string): readonly string[] {
  const kop = `function public.${functie}(`;
  for (const naam of readdirSync(MIGRATIES).filter((n) => n.endsWith('.sql')).sort().reverse()) {
    const sql = readFileSync(join(MIGRATIES, naam), 'utf8');
    const begin = sql.indexOf(`create or replace ${kop}`);
    if (begin === -1) continue;
    const lichaam = sql.slice(begin, sql.indexOf('$function$;', begin));
    return [...lichaam.matchAll(/'reason',\s*'([a-z_]+)'/g)].map((m) => m[1] ?? '');
  }
  return [];
}

describe('de weigerredenen van de groepsuitdaging', () => {
  it('kent elke reden uit de database, en niets wat de database nooit geeft', () => {
    const start = redenenVan('start_groepsuitdaging');
    const stop = redenenVan('stop_groepsuitdaging');
    expect(start.length).toBeGreaterThan(8);
    expect(stop.length).toBeGreaterThan(3);
    expect(Object.keys(uitdagingMeldingen()).sort()).toEqual([...new Set([...start, ...stop])].sort());
  });
});
