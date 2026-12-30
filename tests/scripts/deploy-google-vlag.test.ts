import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { oauthProviders } from '@/modules/auth/oauth-aanbod';

import { bouwOmgeving, VASTE_BOUWWAARDEN } from '../../scripts/deploy-web.mjs';
import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * De Google-vlag staat op één plek, en elk deploypad komt erlangs — QS8-1098.
 *
 * ⚠️⚠️ **De belofte is "elke web-export voor productie toont de Google-knop"**, en
 *    niet "de regel staat in bestand X". Productie gaat live via twee paden:
 *    `deploy-web.yml` (droge run en echte deploy) en `npm run deploy` vanuit een
 *    eigen map. 📏 Toen de vlag alleen in de workflow stond, had een export langs
 *    het tweede pad geen knop (U, 30-12-2026). Deze test toetst daarom de naad:
 *    de waarde wordt door `oauthProviders()` als aan gelezen, de bouw krijgt hem
 *    mee, elk pad loopt door die bouw, en geen pad zet hem zelf.
 *
 * IJKING — met de hand, 30-12-2026, één mutatie per grendel:
 *   V1 `EXPO_PUBLIC_OAUTH_GOOGLE` weg uit `VASTE_BOUWWAARDEN`      -> rood: 'de vaste waarde …', 'zonder vlag …', 'met uit …'
 *   V2 `'ja'` als waarde                                          -> rood: dezelfde drie als V1
 *   V3 `env: meldBouwOmgeving()` weg uit de `spawnSync` in `main()` -> rood: 'main() bouwt met …'
 *   V4 `{ ...VASTE_BOUWWAARDEN, ...omgeving }` (omgeving wint)    -> rood: 'met uit …'
 *   V5 `EXPO_PUBLIC_OAUTH_GOOGLE: aan` in de stap Echte deploy    -> rood: 'de workflow zet de vlag niet zelf'
 *   V6 de echte deploy draait `npx expo export` i.p.v. `npm run deploy` -> rood: 'Echte deploy loopt door …'
 *   V7 `"deploy"` in package.json wijst naar een ander script     -> rood: 'npm run deploy …'
 */

const WORTEL = join(__dirname, '..', '..');
const deployBron = zonderCommentaar(readFileSync(join(WORTEL, 'scripts', 'deploy-web.mjs'), 'utf8'));
const main = deployBron.slice(deployBron.indexOf('async function main()'));
const workflow = readFileSync(join(WORTEL, '.github', 'workflows', 'deploy-web.yml'), 'utf8');
const scripts = (JSON.parse(readFileSync(join(WORTEL, 'package.json'), 'utf8')) as { scripts: Record<string, string> })
  .scripts;

/** De regels van één stap in de workflow, zonder commentaarregels. */
function stap(naam: string): string {
  const begin = workflow.indexOf(`- name: ${naam}\n`);
  expect(begin, `stap ${naam} niet gevonden`).toBeGreaterThan(-1);
  const rest = workflow.slice(begin + 1);
  const eind = rest.search(/\n\s+- name: /);
  return (eind === -1 ? rest : rest.slice(0, eind))
    .split('\n')
    .filter((r) => !r.trim().startsWith('#'))
    .join('\n');
}

describe('de vaste bouwwaarde', () => {
  it('de vaste waarde is wat oauthProviders() als Google leest', () => {
    expect(oauthProviders(VASTE_BOUWWAARDEN.EXPO_PUBLIC_OAUTH_GOOGLE)).toEqual(['google']);
  });

  it('zonder vlag in de omgeving krijgt de bouw hem toch', () => {
    const { env, overschreven } = bouwOmgeving({ EXPO_PUBLIC_SUPABASE_URL: 'https://x.invalid' });
    expect(oauthProviders(env.EXPO_PUBLIC_OAUTH_GOOGLE)).toEqual(['google']);
    expect(env.EXPO_PUBLIC_SUPABASE_URL).toBe('https://x.invalid');
    expect(overschreven).toEqual([]);
  });

  it('met uit in de omgeving wint de vaste waarde, en dat wordt gemeld', () => {
    const { env, overschreven } = bouwOmgeving({ EXPO_PUBLIC_OAUTH_GOOGLE: 'uit' });
    expect(oauthProviders(env.EXPO_PUBLIC_OAUTH_GOOGLE)).toEqual(['google']);
    expect(overschreven).toEqual(['EXPO_PUBLIC_OAUTH_GOOGLE']);
  });
});

describe('elk deploypad loopt door die bouw', () => {
  it('main() bouwt met de omgeving van bouwOmgeving()', () => {
    expect(main).toMatch(/spawnSync\('npx', BOUW_ARGUMENTEN, \{[^}]*env: meldBouwOmgeving\(\)/);
    expect(deployBron).toMatch(/function meldBouwOmgeving\(\) \{\s*const \{ env, overschreven \} = bouwOmgeving\(process\.env\);/);
  });

  it('npm run deploy en deploy:droog draaien scripts/deploy-web.mjs', () => {
    expect(scripts.deploy).toBe('node scripts/deploy-web.mjs');
    expect(scripts['deploy:droog']).toBe('node scripts/deploy-web.mjs --droog');
  });

  it.each([
    ['Droge run', /^\s+npm run deploy:droog$/m],
    ['Echte deploy', /^\s+npm run deploy$/m],
  ])('%s loopt door npm run deploy en bouwt niet zelf', (naam, regel) => {
    const blok = stap(naam);
    expect(blok).toMatch(regel);
    expect(blok).not.toMatch(/expo export|npm run build/);
  });

  it('de workflow zet de vlag niet zelf: er is één plek', () => {
    const zonderCommentaarRegels = workflow
      .split('\n')
      .filter((r) => !r.trim().startsWith('#'))
      .join('\n');
    expect(zonderCommentaarRegels).not.toMatch(/EXPO_PUBLIC_OAUTH_GOOGLE/);
  });
});
