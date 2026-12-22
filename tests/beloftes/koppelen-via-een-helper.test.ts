import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * RLS-tests hangen een doel via `koppelDoel()` aan een groep — QS8-967.
 *
 * QS8-955-c laat de database zo'n koppeling weigeren zonder antwoord op de
 * gevoeligheidsvraag. Dat antwoord komt op één plek; een eigen insert zou daar
 * buiten vallen, en een verwachte weigering slaagt dan om de verkeerde reden.
 *
 * ⚠️ Dit ziet alleen de clientvorm. Een `insert into goal_group_links` in een
 *    SQL-blok (psql) valt erbuiten.
 */

const MAP = join(__dirname, '..', 'rls');

/** Bestand → aantal directe schrijfacties dat mag blijven, met de reden. */
const UITZONDERINGEN: Record<string, number> = {
  // De helper zelf.
  'harness.ts': 1,
  // De upsert met `ignoreDuplicates`, precies zoals `koppelDoelAanGroep()` hem doet.
  'deling.test.ts': 1,
};

export function directeKoppelingen(bron: string): number {
  // Alleen regels die met commentaar beginnen: knippen midden in een regel eet de `//` van een URL.
  const code = bron.replace(/^\s*(\/\/|\/\*|\*).*$/gm, '');
  return code.match(/from\(\s*['"`]goal_group_links['"`]\s*\)\s*\.\s*(insert|upsert)\s*\(/g)?.length ?? 0;
}

describe('koppelen in de RLS-tests', () => {
  it('herkent de vormen die hij moet vinden en laat lezen en weghalen met rust', () => {
    expect(directeKoppelingen("db.from('goal_group_links').insert(x)")).toBe(1);
    expect(directeKoppelingen("db\n  .from('goal_group_links')\n  .upsert(x)")).toBe(1);
    expect(directeKoppelingen("db.from('goal_group_links').select('goal_id')")).toBe(0);
    expect(directeKoppelingen("db.from('goal_group_links').delete()")).toBe(0);
    expect(directeKoppelingen('insert into goal_group_links values (1)')).toBe(0);
    expect(directeKoppelingen(" *    `.from('goal_group_links').insert(x)`")).toBe(0);
    expect(directeKoppelingen("const u = 'https://x'; db.from('goal_group_links').insert(x)")).toBe(1);
  });

  it('heeft geen directe schrijfactie buiten de helper', () => {
    const gevonden = Object.fromEntries(
      readdirSync(MAP)
        .filter((naam) => naam.endsWith('.ts'))
        .map((naam) => [naam, directeKoppelingen(readFileSync(join(MAP, naam), 'utf8'))] as const)
        .filter(([, aantal]) => aantal > 0),
    );
    expect(gevonden).toEqual(UITZONDERINGEN);
  });
});
