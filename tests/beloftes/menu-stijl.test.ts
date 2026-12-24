import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { nl } from '../../src/shared/i18n/nl';

/**
 * De menustijl van de zijbalk van de Status Tracker — QS8-899.
 *
 * ⚠️ Brontoets: de stijl is alleen in een echte browser te zien (afdrukken in `docs/afdrukken/`). Deze toets
 *    bewaakt wat een refactor stil kan loslaten: de linkerrand in accent, het tikvlak, geen kleurliteraal en
 *    een kop per groep.
 *
 * IJKING — met de hand, 14-12-2026:
 *   a  `borderLeftColor: actief ? c.accent : …` -> `c.border` -> rood: 'actieve rand'
 *   b  `minHeight: raakminimum(...)` bij `styles.tab` naar `minHeight: 44` -> rood: 'tikvlak'
 *
 * K01 (24-12-2026, QS8-1062): het tikvlak van een tab is `RAAKMAAT_TAB` (44); mutatie b hoort daarmee bij
 * `tests/render/onderbalk-qs8-1062.test.ts`.
 *
 * QS8-1037 (23-12-2026): de groepskoppen "Dagelijks" en "Jij" zijn weg, op verzoek van Quinten. De toetsen 'kop per
 * groep', 'groepskop' en 'heet Jij' zijn vervangen door 'geen groepskop'.
 * IJKING — met de hand, 23-12-2026:
 *   e  `<Text accessibilityRole="header">Dagelijks</Text>` terug in de lijst van `Taakbalk` -> rood: 'geen groepskop'
 *   f  `'tab.menukop_account': 'Jij'` terug in nl.ts -> rood: 'geen groepskop'
 */
const lees = (pad: string) => zonderCommentaar(readFileSync(join(__dirname, '../..', pad), 'utf8'));
const taakbalk = lees('src/shared/ui/Taakbalk.tsx');

describe('menustijl', () => {
  it('de actieve rand is accent, links, 2 punten', () => {
    expect(taakbalk).toMatch(/borderLeftColor:\s*actief\s*\?\s*c\.accent/);
    expect(taakbalk).toMatch(/borderLeftWidth:\s*2/);
  });

  it('tikvlak: een tab is minstens RAAKMAAT_TAB hoog (K01, QS8-1062; was raakminimum())', () => {
    expect(taakbalk).toMatch(/minHeight:\s*RAAKMAAT_TAB\b/);
  });

  it('geen kleurliteraal in het menu', () => {
    expect(taakbalk).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });

  it('geen groepskop: geen kop in het menu en geen menukop-sleutel in de catalogus (QS8-1037)', () => {
    expect(taakbalk).not.toMatch(/accessibilityRole="header"|Groepskop/);
    expect(Object.keys(nl).filter((k) => k.startsWith('tab.menukop'))).toEqual([]);
  });
});
