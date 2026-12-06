import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { weekpasAchterafMeldingen } from '../../src/modules/goals/weekpas-achteraf';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';
import { zetTaal } from '../../src/shared/i18n';

vi.mock('../../src/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('../../src/lib/observability', () => ({ reportError: vi.fn() }));

/**
 * Elke weigerreden van `zet_weekpas_achteraf_in()` heeft een eigen tekst, in beide talen — QS8-827.
 *
 * ⚠️ **Een naad en geen onderdeel.** De database en de meldingentabel zijn elk afzonderlijk correct en lopen uit
 *    elkaar zodra een migratie een reden toevoegt: de gebruiker leest dan de algemene "mislukt" waar een uitleg
 *    hoort. Deze toets leest de redenen uit de **laatste definitie** van de functie in `supabase/migrations/`,
 *    zelfde vorm als `klassement-zet-redenen.test.ts`. Migratie 0346 sluit de functie af met `$$;` en niet met
 *    `$function$;`; de afsluiter staat hier dus als parameter.
 *
 * IJKING (met de hand, 06-12-2026): de regel van `geen_weekpas` uit `weekpasAchterafMeldingen()` halen liet 'kent elke
 * reden' én de schermtoets `tests/render/weekpas-achteraf.test.ts` ('toont de eigen tekst van de weigering') omvallen.
 * De taalcontrole en een reden toevoegen aan de SQL zijn niet met de hand gebroken.
 */
const MIGRATIES = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));

export function redenenIn(sql: string): readonly string[] {
  return [...new Set([...sql.matchAll(/'reason',\s*'([a-z_]+)'/g)].map((m) => m[1] ?? ''))].sort();
}

/** Het lichaam van de laatste definitie van een functie, tot de afsluiter van die migratie. */
export function laatsteDefinitie(
  bestanden: readonly { naam: string; sql: string }[],
  functie: string,
  afsluiters: readonly string[] = ['$function$;', '$$;'],
): string | null {
  const kop = `function public.${functie}(`;
  for (const { sql } of [...bestanden].sort((a, b) => b.naam.localeCompare(a.naam))) {
    const begin = sql.indexOf(kop);
    if (begin === -1) continue;
    // De eerste afsluiter ná het begin van de functie, van welke soort ook.
    const einden = afsluiters.map((a) => sql.indexOf(a, begin)).filter((i) => i !== -1);
    return sql.slice(begin, einden.length === 0 ? undefined : Math.min(...einden));
  }
  return null;
}

describe('laatsteDefinitie', () => {
  it('neemt de hoogste migratie, en knipt bij `$$;` én `$function$;`', () => {
    const uit = laatsteDefinitie(
      [
        { naam: '0001_a.sql', sql: "function public.f( 'reason', 'oud' $$;" },
        { naam: '0009_b.sql', sql: "function public.f( 'reason', 'nieuw' $$; 'reason', 'erna'" },
      ],
      'f',
    );
    expect(redenenIn(uit ?? '')).toEqual(['nieuw']);
    expect(redenenIn(laatsteDefinitie([{ naam: '1.sql', sql: "function public.f( 'reason', 'a' $function$; 'reason', 'b'" }], 'f') ?? '')).toEqual(['a']);
  });
});

describe('de weigerredenen van zet_weekpas_achteraf_in', () => {
  const bestanden = readdirSync(MIGRATIES)
    .filter((n) => n.endsWith('.sql'))
    .map((naam) => ({ naam, sql: readFileSync(join(MIGRATIES, naam), 'utf8') }));
  const lichaam = laatsteDefinitie(bestanden, 'zet_weekpas_achteraf_in');

  it('vindt de functie in de migraties', () => {
    expect(lichaam).not.toBeNull();
    expect(redenenIn(lichaam ?? '')).toContain('geen_weekpas');
  });

  it('kent elke reden als tekst, en niets wat de database nooit geeft', () => {
    expect(Object.keys(weekpasAchterafMeldingen()).sort()).toEqual(redenenIn(lichaam ?? ''));
  });

  it('heeft elke tekst in beide talen, en geen tekst valt terug op zijn sleutel', () => {
    for (const taal of ['nl', 'en'] as const) {
      zetTaal(taal);
      for (const tekst of Object.values(weekpasAchterafMeldingen())) {
        expect(tekst).not.toMatch(/^[a-z_]+\.[a-z_]+$/);
        expect(tekst.length).toBeGreaterThan(0);
      }
    }
    zetTaal('nl');
    const sleutels = Object.keys(nl).filter((k) => k.startsWith('weekpas.achteraf_'));
    expect(sleutels.length).toBeGreaterThan(0);
    for (const sleutel of sleutels) expect(en).toHaveProperty([sleutel]);
  });
});
