import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { GOEDKEURING_REDENEN, goedkeuringMeldingen } from '../../src/modules/buddies/goedkeuring-zet';
import { laatsteDefinitie, redenenIn } from './klassement-zet-redenen.test';

vi.mock('../../src/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('../../src/lib/observability', () => ({ reportError: vi.fn() }));

/**
 * Elke weigerreden van `zet_groepsgoedkeuring()` heeft een tekst, en elke tekst een reden — QS8-926 (B66).
 *
 * ⚠️ **Een naad en geen onderdeel.** De database en de meldingentabel zijn elk afzonderlijk correct, en ze lopen uit elkaar
 *    zodra een migratie een reden toevoegt. Deze toets leest de redenen uit de **laatste definitie** van de functie in
 *    `supabase/migrations/` en legt ze naast `GOEDKEURING_REDENEN` én naast de sleutels van `goedkeuringMeldingen()`.
 *    Ook de nieuwe reden van `zet_groepsontdekbaarheid()` (`goedkeuring_uit`) moet in de ontdekt-tekst staan.
 *
 * IJKING (met de hand, 22-12-2026): een reden uit `GOEDKEURING_REDENEN` halen, of een extra `'reason'` in de SQL zetten
 * → 'kent elke reden' valt om.
 */
const MIGRATIES = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));

const bestanden = readdirSync(MIGRATIES)
  .filter((n) => n.endsWith('.sql'))
  .map((naam) => ({ naam, sql: readFileSync(join(MIGRATIES, naam), 'utf8') }));

describe('de weigerredenen van zet_groepsgoedkeuring', () => {
  const lichaam = laatsteDefinitie(bestanden, 'zet_groepsgoedkeuring');

  it('vindt de functie in de migraties', () => {
    expect(lichaam).not.toBeNull();
  });

  it('kent elke reden als tekst, en niets wat de database nooit geeft', () => {
    expect([...GOEDKEURING_REDENEN].sort()).toEqual(redenenIn(lichaam ?? ''));
    expect(Object.keys(goedkeuringMeldingen()).sort()).toEqual(redenenIn(lichaam ?? ''));
  });
});

describe('de nieuwe reden van zet_groepsontdekbaarheid', () => {
  it('staat in de laatste definitie en in de ontdek-teksten', () => {
    const lichaam = laatsteDefinitie(bestanden, 'zet_groepsontdekbaarheid');
    expect(redenenIn(lichaam ?? '')).toContain('goedkeuring_uit');
    const bron = readFileSync(fileURLToPath(new URL('../../src/modules/buddies/ontdekken.ts', import.meta.url)), 'utf8');
    expect(zonderCommentaar(bron)).toContain("reden === 'goedkeuring_uit'");
  });
});
