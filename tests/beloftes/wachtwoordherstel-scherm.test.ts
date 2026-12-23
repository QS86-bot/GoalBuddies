import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * De schermen van wachtwoord vergeten stellen hun beslissingen niet zelf — QS8-1059.
 *
 * ⚠️ Een bronbewaking en geen render, om dezelfde reden als `aanmeldscherm.test.ts`:
 *    er is geen renderer. `src/modules/auth/wachtwoordherstel.test.ts` toetst de
 *    beslissingen; deze test toetst dat de schermen ze nog gebruiken, en dat geen
 *    scherm Supabase Auth zelf aanroept (dan omzeilt het de filter die de
 *    bevestiging neutraal houdt).
 *
 * IJKING — met de hand gedraaid op 23-12-2026:
 *   A  de link op /aanmelden weggehaald                                → 1 rood
 *   B  `resetPasswordForEmail` rechtstreeks in het aanvraagscherm      → 1 rood
 *   C  `herstelstand(` vervangen door een eigen `session ? … : …`      → 1 rood
 */
const WORTEL = join(__dirname, '..', '..');

function lees(pad: string): string {
  const vol = join(WORTEL, pad);
  expect(existsSync(vol), `${pad} bestaat niet meer: verhuisd? neem deze test mee`).toBe(true);
  return zonderCommentaar(readFileSync(vol, 'utf8')).replace(/\s+/g, ' ');
}

describe('wachtwoord vergeten op de schermen', () => {
  it('het inlogscherm biedt de link, alleen in de inlogmodus', () => {
    expect(lees('app/aanmelden.tsx')).toMatch(/\{\s*nieuw \? null : \( <Button variant="stil" onPress={\(\) => router\.push\(VERGETEN_PAD\)/);
  });

  it('geen scherm roept Supabase Auth voor herstel zelf aan', () => {
    for (const pad of ['app/aanmelden.tsx', 'app/wachtwoord-vergeten.tsx', 'app/wachtwoord-nieuw.tsx']) {
      expect(lees(pad), pad).not.toMatch(/resetPasswordForEmail|updateUser|supabase\(\)/);
    }
    expect(lees('app/wachtwoord-vergeten.tsx')).toContain('vraagHerstelAan(');
    expect(lees('app/wachtwoord-nieuw.tsx')).toContain('stelNieuwWachtwoordIn(');
  });

  it('het herstelscherm laat herstelstand() beslissen wat het toont', () => {
    expect(lees('app/wachtwoord-nieuw.tsx')).toContain('herstelstand({');
  });
});
