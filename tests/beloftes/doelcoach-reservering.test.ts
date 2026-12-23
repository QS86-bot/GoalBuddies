import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Wat een lopende AI-job reserveert, dekt wat hij kan kosten — QS8-1004.
 *
 * ⚠️ `ai_job_reservering_cent()` staat in de database, en waar het uit volgt staat
 *    in de Doelcoach: `MAX_TOKENS` en de prijs van het model. Gaat een van die twee
 *    omhoog zonder dat de reservering meegaat, dan laat de startpoort weer meer door
 *    dan het budget. Dit is de naad tussen die twee bestanden.
 *
 * ⚠️ De invoer is een schatting (4.000 tokens, uit de kop van 0182) en geen meting.
 */
const WORTEL = join(__dirname, '..', '..');
const MIGRATIES = join(WORTEL, 'supabase', 'migrations');
const INVOER_TOKENS = 4_000;

const doelcoach = readFileSync(join(WORTEL, 'supabase', 'functions', 'doelcoach', 'index.ts'), 'utf8');

function getal(bron: string, patroon: RegExp): number {
  const waarde = patroon.exec(bron)?.[1];
  if (waarde === undefined) throw new Error(`niet gevonden: ${patroon}`);
  return Number(waarde.replaceAll('_', ''));
}

/** De laatste definitie wint, zoals in de database. */
function reservering(): number {
  const patroon = /function public\.ai_job_reservering_cent\(\)[\s\S]*?select ([\d.]+)::numeric/;
  const bronnen = readdirSync(MIGRATIES).sort().map((n) => readFileSync(join(MIGRATIES, n), 'utf8'));
  return getal(bronnen.filter((b) => patroon.test(b)).at(-1) ?? '', patroon);
}

describe('de reservering van een lopende AI-job', () => {
  it('is wat het model in het dure geval kost', () => {
    const model = /^const MODEL[^=]*=\s*'([^']+)'/m.exec(doelcoach)?.[1] ?? '';
    const prijs = new RegExp(`'${model}': \\{ invoer: (\\d+), uitvoer: (\\d+) \\}`).exec(doelcoach);
    expect(prijs, `geen prijs gevonden voor ${model}`).not.toBeNull();

    const uitvoerTokens = getal(doelcoach, /^const MAX_TOKENS = ([\d_]+);/m);
    const duur = (uitvoerTokens * Number(prijs![2]) + INVOER_TOKENS * Number(prijs![1])) / 1_000_000;

    expect(reservering()).toBeCloseTo(duur, 4);
  });
});
