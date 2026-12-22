import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Lid worden vraagt een eigen tik — QS8-964.
 *
 * Wie `neemDeel` importeert, kan iemand lid maken. Dat zijn twee schermen met een knop, en hun
 * gedrag staat onder een render- en een browsertest. Komt er een derde bij, dan zegt deze toets
 * dat er iemand moet nakijken of daar getikt wordt.
 */
const WORTEL = join(__dirname, '..', '..');
const MET_KNOP = ['app/groep/deelnemen.tsx', 'app/uitnodiging/[code].tsx'];

function bronnen(map: string): string[] {
  return readdirSync(join(WORTEL, map), { recursive: true, encoding: 'utf8' })
    .filter((pad) => /\.tsx?$/.test(pad) && !/\.test\.tsx?$/.test(pad))
    .map((pad) => `${map}/${pad}`);
}

const zonderCommentaar = (bron: string) => bron.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('lid worden vraagt een eigen tik', () => {
  it('alleen de twee schermen met een knop kunnen iemand lid maken', () => {
    const roept = [...bronnen('app'), ...bronnen('src')]
      .filter((pad) => !pad.startsWith('src/modules/buddies/'))
      .filter((pad) => /\bneemDeel\b/.test(zonderCommentaar(readFileSync(join(WORTEL, pad), 'utf8'))));
    expect(roept.sort()).toEqual(MET_KNOP);
  });

  it('de RPC wordt op één plek aangeroepen', () => {
    const roept = [...bronnen('app'), ...bronnen('src')]
      .filter((pad) => !pad.startsWith('src/lib/database.types'))
      .filter((pad) => zonderCommentaar(readFileSync(join(WORTEL, pad), 'utf8')).includes('join_group_with_code'));
    expect(roept).toEqual(['src/modules/buddies/api.ts']);
  });
});
