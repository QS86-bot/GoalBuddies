import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * De porpush leest `meldingsrust` op één plek — QS8-976, overgenomen uit de weggehaalde meldingsrust-verandert-niets-test.
 *
 * ⚠️ Die test was bewust tijdelijk: QS8-938 haalde hem weg en zette `tests/beloftes/avondsamenvatting-in-de-job.test.ts` ervoor
 *    in de plaats. De twee toetsen hieronder gingen over de porpush en niet over deel A, dus die blijven (batch M).
 *
 * IJKING — met de hand, 23-12-2026: een tweede `porpushToegestaan(profiel)` in de job -> de eerste toets rood;
 * `groepsdigest_voor` in 0380 -> de tweede rood.
 */

const WORTEL = join(__dirname, '..', '..');

describe('de porpush en meldingsrust (QS8-976)', () => {
  it('`porpushToegestaan()` heeft één aanroeper in de job', () => {
    const job = zonderCommentaar(readFileSync(join(WORTEL, 'supabase/functions/notificaties/index.ts'), 'utf8'));
    expect(job.match(/porpushToegestaan\(/g)).toHaveLength(1);
  });

  it('0380 leest de kolom alleen voor de por en in de view, en raakt de groepsdigest niet aan', () => {
    const sql = readFileSync(
      join(WORTEL, 'supabase/migrations/0380_een_pushmelding_bij_een_por.sql'), 'utf8',
    ).replace(/--.*$/gm, '');
    expect(sql.match(/pr\.meldingsrust = 'direct'/g)).toHaveLength(1);
    expect(sql).not.toContain('groepsdigest_');
  });
});
