import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * Een tikvlak is `raakminimum()` of niets: geen eigen 44 in `src/` of `app/` — QS8-909.
 *
 * Besluit van Quinten, 14-12-2026: de vormtaal volgt de Status Tracker (32 op een aanraakscherm, geen minimum met
 * een muis, `src/shared/ui/raakmaat.ts`) en dat vervangt de 44 van QS8-705. Een nieuwe `minHeight: 44` of
 * `width: 44` zou die keuze stil terugdraaien.
 *
 * ⚠️ **Wat dit vangt:** alleen de letterlijke stijlwaarde `minHeight|minWidth|width|height: 44`, in code (commentaar
 *    telt niet mee). **Wat niet:** een andere eigen maat (40, 48), een `hitSlop`, een 44 die via een constante
 *    binnenkomt, en de `size={44}` van een Avatar of Pictogram. Het bewaakt dus de terugkeer naar 44, niet de regel
 *    "raakminimum() of niets" (review QS8-909, aandachtspunt; vervolg).
 *
 * ⚠️ **Eén benoemde uitzondering:** `AANRAAK_MIN` in `afvinkcirkel-vorm.ts`, het raakdoel van de afvinkcirkel. Dat
 *    is een constante met een eigen test en valt onder de regelcomponent van QS8-898; het is hier met opzet niet
 *    meegenomen.
 *
 * ⚠️ **Tweede benoemde uitzondering: `RAAKMAAT_TAB` (44) voor de tabs van de navigatie** (K01, besluit Quinten
 *    24-12-2026, QS8-1062). De tabs zijn de dagelijkse handelingen. Hij komt als constante binnen en raakt de regex
 *    dus niet; de toets onderaan houdt hem bij de `Taakbalk`, zodat hij geen algemene maat wordt.
 *
 * IJKING — met de hand, 14-12-2026: `minHeight: raakminimum(...)` in `Taakbalk.tsx` vervangen door `minHeight: 44`
 * -> rood: 'src/shared/ui/Taakbalk.tsx' hieronder (en 'elke menuknop haalt zijn hoogte uit raakminimum()').
 */

const WORTEL = join(__dirname, '..', '..');
const EIGEN_44 = /\b(?:minHeight|minWidth|width|height)\s*:\s*44\b/;

export function eigen44(bron: string): boolean {
  return EIGEN_44.test(zonderCommentaar(bron));
}

function bestanden(map: string): string[] {
  return readdirSync(map, { withFileTypes: true }).flatMap((e) => {
    const pad = join(map, e.name);
    if (e.isDirectory()) return bestanden(pad);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [pad] : [];
  });
}

describe('geen eigen 44 als tikvlak', () => {
  it('de grendel herkent de vormen die hij moet vinden', () => {
    expect(eigen44('knop: { minHeight: 44 }')).toBe(true);
    expect(eigen44('knop: { width: 44, height: 44 }')).toBe(true);
    expect(eigen44('const s = { minWidth:44 };')).toBe(true);
  });

  it('en laat met rust wat hij met rust moet laten', () => {
    expect(eigen44('// minHeight: 44 was de oude maat')).toBe(false);
    expect(eigen44('knop: { minHeight: 440 }')).toBe(false);
    expect(eigen44('knop: { minHeight: raakminimum(Platform.OS, false) }')).toBe(false);
    expect(eigen44('<Avatar size={44} />')).toBe(false);
  });

  it('RAAKMAAT_TAB wordt alleen door de Taakbalk gebruikt (K01, QS8-1062)', () => {
    const gebruikers = ['src', 'app']
      .flatMap((map) => bestanden(join(WORTEL, map)))
      .filter((pad) => /\bRAAKMAAT_TAB\b/.test(zonderCommentaar(readFileSync(pad, 'utf8'))))
      .map((pad) => relative(WORTEL, pad).split(sep).join('/'));
    expect(gebruikers.sort()).toEqual(
      ['src/shared/theme/index.ts', 'src/shared/theme/tokens.ts', 'src/shared/ui/Taakbalk.tsx'],
    );
  });

  for (const map of ['src', 'app']) {
    for (const pad of bestanden(join(WORTEL, map))) {
      const naam = relative(WORTEL, pad).split(sep).join('/');
      it(naam, () => expect(eigen44(readFileSync(pad, 'utf8'))).toBe(false));
    }
  }
});
