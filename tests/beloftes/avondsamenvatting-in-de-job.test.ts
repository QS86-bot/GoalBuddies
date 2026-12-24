import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * De keuze "direct" of "samenvatting" werkt ook echt in de job — QS8-938.
 *
 * ⚠️ De databasekant (vlag, toestemming, het een of het ander, geen tegenslag) staat in
 *    `tests/rls/groepssamenvatting.test.ts`, de tekst in `regels.test.ts` en het tijdstip in
 *    `stilte.test.ts`. Dit bestand bewaakt de naad: dat de job de kolom ophaalt, beide wegen
 *    aanroept en er niets omheen verzint. Het vervangt de toets van QS8-933 die zei dat nog niets
 *    `meldingsrust` las.
 *
 * IJKING: met de hand, één mutatie per regel; de uitslagen staan in
 * `docs/decisions/2026-12-23-een-avondsamenvatting-over-al-je-groepen.md`.
 */
const job = readFileSync('supabase/functions/notificaties/index.ts', 'utf8');

function lichaam(naam: string): string {
  const start = job.indexOf(`async function ${naam}(`);
  expect(start, `${naam} bestaat`).toBeGreaterThan(-1);
  return zonderCommentaar(job.slice(start, job.indexOf('\n}\n', start)));
}

describe('de avondsamenvatting in de job', () => {
  const f = lichaam('stuurGroepssamenvatting');

  it('haalt de keuze op: zonder de kolom is iedereen stil "direct"', () => {
    expect(lichaam('profielenPagina')).toMatch(/\.select\([^)]*\bmeldingsrust\b/);
  });

  it('draait voor elk profiel, en de losse melding zwijgt bij "samenvatting"', () => {
    expect(lichaam('meldEenProfiel')).toContain('await stuurGroepssamenvatting(ronde)');
    expect(lichaam('stuurGroepsdigest')).toMatch(/if \([^\n]*profiel\.meldingsrust === 'samenvatting'\) return;/);
    expect(f).toMatch(
      /if \(profiel\.notify_group_digest !== true \|\| profiel\.meldingsrust !== 'samenvatting'\) return;/,
    );
  });

  it('vraagt toestemming, keuze en tijdstip vóór de database', () => {
    const rpc = f.indexOf('groepenVoorSamenvatting(');
    expect(rpc).toBeGreaterThan(-1);
    expect(f.indexOf('notify_group_digest')).toBeLessThan(rpc);
    expect(f.indexOf('if (etmaal === null) return;')).toBeGreaterThan(-1);
    expect(f.indexOf('if (etmaal === null) return;')).toBeLessThan(rpc);
  });

  it('verstuurt niets zonder groepen, en anders precies één bericht zonder groep in de rij', () => {
    const leeg = f.indexOf('if (bericht === null) return;');
    expect(leeg).toBeGreaterThan(-1);
    expect(leeg).toBeLessThan(f.indexOf('await stuur(db'));
    expect(f.match(/await stuur\(db/g)).toHaveLength(1);
    expect(f).not.toMatch(/\bfor\b/);
    expect(f).toContain("soort: 'group_summary'");
    expect(f).toContain('refId: null');
  });

  it('gebruikt geen heldenstem en niet alVerstuurd', () => {
    expect(f).not.toContain('metHeldenstem(');
    expect(f).not.toContain('alVerstuurd(');
  });

  it('haalt zijn groepen uit de RPC, met het etmaal uit shared/time, en niet uit een groepstabel', () => {
    const g = lichaam('groepenVoorSamenvatting');
    expect(g).toContain("rpc('groepssamenvatting_voor'");
    expect(g).toContain('p_van: etmaal.van.toISOString()');
    expect(g).toContain('p_tot: etmaal.tot.toISOString()');
    expect(g).not.toMatch(/\.from\(/);
    expect(f).toContain('dagberichtEtmaal(');
    expect(f).toContain('SAMENVATTING_UUR');
  });
});
