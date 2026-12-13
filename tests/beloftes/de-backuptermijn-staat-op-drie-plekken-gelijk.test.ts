import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als `deploy-htaccess.test.ts`.
import { BEWAARTERMIJN_DAGEN, verlopenDumps } from '../../scripts/db-dump.mjs';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

/**
 * De back-uptermijn bij Account verwijderen klopt met wat er met de dumps gebeurt — QS8-859.
 *
 * ⚠️⚠️ **De belofte zit op de naad tussen drie plekken**, en geen ervan alleen houdt hem (regel 18, vraag 1).
 *    De gebruiker leest *"Een kopie in onze back-up wordt na 30 dagen gewist"* (besluit Quinten, 07-12-2026).
 *    Dat klopt alleen als `docs/DEPLOY.md` die termijn voorschrijft en `npm run db:dump` op dezelfde termijn meldt.
 *    Verandert één van de drie, dan belooft de app iets anders dan er gebeurt.
 *
 * ⚠️ De sleutel en de catalogus, niet het scherm (regel 18, vraag 4). En de oude belofte mag niet terugkomen:
 *    "er is geen back-up" was onwaar zolang er vóór elke migratie een dump gemaakt wordt.
 *
 * IJKING — met de hand, 07-12-2026, één mutatie per grendel:
 *   V1 nl "na 30 dagen" -> "na 60 dagen"                 -> rood: 'nl noemt de termijn …'
 *   V2 en "after 30 days" -> "after 60 days"             -> rood: 'en noemt de termijn …'
 *   V3 BEWAARTERMIJN_DAGEN = 60                          -> rood: 'nl noemt de termijn …', 'en noemt …', 'DEPLOY schrijft …',
 *                                                            'verlopenDumps …' (vier: de constante voedt alle vier)
 *   V4 DEPLOY "na 30 dagen wissen" -> "na 60 dagen wissen" -> rood: 'DEPLOY schrijft de termijn voor'
 *   V5 nl terug naar "Er is geen back-up …"              -> rood: 'belooft niet dat er geen back-up is', 'nl noemt …'
 *   V6 `< grens` -> `<= grens` in verlopenDumps()        -> rood: 'verlopenDumps telt een dump van precies de termijn niet mee'
 *   V7 de hele stap in DEPLOY tussen `<!--` en `-->`      -> rood: 'DEPLOY schrijft de termijn voor …'
 */

const sleutel = 'profiel.backup_termijn' as const;
// ⚠️ Markdown verstopt tekst alleen in `<!-- … -->`; die knip staat op de leesplek, zodat een uitgecommentarieerde
//    stap deze toets niet tevreden stelt (belofteknip:controle, QS8-568). Geijkt als V7 hierboven.
const DEPLOY = readFileSync('docs/DEPLOY.md', 'utf8').replace(/<!--[\s\S]*?-->/g, '');

describe('de back-uptermijn staat op drie plekken gelijk — QS8-859', () => {
  it('nl noemt de termijn, letterlijk zoals besloten', () => {
    expect(nl[sleutel]).toBe(
      `Je gegevens verdwijnen direct uit de app. Een kopie in onze back-up wordt na ${BEWAARTERMIJN_DAGEN} dagen gewist.`,
    );
  });

  it('en noemt de termijn, met dezelfde inhoud', () => {
    expect(en[sleutel]).toMatch(/disappears from the app immediately/);
    expect(en[sleutel]).toContain(`after ${BEWAARTERMIJN_DAGEN} days`);
    expect(en[sleutel]).toMatch(/backup/);
  });

  it('DEPLOY schrijft de termijn voor, met waar, wie en hoe te controleren', () => {
    const kop = `#### Bewaartermijn: na ${BEWAARTERMIJN_DAGEN} dagen wissen`;
    expect(DEPLOY).toContain(kop);
    const stap = DEPLOY.slice(DEPLOY.indexOf(kop), DEPLOY.indexOf('### 2.2'));
    expect(stap).toContain('**Waar ze staan:**');
    expect(stap).toContain('**Wie wist:**');
    expect(stap).toContain('**Controleren dat het gebeurd is:**');
    expect(stap).toContain('`profiel.backup_termijn`');
  });

  it('belooft niet dat er geen back-up is', () => {
    expect(Object.keys(nl)).not.toContain('profiel.geen_backup');
    for (const zin of [nl[sleutel], en[sleutel]]) {
      expect(zin).not.toMatch(/geen back-?up|no backup/i);
    }
  });

  it('verlopenDumps meldt precies de dumps over de termijn, op de naam', () => {
    const nu = Date.UTC(2026, 11, 31, 12, 0);
    const namen = [
      'goalbuddies-2026-12-01-11-59.sql', // 30 dagen en 1 minuut
      'goalbuddies-2026-12-01-12-01.sql', // net binnen
      'goalbuddies-2026-11-01-09-15.sql',
      'iets-anders.sql',
    ];
    expect(verlopenDumps(namen, nu)).toEqual(['goalbuddies-2026-12-01-11-59.sql', 'goalbuddies-2026-11-01-09-15.sql']);
  });

  it('verlopenDumps telt een dump van precies de termijn niet mee', () => {
    const nu = Date.UTC(2026, 11, 31, 12, 0);
    expect(verlopenDumps(['goalbuddies-2026-12-01-12-00.sql'], nu)).toEqual([]);
  });
});
