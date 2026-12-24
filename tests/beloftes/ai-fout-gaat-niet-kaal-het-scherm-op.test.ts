import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import { metSchuineStrepen } from '../../scripts/paden.mjs';

import { zonderCommentaar } from './uitkomsttypen';

/**
 * `ai_jobs.error` gaat niet kaal het scherm op — QS8-1061, punt 8.
 *
 * ⚠️ De lijst komt uit wie `fetchJob(` aanroept, niet uit drie bestandsnamen: zo telt een vierde scherm dat op een
 *    AI-job wacht vanzelf mee (zelfde redenering als `wachten-op-de-coach.test.ts`). Elk gebruik van `.error` op een
 *    job loopt door `aiFoutmelding()`; wat die ervan maakt, toetst `src/modules/ai/foutmelding.test.ts`.
 */
export function kaleJobfouten(bron: string): string[] {
  const schoon = zonderCommentaar(bron);
  return [...schoon.matchAll(/(aiFoutmelding\(\s*)?\bjob\.error\b/g)].filter((m) => m[1] === undefined).map((m) => m[0]);
}

const ROOT = join(__dirname, '..', '..');
function bestanden(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) return bestanden(pad);
    return /\.tsx?$/.test(naam) && !/\.test\.tsx?$/.test(naam) ? [pad] : [];
  });
}

describe('kaleJobfouten', () => {
  it.each([
    ["setStand({ fase: 'mislukt', melding: job.error ?? t('coach.vastgelopen') });", 1],
    ['<Caption>{job.error}</Caption>', 1],
    ["setStand({ fase: 'mislukt', melding: aiFoutmelding(job.error) });", 0],
    ['// melding: job.error', 0],
  ])('%s -> %i', (bron, aantal) => {
    expect(kaleJobfouten(bron)).toHaveLength(aantal);
  });
});

describe('de schermen die op een AI-job wachten', () => {
  const schermen = [...bestanden(join(ROOT, 'app')), ...bestanden(join(ROOT, 'src', 'schermen'))].filter((pad) =>
    /\bfetchJob\(/.test(zonderCommentaar(readFileSync(pad, 'utf8'))),
  );

  it('zijn er nog: de plan-, coach- en weekdoelenroute', () => {
    expect(schermen.map((p) => metSchuineStrepen(relative(ROOT, p))).sort()).toEqual(
      expect.arrayContaining(['app/doel/coach/[id].tsx', 'app/doel/plan.tsx', 'app/doel/weekdoelen/[id].tsx']),
    );
  });

  it('tonen job.error alleen via aiFoutmelding()', () => {
    const fout = schermen.flatMap((pad) => kaleJobfouten(readFileSync(pad, 'utf8')).map((f) => `${relative(ROOT, pad)}: ${f}`));
    expect(fout).toEqual([]);
  });
});
