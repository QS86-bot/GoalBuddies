/**
 * De belofte van QS8-897: **een scherm of component kiest geen eigen afronding; elke hoek komt uit `radius` of
 * `vorm` in `src/shared/theme/tokens.ts`.** De vormtaal van de Status Tracker (2, 3, 4 en de pil) staat daar op één
 * plek, en een `borderRadius: 8` in een scherm is precies hoe een stelsel weer een verzameling meningen wordt.
 *
 * ⚠️ Zelfde vorm als `geen-kleurliteralen-in-schermen.test.ts`, die de kleur bewaakt: een bronscan van `app/` en
 *    `src/` buiten `src/shared/theme/`, met commentaar eruit via de gedeelde knip. Samen zijn ze de naad "geen scherm
 *    met een eigen afronding of kleur".
 *
 * Wat telt als eigen afronding: elke `…Radius:` (behalve `shadowRadius`, dat is vervaging en geen hoek) waarvan
 * de waarde een kaal getal bevat, ook in een ternary (`x ? 2 : radius.sm`).
 *
 * IJKING — met de hand, per grendel (QS8-897, 14-12-2026):
 *   A  `ijking: { borderRadius: 6 }` in `src/schermen/vandaag/Tellers.tsx` → 'kent geen eigen afronding buiten het register'
 *      rood, met `src/schermen/vandaag/Tellers.tsx` als treffer
 *   B  `borderBottomLeftRadius: radius.sm` in `ChatRegel.tsx` terug naar `4` → dezelfde toets rood, met ChatRegel
 *   C  de rij van `Taakbalk.tsx` uit het register → dezelfde toets rood; de stip daar terug naar `radius.pill`
 *      → 'heeft elke geregistreerde plek ook echt' rood (het register wordt dan een vrijbrief)
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { radius, vorm } from '../../src/shared/theme/tokens';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));

/**
 * De bewuste uitzonderingen, mét reden en met de letterlijke waarde.
 */
const TOEGESTAAN: Readonly<Record<string, readonly string[]>> = {
  // De stip in het menu. QS8-899 (sessie B51) bouwt het menu om in hetzelfde bestand; QS8-897 raakt het daarom
  // niet aan. Wordt `radius.pill` zodra QS8-899 geland is (vervolg gemeld aan de orchestrator).
  'src/shared/ui/Taakbalk.tsx': ['borderRadius: 4'],
};

/** Vindt hoeken met een eigen getal; commentaar is er al uit. */
export function eigenAfrondingen(bron: string): readonly string[] {
  return [...zonderCommentaar(bron).matchAll(/\b(\w*Radius)\s*:\s*([^,}\n]+)/g)]
    .filter((m) => !(m[1] ?? '').startsWith('shadow') && /(?<![\w.])\d+(?:\.\d+)?\b/.test(m[2] ?? ''))
    .map((m) => `${m[1]}: ${(m[2] ?? '').trim()}`);
}

function bronBestanden(map: string): string[] {
  return readdirSync(join(WORTEL, map), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
    .map((e) => relative(WORTEL, join(e.parentPath, e.name)).split('\\').join('/'));
}

describe('eigenAfrondingen', () => {
  it('vindt een getal, ook per hoek en in een ternary', () => {
    expect(eigenAfrondingen('const s = { a: { borderRadius: 8 }, b: { borderTopLeftRadius: 4 } };')).toHaveLength(2);
    expect(eigenAfrondingen('const s = { borderRadius: groot ? 2 : radius.sm };')).toHaveLength(1);
    expect(eigenAfrondingen('const s = { borderRadius: 2.5 };')).toHaveLength(1);
  });

  it('laat tokens, shadowRadius en commentaar met rust', () => {
    expect(eigenAfrondingen('const s = { borderRadius: radius.md, borderTopRightRadius: vorm.knop };')).toEqual([]);
    expect(eigenAfrondingen('const s = { shadowRadius: 12 };')).toEqual([]);
    expect(eigenAfrondingen('// borderRadius: 8\nconst s = { borderRadius: radius.sm };')).toEqual([]);
  });
});

describe('heel app/ en src/ buiten het thema', () => {
  const bestanden = [...bronBestanden('app'), ...bronBestanden('src')].filter((f) => !f.startsWith('src/shared/theme/'));

  it('kent geen eigen afronding buiten het register', () => {
    const treffers = bestanden
      .map((f) => [f, eigenAfrondingen(readFileSync(join(WORTEL, f), 'utf8')).filter((k) => !(TOEGESTAAN[f] ?? []).includes(k))] as const)
      .filter(([, k]) => k.length > 0);
    expect(treffers).toEqual([]);
  });

  it('heeft elke geregistreerde plek ook echt, en precies die waarde', () => {
    for (const [f, waarden] of Object.entries(TOEGESTAAN)) {
      expect(eigenAfrondingen(readFileSync(join(WORTEL, f), 'utf8')), f).toEqual(waarden);
    }
  });
});

describe('de hoeken zelf', () => {
  it('zijn die van de Status Tracker: 2, 3, 4 en de pil', () => {
    expect(radius).toEqual({ sm: 2, base: 3, md: 4, pill: 999 });
  });

  it('wijzen elk onderdeel de hoek van de tracker toe', () => {
    expect(vorm).toEqual({ knop: 2, chip: 2, merkteken: 2, veld: 3, kaart: 3, melding: 3, paneel: 4, modal: 4 });
  });
});
