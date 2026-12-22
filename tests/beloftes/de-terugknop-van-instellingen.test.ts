/**
 * De terugknop van Instellingen brengt je terug naar waar je was — QS8-905 (besluit Quinten, 21-12).
 *
 * De belofte: met geschiedenis gaat terug naar het vorige scherm, zonder naar Vandaag, en een onderdeel gaat
 * naar Instellingen. Geen scherm onder `app/instellingen` wijst nog hard naar Profiel.
 *
 * Geen renderer in dit project (zie `de-terugknop-van-de-router.test.ts`): de keuze staat daarom in pure
 * functies, en de aansluiting wordt uit de bron gelezen.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { instellingenTerug } from '../../src/schermen/instellingen/terug';
import { kiesTerug } from '../../src/shared/ui/terugkeuze';

const lees = (pad: string): string =>
  zonderCommentaar(readFileSync(fileURLToPath(new URL(`../../${pad}`, import.meta.url)), 'utf8'));

describe('kiesTerug', () => {
  it('met geschiedenis gaat het terug naar het vorige scherm', () => {
    expect(kiesTerug(true, false)).toBe('terug');
  });
  it('zonder geschiedenis gaat het naar de vaste bestemming', () => {
    expect(kiesTerug(false, false)).toBe('naar');
  });
  it('een vaste terugknop gaat altijd naar de bestemming, ook met geschiedenis', () => {
    expect(kiesTerug(true, true)).toBe('naar');
    expect(kiesTerug(false, true)).toBe('naar');
  });
});

/** Stapelmodel van de router: dezelfde keuze als `useTerug`, met push/replace zoals `Lijst` navigeert. */
function drukTerug(stapel: string[], terug: ReturnType<typeof instellingenTerug>): string[] {
  const kies = kiesTerug(stapel.length > 1, terug.vast === true);
  return kies === 'terug' ? stapel.slice(0, -1) : [...stapel.slice(0, -1), String(terug.naar)];
}

describe('de route van de gebruiker (stapel)', () => {
  it('smal: lijst, onderdeel, terug, terug brengt je naar waar je was', () => {
    let stapel = ['/groep', '/instellingen']; // lijst geopend vanuit Groep
    stapel = [...stapel, '/instellingen/taal']; // smal: push
    stapel = drukTerug(stapel, instellingenTerug('onderdeel', false));
    expect(stapel).toEqual(['/groep', '/instellingen']);
    stapel = drukTerug(stapel, instellingenTerug('lijst'));
    expect(stapel).toEqual(['/groep']);
  });
  it('breed: een onderdeel vervangt de route, terug gaat naar Instellingen en dan naar waar je was', () => {
    let stapel = ['/groep', '/instellingen'];
    stapel = [...stapel.slice(0, -1), '/instellingen/taal']; // breed: replace
    stapel = drukTerug(stapel, instellingenTerug('onderdeel', true));
    expect(stapel).toEqual(['/groep', '/instellingen']);
    stapel = drukTerug(stapel, instellingenTerug('lijst'));
    expect(stapel).toEqual(['/groep']);
  });
  it('zonder geschiedenis valt de lijst terug op Vandaag', () => {
    expect(drukTerug(['/instellingen'], instellingenTerug('lijst'))).toEqual(['/']);
  });
});

describe('instellingenTerug', () => {
  it('de lijst valt zonder geschiedenis terug op Vandaag en is niet vast', () => {
    const t = instellingenTerug('lijst');
    expect(t.naar).toBe('/');
    expect(t.vast).toBeUndefined();
    expect(kiesTerug(true, t.vast === true)).toBe('terug');
  });
  it('een onderdeel gaat naar Instellingen', () => {
    const breed = instellingenTerug('onderdeel', true);
    expect(breed.naar).toBe('/instellingen');
    expect(kiesTerug(true, breed.vast === true)).toBe('naar');
    const smal = instellingenTerug('onderdeel', false);
    expect(smal.naar).toBe('/instellingen');
    expect(smal.vast).toBeUndefined();
    expect(kiesTerug(true, false)).toBe('terug');
  });
});

describe('de schermen van Instellingen', () => {
  const schermen = ['app/instellingen/index.tsx', 'app/instellingen/[onderdeel].tsx'];
  it.each(schermen)('%s wijst nergens hard naar /profiel', (pad) => {
    expect(lees(pad)).not.toMatch(/['"`]\/profiel['"`]/);
  });
  it.each(schermen)('%s haalt zijn terugknop uit de gedeelde keuze', (pad) => {
    expect(lees(pad)).toMatch(/terug=\{instellingenTerug\(/);
  });
  it('Screen bepaalt terug via kiesTerug en niet met een eigen canGoBack-keuze', () => {
    const bron = lees('src/shared/ui/Screen.tsx');
    expect(bron).toMatch(/kiesTerug\(router\.canGoBack\(\), vast\)/);
  });
});
