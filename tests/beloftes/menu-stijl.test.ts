import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { nl } from '../../src/shared/i18n/nl';
import { MENUGROEPEN } from '../../src/shared/ui/tabbladen';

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
 *   c  `<Groepskop>` uit `MenuGroep` halen -> rood: 'kop per groep'
 *   d  `textTransform: 'uppercase'` uit `menukop` -> rood: 'groepskop'
 */
const lees = (pad: string) => zonderCommentaar(readFileSync(join(__dirname, '../..', pad), 'utf8'));
const taakbalk = lees('src/shared/ui/Taakbalk.tsx');
const tekst = lees('src/shared/ui/Text.tsx');

describe('menustijl', () => {
  it('de actieve rand is accent, links, 2 punten', () => {
    expect(taakbalk).toMatch(/borderLeftColor:\s*actief\s*\?\s*c\.accent/);
    expect(taakbalk).toMatch(/borderLeftWidth:\s*2/);
  });

  it('tikvlak: een tab haalt zijn hoogte uit raakminimum() (QS8-909, was 44)', () => {
    expect(taakbalk).toMatch(/styles\.tab,\s*\{\s*minHeight:\s*raakminimum\(/);
  });

  it('geen kleurliteraal in het menu', () => {
    expect(taakbalk).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });

  it('kop per groep: elke groep rendert een Groepskop met haar sleutel', () => {
    expect(taakbalk).toMatch(/<Groepskop>\{t\(groep\.kop\)\}<\/Groepskop>/);
    expect(new Set(MENUGROEPEN.map((g) => g.kop)).size).toBe(MENUGROEPEN.length);
  });

  it('groepskop: 11 punten, hoofdletters, secundaire kleur', () => {
    expect(tekst).toMatch(/groepskop:\s*\{[^}]*fontSize:\s*11[^}]*textTransform:\s*'uppercase'/);
    expect(tekst).toMatch(/Groepskop[\s\S]*?c\.textSecondary/);
  });

  it('de groep met Profiel en Instellingen heet Jij (besluit Quinten, 14-12-2026)', () => {
    expect(nl['tab.menukop_account']).toBe('Jij');
  });
});
