import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Een por hangt niet aan iemands week — QS8-928, domeinregel 7.
 *
 * ⚠️ **De belofte:** of iemand porbaar is, of een por lukt en wat er op het scherm staat, vertelt niets over een gemiste
 *    of gehaalde week. Leest de database of het scherm de voortgang, dan wordt de knop zelf het signaal.
 *
 * ⚠️ Zwakker dan een gedragstest en met opzet ernaast: hij wordt ook rood bij een nieuwe lezing die nog geen gevolg
 *    heeft. IJKING (22-12-2026): `from weekly_goals` in `porbare_leden()` gezet → rood.
 */
const VOORTGANG = /weekly_goals|completions|points_ledger|streak|reeks|week_pas|weekpas|cycle|adempauze/i;

const zonderCommentaar = (bron: string) => bron.replace(/^\s*(--|\*|\/\/|\/\*).*$/gm, '');
const lees = (pad: string) => zonderCommentaar(readFileSync(pad, 'utf8'));

describe('een por leest niemands voortgang', () => {
  it('in de database', () => {
    const map = 'supabase/migrations';
    const migraties = readdirSync(map).filter((f) => /function public\.(por|porbare_leden|mijn_porren)\b/.test(lees(join(map, f))));
    expect(migraties.length).toBeGreaterThan(0);
    for (const f of migraties) expect(lees(join(map, f)), f).not.toMatch(VOORTGANG);
  });

  it.each(['src/schermen/porren/PorKnop.tsx', 'src/schermen/porren/PorKaart.tsx', 'src/modules/buddies/porren.ts'])(
    'in %s',
    (pad) => {
      expect(lees(pad)).not.toMatch(VOORTGANG);
    },
  );
});
