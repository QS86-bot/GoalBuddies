import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Deel A van meldingsrust verandert niets aan wat er verstuurd wordt — QS8-933.
 *
 * ⚠️ **De belofte is een eigenschap van het geheel:** de kolom `profiles.meldingsrust` bestaat en
 *    wordt bewaard, maar geen enkele verzender, SQL-functie of trigger leest hem. Dat is wat
 *    "direct blijft de standaard en de bestaande stand verandert niet" betekent. Een test die alleen
 *    de default toetst, blijft groen als iemand de kolom stil in `groepsdigest_voor()` hangt.
 *
 * ⚠️ **Deze toets is bewust tijdelijk.** QS8-938 bouwt de samenvatting en laat de verzender en de
 *    RPC's de kolom wél lezen; dat issue haalt déze test weg en zet er een eigen naadtest voor in de
 *    plaats. Wordt hij daar vergeten, dan wordt hij rood op de eerste regel die de kolom leest en
 *    zegt zijn eigen foutmelding waarom.
 *
 * IJKING — met de hand, 21-12-2026: `p.meldingsrust` in `groepsdigest_voor()` (0310) of een lezing in
 * `supabase/functions/notificaties/index.ts` -> "geen verzender leest de kolom" rood.
 */

const WORTEL = join(__dirname, '..', '..');

function bestanden(map: string, eindigtOp: RegExp): string[] {
  return readdirSync(join(WORTEL, map), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && eindigtOp.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

describe('meldingsrust verandert niets aan wat er verstuurd wordt (QS8-933)', () => {
  it('geen verzender in de Edge Functions leest de kolom', () => {
    // ⚠️ De gesyncte kopie van `regels.ts` (`npm run edge:sync`) noemt de kolom wél: ze bevat de lijst
    //    `MELDINGSRUST` en de schrijver, geen lezer. Een verzender is al het andere.
    const KOPIE = join('_shared', 'notificaties', 'regels.ts');
    const lezers = bestanden('supabase/functions', /\.ts$/)
      .filter((p) => !p.endsWith(KOPIE))
      .filter((p) => readFileSync(p, 'utf8').includes('meldingsrust'));

    expect(lezers, 'een verzender leest meldingsrust: QS8-938 hoort die test te vervangen').toEqual([]);
  });

  it('geen migratie behalve 0369 noemt de kolom', () => {
    const noemers = bestanden('supabase/migrations', /\.sql$/)
      .filter((p) => !p.includes('0369_'))
      .filter((p) => readFileSync(p, 'utf8').includes('meldingsrust'));

    expect(noemers, 'een SQL-functie of trigger leest meldingsrust: QS8-938 hoort die test te vervangen').toEqual([]);
  });

  it('wat de verzender naar de database vraagt, bevat de kolom niet', () => {
    const job = readFileSync(join(WORTEL, 'supabase/functions/notificaties/index.ts'), 'utf8');
    expect(job).not.toMatch(/\.select\([^)]*meldingsrust/);
  });
});
