import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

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
 * ⚠️ **Smaller sinds QS8-976 (23-12-2026):** de pushmelding bij een por komt alleen bij `direct` (besluit Quinten), dus
 *    die ene stap in de job en migratie 0370 lezen de kolom wél. Voor al het andere geldt de belofte onverkort: het
 *    groepsnieuws en de andere soorten zien de kolom niet.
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
  it('geen verzender in de Edge Functions leest de kolom, op de por na', () => {
    // ⚠️ De gesyncte kopie van `regels.ts` (`npm run edge:sync`) noemt de kolom wél: ze bevat de lijst
    //    `MELDINGSRUST` en de schrijver, geen lezer. Een verzender is al het andere.
    const KOPIE = join('_shared', 'notificaties', 'regels.ts');
    const JOB = join('notificaties', 'index.ts');
    const lezers = bestanden('supabase/functions', /\.ts$/)
      .filter((p) => !p.endsWith(KOPIE) && !p.endsWith(JOB))
      .filter((p) => readFileSync(p, 'utf8').includes('meldingsrust'));

    expect(lezers, 'een verzender leest meldingsrust: QS8-938 hoort die test te vervangen').toEqual([]);
  });

  it('geen migratie behalve 0369 en de por (0370) noemt de kolom', () => {
    const noemers = bestanden('supabase/migrations', /\.sql$/)
      .filter((p) => !p.includes('0369_') && !p.includes('0370_'))
      .filter((p) => readFileSync(p, 'utf8').includes('meldingsrust'));

    expect(noemers, 'een SQL-functie of trigger leest meldingsrust: QS8-938 hoort die test te vervangen').toEqual([]);
  });

  it('in de job noemen alleen het profieltype en de selectie de kolom; geen stap leest hem zelf', () => {
    const job = zonderCommentaar(readFileSync(join(WORTEL, 'supabase/functions/notificaties/index.ts'), 'utf8'));
    expect(job.match(/meldingsrust/g)).toHaveLength(2);
    expect(job).toContain('  meldingsrust: string;');
    expect(job).toMatch(/\.select\('[^']*meldingsrust/);
  });

  it('de enige lezer is de porpush: `porpushToegestaan()` heeft één aanroeper in de job', () => {
    const job = zonderCommentaar(readFileSync(join(WORTEL, 'supabase/functions/notificaties/index.ts'), 'utf8'));
    expect(job.match(/porpushToegestaan\(/g)).toHaveLength(1);
    const regels = zonderCommentaar(readFileSync(join(WORTEL, 'src/modules/notifications/regels.ts'), 'utf8'));
    // Eén keer in het type van het argument en één keer gelezen, allebei in `porpushToegestaan()`; de rest is de schrijver.
    expect(regels.match(/\.meldingsrust\b/g)).toHaveLength(1);
  });

  it('0370 leest de kolom alleen voor de por en in de view, en raakt de groepsdigest niet aan', () => {
    const sql = readFileSync(
      join(WORTEL, 'supabase/migrations/0370_een_pushmelding_bij_een_por.sql'), 'utf8',
    ).replace(/--.*$/gm, '');
    expect(sql.match(/pr\.meldingsrust = 'direct'/g)).toHaveLength(1);
    expect(sql).not.toContain('groepsdigest_');
  });
});
