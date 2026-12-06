import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BOUW_ARGUMENTEN,
  BUNDEL_DRAAGT,
  eisDatDeBundelDeOmgevingDraagt,
  ontbrekendInBundel,
} from '../../scripts/deploy-web.mjs';
import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * De deploy bouwt vers en levert nooit een bundel uit een andere bouw — QS8-837.
 *
 * ⚠️⚠️ **De belofte is "wat live gaat, is gebouwd met de omgeving van déze run".** Metro
 *    haalt zonder `--clear` modules uit een cache die gedeeld is over de hele machine,
 *    en die cache kijkt niet naar `app.json` of `EXPO_PUBLIC_*`. 📏 Gemeten op 06-12-2026:
 *    een bouw met `EXPO_PUBLIC_SUPABASE_URL=https://echtproject.supabase.co`, zonder
 *    `--clear`, droeg `https://nepproject.supabase.co`, een waarde van een bouw een uur
 *    eerder in een andere map. Met `--clear` droeg hij de goede. De tabel staat bij
 *    `BOUW_ARGUMENTEN` in `scripts/deploy-web.mjs`.
 *
 * ⚠️ Twee grendels, en ze dekken elk iets anders:
 *    1. `--clear` in de aanroep: voorkomt het, voor élke wijziging (ook `app.json`);
 *    2. `eisDatDeBundelDeOmgevingDraagt()`: vangt het op voor de Supabase-waarden, ook als
 *       iemand `--clear` weghaalt of `--geen-build` met een oude `dist/` draait.
 *
 * IJKING — met de hand, 06-12-2026, één mutatie per grendel:
 *   M1 `'--clear'` uit `BOUW_ARGUMENTEN`                        -> rood: 'de deploy bouwt met --clear'
 *   M2 een eigen array in de `spawnSync` van `main()`            -> rood: 'main() bouwt met BOUW_ARGUMENTEN', 'ná de bouw'
 *   M3 de aanroep `eisDatDeBundelDeOmgevingDraagt()` uit `main()` -> rood: 'main() controleert de bundel …'
 *   M4 `ontbrekendInBundel()` geeft altijd `[]`                   -> rood: 'een bundel uit een andere bouw …', 'droge run …',
 *                                                                  'alleen JavaScript telt', 'de stap faalt …'
 *   deploy-workflow.test.ts en deploy-prerender.test.ts bleven bij elke mutatie groen.
 *   M5 `expo export` als `run:`-stap in de workflow               -> rood: 'de workflow bouwt niet zelf'
 */

const WORTEL = join(__dirname, '..', '..');
const deployBron = zonderCommentaar(readFileSync(join(WORTEL, 'scripts', 'deploy-web.mjs'), 'utf8'));
const main = deployBron.slice(deployBron.indexOf('async function main()'));

describe('de aanroep van expo export', () => {
  it('de deploy bouwt met --clear', () => {
    expect(BOUW_ARGUMENTEN).toContain('--clear');
    expect(BOUW_ARGUMENTEN.slice(0, 4)).toEqual(['expo', 'export', '--platform', 'web']);
  });

  it('main() bouwt met BOUW_ARGUMENTEN, en nergens anders met een eigen aanroep', () => {
    expect(main).toMatch(/spawnSync\('npx', BOUW_ARGUMENTEN,/);
    // Eén plek met `'expo', 'export'`: de constante zelf. Een tweede is een aanroep die
    // `--clear` kan missen.
    expect(deployBron.match(/'expo',\s*'export'/g)).toHaveLength(1);
  });

  it('main() controleert de bundel ná de bouw en vóór de rest', () => {
    const bouw = main.indexOf('BOUW_ARGUMENTEN');
    const toets = main.indexOf('eisDatDeBundelDeOmgevingDraagt()');
    const scan = main.indexOf('scanOpGeheimen(');
    expect(bouw).toBeGreaterThan(-1);
    expect(toets).toBeGreaterThan(bouw);
    expect(scan).toBeGreaterThan(toets);
  });

  it('de workflow bouwt niet zelf, maar laat de deploy bouwen', () => {
    const wf = readFileSync(join(WORTEL, '.github', 'workflows', 'deploy-web.yml'), 'utf8');
    const zonderCommentaarRegels = wf
      .split('\n')
      .filter((r) => !r.trim().startsWith('#'))
      .join('\n');
    expect(zonderCommentaarRegels).not.toMatch(/expo export|npm run build/);
    expect(zonderCommentaarRegels).toMatch(/npm run deploy\b/);
  });
});

describe('de bundel draagt de omgeving van deze run', () => {
  let map: string;
  const OMGEVING = {
    EXPO_PUBLIC_SUPABASE_URL: 'https://echtproject.supabase.co',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: 'echte-anon-sleutel',
  };

  const bundel = (inhoud: string) => {
    mkdirSync(join(map, '_expo', 'static', 'js', 'web'), { recursive: true });
    writeFileSync(join(map, '_expo', 'static', 'js', 'web', 'entry-abc.js'), inhoud);
    writeFileSync(join(map, 'index.html'), '<html></html>');
  };

  beforeEach(() => {
    map = mkdtempSync(join(tmpdir(), 'deploy-bouw-'));
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    rmSync(map, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('toetst precies de twee waarden zonder standaard in de code', () => {
    expect([...BUNDEL_DRAAGT]).toEqual(['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY']);
  });

  it('een verse bundel met beide waarden heeft niets te melden', () => {
    bundel('var u="https://echtproject.supabase.co",k="echte-anon-sleutel";');
    expect(ontbrekendInBundel(map, OMGEVING)).toEqual([]);
    expect(() => eisDatDeBundelDeOmgevingDraagt(map, OMGEVING)).not.toThrow();
  });

  it('een bundel uit een andere bouw wordt bij naam genoemd — de vorm van de meting', () => {
    bundel('var u="https://nepproject.supabase.co",k="nepsleutel";');
    expect(ontbrekendInBundel(map, OMGEVING)).toEqual([
      'EXPO_PUBLIC_SUPABASE_URL',
      'EXPO_PUBLIC_SUPABASE_ANON_KEY',
    ]);
  });

  it('de droge run gevolgd door een echte: het adres van droog telt niet als het echte', () => {
    bundel('var u="https://droog.invalid",k="echte-anon-sleutel";');
    expect(ontbrekendInBundel(map, OMGEVING)).toEqual(['EXPO_PUBLIC_SUPABASE_URL']);
  });

  it('alleen JavaScript telt: een waarde in een html- of map-bestand bewijst niets', () => {
    bundel('var u="iets anders";');
    writeFileSync(join(map, 'index.html'), 'https://echtproject.supabase.co echte-anon-sleutel');
    writeFileSync(join(map, '_expo', 'static', 'js', 'web', 'entry-abc.js.map'), 'https://echtproject.supabase.co');
    expect(ontbrekendInBundel(map, OMGEVING)).toHaveLength(2);
  });

  it('de stap faalt en zegt dat er niets geüpload is', () => {
    bundel('var u="https://nepproject.supabase.co";');
    expect(() => eisDatDeBundelDeOmgevingDraagt(map, OMGEVING)).toThrow();
    const uit = vi.mocked(console.error).mock.calls.flat().join('\n');
    expect(uit).toContain('EXPO_PUBLIC_SUPABASE_URL');
    expect(uit).toContain('Er is niets geüpload');
  });
});
