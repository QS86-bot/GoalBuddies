import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { CATEGORIEEN, CATEGORIEEN_IN_KEUZEVOLGORDE } from '@/shared/categorieen';
import { PALETSLEUTELS } from '@/shared/theme/tokens';

/**
 * De punten van QS8-1069 die geen tekst in de catalogus zijn: de terugknop op /beoordelen, "Overig" achteraan en de
 * dode token `gridLine`.
 *
 * ⚠️ Zelfde vorm als `beoordelen-bladert-zijwaarts-qs8-1061.test.ts`: de naad is waar het scherm de knop of de lijst
 *    aanroept, dus de test leest de bron van dat scherm en niet een component dat het misschien gebruikt.
 */
const bron = (pad: string) => readFileSync(join(__dirname, '../..', pad), 'utf8');

describe('/beoordelen: één terugknop', () => {
  it('de kop heeft de terugknop en onderaan staat er geen tweede', () => {
    const scherm = zonderCommentaar(bron('app/beoordelen.tsx'));
    expect(scherm).toMatch(/<Screen title=\{t\('beoordeling\.titel'\)\} terug=\{\{ naar: '\/' \}\}>/);
    expect(scherm).not.toMatch(/beoordeling\.terug'/);
    expect(scherm).not.toMatch(/useTerug\(/);
  });
});

describe('"Overig" staat achteraan een vlakke keuzelijst', () => {
  it('de keuzevolgorde is de familievolgorde met "other" als laatste', () => {
    expect(CATEGORIEEN_IN_KEUZEVOLGORDE.at(-1)).toBe('other');
    expect([...CATEGORIEEN_IN_KEUZEVOLGORDE].sort()).toEqual([...CATEGORIEEN].sort());
    expect(CATEGORIEEN_IN_KEUZEVOLGORDE.slice(0, -1)).toEqual(CATEGORIEEN.filter((c) => c !== 'other'));
  });

  it.each(['app/groep/ontdek.tsx', 'src/schermen/groepbeheer/BeheerFormulier.tsx'])(
    '%s bouwt zijn lijst uit de keuzevolgorde',
    (pad) => {
      const scherm = zonderCommentaar(bron(pad));
      expect(scherm).toContain('...CATEGORIEEN_IN_KEUZEVOLGORDE.map(');
      expect(scherm).not.toMatch(/\.\.\.CATEGORIEEN\.map\(/);
    },
  );
});

describe('de dode token gridLine', () => {
  it('staat niet meer in de sleutellijst en niet meer in de bron van de paletten', () => {
    expect(PALETSLEUTELS as readonly string[]).not.toContain('gridLine');
    for (const pad of ['src/shared/theme/tokens.ts', 'src/shared/theme/uiterlijken.ts']) {
      expect(bron(pad)).not.toContain('gridLine');
    }
  });
});
