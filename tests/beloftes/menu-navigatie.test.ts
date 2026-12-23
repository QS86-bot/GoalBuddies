/**
 * Een tik in het menu wist het scherm waar je vandaan kwam niet — QS8-905.
 *
 * 📏 Live gemeten (23-12-2026): Doelen, menu, Instellingen, terug, en je stond op Vandaag. De menuknop deed `replace`
 *    voor elke bestemming; voor Instellingen, dat buiten de tabbladen staat, wiste dat Doelen uit de geschiedenis.
 *    De naad met de echte navigator toetst `tests/browser/terug-via-het-menu.test.ts`; dit is de keuze zelf en de
 *    aansluiting in de bron.
 *
 * IJKING, met de hand, 23-12-2026: `vervangtBijMenu` altijd `true` -> de gevallen buiten de tabbladen hier rood; de `Link`
 * in `Taakbalk.tsx` terug naar een kale `replace` -> de bronregel rood.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { vervangtBijMenu } from '../../src/shared/ui/menunavigatie';
import { MENU_BESTEMMINGEN, TABBLADEN } from '../../src/shared/ui/tabbladen';

describe('vervangtBijMenu', () => {
  it('een tabblad als bestemming vervangt: wisselen is geen stap terug', () => {
    for (const tab of TABBLADEN) expect(vervangtBijMenu(tab.pad, false), tab.pad).toBe(true);
  });
  // Sinds QS8-1038 heeft het menu geen bestemming buiten de tabbladen meer: Instellingen hangt onder Profiel. De
  // regel voor een scherm buiten de tabbladen blijft gelden voor wie er later een toevoegt.
  it('een bestemming buiten de tabbladen zet een stap bij, zodat terug naar het vorige scherm gaat', () => {
    expect(vervangtBijMenu('/instellingen', false)).toBe(false);
  });
  it('het scherm waar je al staat vervangt, ook buiten de tabbladen', () => {
    expect(vervangtBijMenu('/instellingen', true)).toBe(true);
  });
  it('elke menubestemming buiten de tabbladen zet een stap bij', () => {
    const tabs = new Set(TABBLADEN.map((t) => t.pad));
    for (const b of MENU_BESTEMMINGEN.filter((x) => !tabs.has(x.pad))) {
      expect(vervangtBijMenu(b.pad, false), b.pad).toBe(false);
    }
  });
});

describe('de aansluiting in het menu', () => {
  const bron = zonderCommentaar(
    readFileSync(fileURLToPath(new URL('../../src/shared/ui/Taakbalk.tsx', import.meta.url)), 'utf8'),
  );
  it('elke menulink kiest replace via vervangtBijMenu en nooit kaal', () => {
    const links = [...bron.matchAll(/<Link\b[^>]*>/g)].map((m) => m[0]);
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toMatch(/replace=\{vervangtBijMenu\(/);
  });
});
