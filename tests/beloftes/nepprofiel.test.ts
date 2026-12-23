import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { IK, nepprofiel } from '../browser/nep-app';

/**
 * Het nepprofiel van de browsertests heeft precies de kolommen van `mijn_profiel` — QS8-1033.
 *
 * ⚠️ **De belofte is "een nagebootste sessie kan niets krijgen wat een echte gebruiker niet kan krijgen".** Een
 *    kolom die de view wél teruggeeft en het nepprofiel niet, is in de app `undefined` in plaats van `null`. 📏 Zo
 *    viel `/instellingen/meldingen` om met alleen de nagebootste sessie: `tijdVoorInvoer(undefined)` gooide, en de
 *    app landde op Vandaag. Met een echte profielrij bleef hij staan.
 *
 * ⚠️ **De kolomlijst komt uit de migraties en niet uit `database.types.ts`.** Dat bestand is een afschrift dat
 *    achter kan lopen (QS8-569); de laatste migratie die de view maakt, is wat de database teruggeeft.
 *
 * IJKING, met de hand, 23-12-2026, één mutatie tegelijk in `nepprofiel()`. Gekeken is wélke toets omviel:
 *   A  `reminder_time: null` weg                  -> "heeft elke kolom" rood (ontbreekt `reminder_time`), en de
 *                                                    null-toets rood (2 van 4)
 *   B  een sleutel `bestaat_niet: 1` erbij         -> "heeft geen kolom die mijn_profiel niet heeft" rood (1 van 4)
 *   C  in 0311 een kolom `nieuwe_kolom` in de view -> "heeft elke kolom" rood (ontbreekt `nieuwe_kolom`) (1 van 4)
 */

const MIGRATIES = resolve(__dirname, '..', '..', 'supabase', 'migrations');
const MAAKT_VIEW = /^\s*create\s+(?:or\s+replace\s+)?view\s+public\.mijn_profiel\b[\s\S]*?\bas\s+select\s+([\s\S]*?)\s+from\s+public\.profiles\b/im;

/** De kolommen van `mijn_profiel` volgens de migratie met het hoogste nummer die hem maakt. */
export function kolommenVanMijnProfiel(map = MIGRATIES): { bestand: string; kolommen: string[] } {
  const bestanden = readdirSync(map).filter((b) => /^\d{4}_.*\.sql$/.test(b)).sort();
  for (const bestand of bestanden.reverse()) {
    const treffer = MAAKT_VIEW.exec(readFileSync(join(map, bestand), 'utf8'));
    if (treffer?.[1] === undefined) continue;
    const kolommen = treffer[1]
      .split(',')
      .map((k) => k.replace(/--[^\n]*/g, '').trim())
      .filter((k) => k !== '');
    return { bestand, kolommen };
  }
  throw new Error('geen migratie gevonden die public.mijn_profiel maakt');
}

describe('het nepprofiel naast mijn_profiel (QS8-1033)', () => {
  const { bestand, kolommen } = kolommenVanMijnProfiel();
  const sleutels = Object.keys(nepprofiel(IK));

  it('vindt de kolomlijst in een migratie, en het zijn kale kolomnamen', () => {
    expect(bestand).toMatch(/^\d{4}_/);
    expect(kolommen.length).toBeGreaterThan(20);
    for (const k of kolommen) expect(k, `${bestand}: "${k}" is geen kale kolomnaam`).toMatch(/^[a-z_][a-z0-9_]*$/);
  });

  it('heeft elke kolom van mijn_profiel', () => {
    expect(kolommen.filter((k) => !sleutels.includes(k)), `ontbreekt in nepprofiel(), volgens ${bestand}`).toEqual([]);
  });

  it('heeft geen kolom die mijn_profiel niet heeft', () => {
    expect(sleutels.filter((k) => !kolommen.includes(k)), `niet in mijn_profiel volgens ${bestand}`).toEqual([]);
  });

  it('geeft een lege kolom als null en nooit als undefined', () => {
    expect(Object.values(nepprofiel(IK)).filter((w) => w === undefined)).toEqual([]);
    expect(nepprofiel(IK).reminder_time).toBeNull();
  });
});
