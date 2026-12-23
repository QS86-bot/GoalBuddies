/**
 * De app stuurt goedkeuringen één voor één — QS8-904.
 *
 * ⚠️ Een batch van 201 tot 400 goedkeuringen in één verzoek kan boven de 8 s van
 *    `authenticated` komen en dan `57014` geven in plaats van het dagplafond
 *    (`23514`). De app kan daar niet komen zolang elk verzoek één goedkeuring
 *    draagt. Dat is wat hier vastligt. Meting in
 *    `docs/decisions/2026-12-23-een-batch-goedkeuringen-kan-een-timeout-krijgen.md`.
 *
 * ⚠️ Twee toetsen, want elk alleen is lek: de eerste ziet niet dat er elders een
 *    tweede schrijver bijkomt, de tweede niet dat de bestaande een lijst gaat sturen.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

const insert = vi.fn(() => ({
  select: () => ({ single: () => Promise.resolve({ data: { id: 'goedkeuring' }, error: null }) }),
}));

vi.mock('../../src/lib/supabase', () => ({ supabase: () => ({ from: () => ({ insert }) }) }));
vi.mock('../../src/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('../../src/shared/i18n', () => ({ t: (sleutel: string) => sleutel }));

const { beoordeel } = await import('../../src/modules/completions/approvals');

const WORTEL = join(__dirname, '..', '..');
const SCHRIJVER = 'src/modules/completions/approvals.ts';

function bronbestanden(map: string): string[] {
  return readdirSync(join(WORTEL, map), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
    .map((e) => relative(WORTEL, join(e.parentPath, e.name)).replaceAll('\\', '/'));
}

/** Per keer dat een bestand in `completion_approvals` schrijft, één keer zijn pad. */
function schrijvers(): string[] {
  const schrijft = /from\(\s*['"`]completion_approvals['"`]\s*\)\s*\.\s*(?:insert|upsert)\b/g;
  return ['src', 'app', 'supabase/functions']
    .flatMap(bronbestanden)
    .flatMap((pad) => {
      const bron = zonderCommentaar(readFileSync(join(WORTEL, pad), 'utf8'));
      return [...bron.matchAll(schrijft)].map(() => pad);
    });
}

describe('een goedkeuring gaat per één de deur uit (QS8-904)', () => {
  it('beoordeel() stuurt één rij en geen lijst', async () => {
    const uit = await beoordeel(
      '00000000-0000-4000-a000-000000000001',
      '00000000-0000-4000-a000-000000000002',
      '00000000-0000-4000-a000-000000000003',
      { status: 'approved', comment: null },
    );

    expect(uit.ok).toBe(true);
    expect(insert.mock.calls).toHaveLength(1);
    const [rij] = insert.mock.calls[0] as unknown as [unknown];
    expect(Array.isArray(rij), 'een lijst maakt van de app zelf een batchzender').toBe(false);
  });

  it('en er is in de app maar één plek die een goedkeuring schrijft', () => {
    expect(schrijvers()).toEqual([SCHRIJVER]);
  });
});
