import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { OAUTH_GOOGLE_VLAG, oauthProviders } from '@/modules/auth/oauth-aanbod';

const WORTEL = join(__dirname, '..', '..');
const SCHERM = join(WORTEL, 'app', 'aanmelden.tsx');
const API = join(WORTEL, 'src', 'modules', 'auth', 'api.ts');
const WORKFLOW = join(WORTEL, '.github', 'workflows', 'deploy-web.yml');

/** Het `env:`-blok van één stap in de deployworkflow, tot de volgende stap. */
function stapBlok(yml: string, naam: string): string {
  const begin = yml.indexOf(`- name: ${naam}`);
  expect(begin, `stap "${naam}" niet gevonden in deploy-web.yml`).toBeGreaterThanOrEqual(0);
  const einde = yml.indexOf('\n      - name:', begin + 1);
  return yml.slice(begin, einde < 0 ? undefined : einde);
}

/**
 * Het aanmeldscherm toont geen OAuth-knop zolang de provider uitstaat, en nooit
 * een Apple-knop — QS8-877 (besluit A van 22-09-2026, V10 van 09-12-2026).
 *
 * ⚠️ **De belofte is van het scherm, niet van de helper.** `oauthProviders()` is
 *    een onderdeel; dat het scherm hem als enige bron voor de knoppen neemt, is de
 *    naad. Er is geen renderer in dit project (zie `aanmeldscherm.test.ts`), dus
 *    het tweede deel is een bronbewaking.
 *
 * ⚠️ **Terugkomen van Google is een omgevingswaarde.** Sinds QS8-25 zet
 *    `.github/workflows/deploy-web.yml` `EXPO_PUBLIC_OAUTH_GOOGLE: aan` in de
 *    droge én de echte deploy. De laatste groep hieronder legt die naad vast: de
 *    waarde in de workflow is precies wat `oauthProviders()` als "aan" leest.
 *
 * IJKING — met de hand gedraaid op 09-12-2026, één mutatie per grendel:
 *
 *   A  `oauthProviders` geeft altijd `['google']`                       → rood
 *   B  `'apple'` terug in `OAuthProvider` en in een `<Button>`          → rood
 *   C  het scherm tekent `<Button …>Google</Button>` buiten `providers` → rood
 *   D  `oauthProviders(...)` uit het scherm gehaald                     → rood
 *
 * IJKING van de workflowgroep (QS8-25, 30-12-2026), met de hand:
 *
 *   E  `EXPO_PUBLIC_OAUTH_GOOGLE: ja` in de echte deploy                → rood
 *   F  de regel weg uit de droge run                                     → rood
 *   G  `${{ secrets.EXPO_PUBLIC_OAUTH_GOOGLE }}` als waarde              → rood
 */

/** Commentaar eruit via de gedeelde knip (URL-vorm geijkt, QS8-412) en witruimte plat. */
function plat(bron: string): string {
  return zonderCommentaar(bron).replace(/\s+/g, ' ');
}

function schermbron(): string {
  return plat(readFileSync(SCHERM, 'utf8'));
}

describe('oauthProviders: zonder vlag geen enkele knop', () => {
  it.each([undefined, '', '  ', 'uit', 'nee', 'true', '1'])(
    'geeft niets bij %j',
    (vlag) => {
      expect(oauthProviders(vlag)).toEqual([]);
    },
  );

  it('geeft alleen Google bij de vlag, en nooit Apple', () => {
    expect(oauthProviders(OAUTH_GOOGLE_VLAG)).toEqual(['google']);
    expect(oauthProviders(' AAN ')).toEqual(['google']);
    expect(oauthProviders('apple')).toEqual([]);
    expect(oauthProviders('aan')).not.toContain('apple');
  });
});

describe('het aanmeldscherm tekent geen knop buiten oauthProviders om', () => {
  it('vindt het scherm — anders bewaakt de rest niets', () => {
    expect(() => statSync(SCHERM), 'app/aanmelden.tsx is verdwenen of hernoemd').not.toThrow();
    expect(() => statSync(API)).not.toThrow();
  });

  it('haalt zijn providers uit oauthProviders met de vlag uit de omgeving', () => {
    expect(schermbron()).toMatch(/oauthProviders\(clientEnv\(\)\.oauthGoogle\)/);
  });

  it('verbergt het hele blok zolang er geen provider is', () => {
    expect(schermbron()).toMatch(/providers\.length === 0 \? null :/);
  });

  it('maakt elke providerknop uit die lijst en met geen enkele provider met de hand', () => {
    const bron = schermbron();
    expect(bron).toMatch(/providers\.map\(/);
    expect(bron).not.toMatch(/metProvider\(\s*['"]/);
  });

  it('kent Apple niet: niet in het scherm en niet in het type OAuthProvider', () => {
    expect(schermbron()).not.toMatch(/apple/i);
    const type = /export type OAuthProvider =([^;]*);/.exec(plat(readFileSync(API, 'utf8')))?.[1];
    expect(type, 'geen `export type OAuthProvider` gevonden').toBeDefined();
    expect(type).not.toMatch(/apple/i);
    expect(type).toMatch(/google/);
  });
});

/**
 * ⚠️ **De naad tussen de workflow en de helper (QS8-25).** Een vlag die de
 *    workflow wel zet maar met een waarde die `oauthProviders()` niet herkent
 *    (`true`, `ja`), geeft een build zonder knop en een groene deploy. Daarom
 *    toetst deze groep niet dát de regel er staat, maar dat de waarde de knop
 *    oplevert, in beide stappen: de droge run bouwt de bundel die gescand wordt.
 */
describe('de deployworkflow zet de Google-vlag zoals de helper hem leest', () => {
  it.each(['Droge run', 'Echte deploy'])('in de stap %s', (stap) => {
    const blok = stapBlok(readFileSync(WORKFLOW, 'utf8'), stap);
    const waarde = /^\s+EXPO_PUBLIC_OAUTH_GOOGLE:\s*(\S+)\s*$/m.exec(blok)?.[1];
    expect(waarde, `EXPO_PUBLIC_OAUTH_GOOGLE ontbreekt in de stap ${stap}`).toBeDefined();
    expect(waarde, 'de vlag is een vaste waarde, geen geheim').not.toMatch(/secrets\./);
    expect(oauthProviders(waarde)).toEqual(['google']);
  });
});
