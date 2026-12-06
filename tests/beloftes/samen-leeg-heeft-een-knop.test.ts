import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * Wie nog geen groep heeft, kan er vanaf `/doel/samen` een maken — QS8-838.
 *
 * ⚠️⚠️ **De lege staat zei "Maak er een aan" en had geen knop.** De knop
 *    "Nieuwe groep maken" stond alleen in `KiesGroep`, en dat rendert pas als de
 *    `AsyncView` van `Samen()` niet leeg is. Leeg betekent daar: geen eigen groep
 *    en dit doel nergens gekoppeld. Dat is precies de nieuwe gebruiker die dit
 *    scherm direct na zijn eerste doel ziet (`naEenNieuwDoel()`). Zelfde klasse
 *    als `buddyzoek-ook-zonder-groep.test.ts` (regel 18, vraag 5).
 *
 * ⚠️ **Deze toets grijpt naar een plek** (regel 18, vraag 4). Er is geen renderer
 *    voor schermen; hij leest de bron zonder commentaar. Verhuist de lege staat,
 *    dan verhuist deze toets mee.
 *
 * Met de hand gebroken (06-12-2026), één mutatie per grendel:
 *   - `action: …` uit de lege staat → "de lege staat draagt een knop…" rood;
 *   - `nieuweGroep` naar `router.push('/')` → "…die naar /groep/nieuw gaat" rood.
 */

const BRON = zonderCommentaar(
  readFileSync(join(__dirname, '..', '..', 'app', 'doel', 'samen.tsx'), 'utf8'),
);

/** Het lichaam van één functie op het hoogste niveau, tot de eerstvolgende `}` op kolom 0. */
function lichaam(kop: string): string {
  const start = BRON.indexOf(kop);
  if (start < 0) throw new Error(`niet gevonden: ${kop}`);
  const eind = BRON.indexOf('\n}\n', start);
  return BRON.slice(start, eind < 0 ? undefined : eind);
}

/** Het object dat `Samen()` als `empty` aan zijn `AsyncView` geeft. */
function legeStaat(): string {
  const samen = lichaam('export default function Samen(');
  const start = samen.indexOf('empty={{');
  if (start < 0) throw new Error('geen empty={{ in Samen()');
  const eind = samen.indexOf('}}', start);
  return samen.slice(start, eind + 2);
}

describe('de lege staat van /doel/samen', () => {
  it('de lege staat draagt een knop "Nieuwe groep maken"', () => {
    expect(legeStaat()).toMatch(/action:\s*\{\s*label:\s*t\('samen\.nieuwe_groep'\),\s*onPress:\s*nieuweGroep\s*\}/);
  });

  it('…die naar /groep/nieuw gaat, met het doel erbij', () => {
    const samen = lichaam('export default function Samen(');
    expect(samen).toMatch(
      /const nieuweGroep = \(\) => router\.push\(`\/groep\/nieuw\?doel=\$\{encodeURIComponent\(doelId\)\}`\);/,
    );
  });

  it('KiesGroep gebruikt hetzelfde pad, zodat de twee knoppen niet uit de pas lopen', () => {
    expect(lichaam('export default function Samen(')).toContain('onNieuweGroep={nieuweGroep}');
  });
});
