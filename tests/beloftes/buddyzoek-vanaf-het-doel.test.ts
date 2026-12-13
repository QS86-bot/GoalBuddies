import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

const WORTEL = join(__dirname, '..', '..');

/**
 * Wie buddy's zocht, vindt de stand terug vanaf zijn doel — QS8-233.
 *
 * ⚠️⚠️ **De belofte is een eigenschap van de keten, niet van één scherm.**
 *    QS8-643 bouwde de stand "verlopen" met een weg verder, en elk onderdeel
 *    klopte. Maar `/doel/samen` opende alleen direct na het aanmaken van een doel
 *    en via de terugweg uit `/groep/nieuw`. Wie op dag 14 terugkwam, vond het
 *    nergens (regel 18, vraag 5). `schermingang:controle` bleef groen, want de
 *    route hád een ingang. Deze toets eist de ingang op de plek waar je je doel
 *    terugvindt: het doeldetail.
 *
 * ⚠️ **Wat deze toets niet kan.** Hij leest bron en voert niets uit; er is in dit
 *    project geen renderer voor schermen (zie `buddyzoek-ook-zonder-groep.test.ts`).
 *    Hij grijpt dus naar een plek (regel 18, vraag 4): verhuist de regel naar een
 *    ander bestand, dan verhuist deze toets mee.
 *
 * Met de hand gebroken (06-12-2026), één mutatie per grendel, en telkens werd
 * precies de genoemde toets rood:
 *   - `<BuddyzoekRegel …/>` uit `app/doel/[id].tsx` → "het doeldetail rendert…";
 *   - `vanMij &&` uit de `toon`-toets → "alleen de eigenaar…";
 *   - de knop binnen de `AsyncView` → "de knop staat buiten…";
 *   - `router.push(SAMEN)` in `BuddyzoekRegel.tsx` → "geen kaal /doel/samen…";
 *   - de knop "Nieuwe groep maken" uit `Verlopen` → "de verlopen stand…".
 */

function bron(...pad: string[]): string {
  return zonderCommentaar(readFileSync(join(WORTEL, ...pad), 'utf8'));
}

function bestanden(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) return bestanden(pad);
    return /\.tsx?$/.test(naam) && !/\.test\.tsx?$/.test(naam) ? [pad] : [];
  });
}

/** Het lichaam van één functie op het hoogste niveau, tot de eerstvolgende `}` op kolom 0. */
function lichaam(tekst: string, kop: string): string {
  const start = tekst.indexOf(kop);
  if (start < 0) throw new Error(`niet gevonden: ${kop}`);
  const eind = tekst.indexOf('\n}\n', start);
  return tekst.slice(start, eind < 0 ? undefined : eind);
}

const REGEL = bron('src', 'schermen', 'doel', 'BuddyzoekRegel.tsx');

describe('de buddyzoekregel op het doeldetail', () => {
  it('het doeldetail rendert de regel, met de eigenaarstoets', () => {
    const detail = bron('app', 'doel', '[id].tsx');
    expect(detail).toMatch(/<BuddyzoekRegel\b[^>]*\bvanMij=\{d\.owner_id === userId\}/);
  });

  it('alleen de eigenaar en alleen een actief doel: een groepsgenoot ziet niets', () => {
    expect(REGEL).toMatch(/const toon = vanMij && doelStatus === 'active'/);
    expect(REGEL).toMatch(/if \(!toon \|\| sleutel === null\) return null;/);
  });

  it('de knop staat buiten de AsyncView, zodat hij ook bij een fout blijft', () => {
    const sluit = REGEL.indexOf('</AsyncView>');
    const knop = REGEL.indexOf('router.push(naarSamen(goalId))');
    expect(sluit).toBeGreaterThan(-1);
    expect(knop).toBeGreaterThan(sluit);
  });
});

describe('geen kaal /doel/samen', () => {
  // ⚠️ Zonder `?doel=` rendert `/doel/samen` geen buddyzoekkaart (`doelId === ''`):
  //    de route opent, en de stand is toch onvindbaar.
  it('elke navigatie naar het scherm draagt een doel', () => {
    const kaal: string[] = [];
    for (const pad of [...bestanden(join(WORTEL, 'app')), ...bestanden(join(WORTEL, 'src', 'schermen'))]) {
      const tekst = zonderCommentaar(readFileSync(pad, 'utf8'));
      const treffers = [
        ...tekst.matchAll(/router\.(?:push|replace)\(\s*SAMEN\s*\)/g),
        ...tekst.matchAll(/router\.(?:push|replace)\(\s*['`"]\/doel\/samen(?!\?doel=)/g),
      ];
      if (treffers.length > 0) kaal.push(relative(WORTEL, pad));
    }
    expect(kaal).toEqual([]);
  });
});

describe('de verlopen stand biedt ook een eigen groep', () => {
  it('Verlopen heeft een knop naar /groep/nieuw met het doel erbij', () => {
    const verlopen = lichaam(bron('app', 'doel', 'samen.tsx'), 'function Verlopen(');
    expect(verlopen).toContain('/groep/nieuw?doel=${encodeURIComponent(doelId)}');
    expect(verlopen).toContain("t('samen.nieuwe_groep')");
  });
});
