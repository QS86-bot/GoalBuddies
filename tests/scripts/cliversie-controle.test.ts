import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { controleer } from '../../scripts/cliversie-controle.mjs';
import { cliArgumenten, SUPABASE_CLI_VERSIE } from '../../scripts/db-types.mjs';

/**
 * De drie grendels van `cliversie:controle` (QS8-824), elk los gevoed: wat hij
 * moet vinden én wat hij met rust moet laten.
 */

const GOED = {
  versie: '3.2.0',
  argumenten: ['--yes', 'supabase@3.2.0', 'gen', 'types', 'typescript'],
  bronnen: [],
};

function bron(inhoud: string) {
  return [{ pad: 'scripts/x.mjs', inhoud }];
}

describe('cliversie:controle — de echte repo', () => {
  it('is groen op de huidige stand', () => {
    const scripts = readdirSync('scripts')
      .filter((n) => n.endsWith('.mjs'))
      .map((n) => ({ pad: `scripts/${n}`, inhoud: readFileSync(join('scripts', n), 'utf8') }));
    expect(
      controleer({ versie: SUPABASE_CLI_VERSIE, argumenten: cliArgumenten(), bronnen: scripts }),
    ).toEqual([]);
  });

  it('db-types.mjs roept npx aan met cliArgumenten() en niet met een eigen lijst', () => {
    // De naad: een gepinde cliArgumenten() die niemand gebruikt, beschermt niets.
    const bronDbTypes = readFileSync('scripts/db-types.mjs', 'utf8');
    expect(bronDbTypes).toMatch(/spawnSync\('npx', cliArgumenten\(\)/);
    const bronDrift = readFileSync('scripts/typesdrift-controle.mjs', 'utf8');
    expect(bronDrift).toMatch(/spawnSync\('npx', cliArgumenten\(\)/);
  });
});

describe('grendel 1 — de versie is exact', () => {
  it.each(['', 'latest', '^3.2.0', '~3.2.0', '3.2', '3.x', 'v3.2.0', '3.2.0-beta.1'])(
    'weigert %j',
    (versie) => {
      const uit = controleer({ ...GOED, versie, argumenten: [`supabase@${versie}`] });
      expect(uit.some((k) => k.startsWith('SUPABASE_CLI_VERSIE'))).toBe(true);
    },
  );

  it('weigert een ontbrekende versie', () => {
    const uit = controleer({ ...GOED, versie: undefined, argumenten: ['supabase'] });
    expect(uit.some((k) => k.startsWith('SUPABASE_CLI_VERSIE'))).toBe(true);
  });

  it('laat een exacte versie met rust', () => {
    expect(controleer(GOED)).toEqual([]);
  });
});

describe('grendel 2 — de aanroep draagt de versie', () => {
  it('weigert een kale supabase in de argumenten', () => {
    const uit = controleer({ ...GOED, argumenten: ['supabase', 'gen', 'types'] });
    expect(uit.some((k) => k.startsWith('cliArgumenten()'))).toBe(true);
  });

  it('weigert een andere versie dan de pin', () => {
    const uit = controleer({ ...GOED, argumenten: ['supabase@3.1.0', 'gen'] });
    expect(uit.some((k) => k.startsWith('cliArgumenten()'))).toBe(true);
  });
});

describe('grendel 3 — geen aanroep om de pin heen', () => {
  it.each([
    ["spawnSync('npx', ['supabase', 'gen', 'types'])", 'zonder versie'],
    ['spawnSync("npx", ["supabase", "gen"])', 'zonder versie'],
    ['"types:db": npx supabase gen types typescript', 'zonder versie'],
    ['"types:db": npx --yes supabase gen types', 'zonder versie'],
    ["const a = ['supabase@latest', 'gen'];", 'meeschuift'],
    ['"x": npx supabase@^3.2.0 gen types', 'meeschuift'],
  ])('vindt %s', (regel, soort) => {
    const uit = controleer({ ...GOED, bronnen: bron(regel) });
    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain(soort);
  });

  it.each([
    ' * `npx supabase gen types` was de oude vorm',
    '// npx supabase@latest --version gaf 2.117.0',
    "join(WORTEL, 'supabase', 'functions')",
    "'generatie vanaf de map vraagt `supabase gen types --db-url`'",
    "spawnSync('npx', ['--yes', 'supabase@3.2.0', 'gen'])",
    'npx supabase secrets set X=1',
  ])('laat %s met rust', (regel) => {
    expect(controleer({ ...GOED, bronnen: bron(regel) })).toEqual([]);
  });
});
