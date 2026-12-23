import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

const WORTEL = join(__dirname, '..', '..');
const lees = (pad: string) => readFileSync(join(WORTEL, pad), 'utf8');

/** Commentaar eruit met de gedeelde knip; een JSX-commentaar laat dan een leeg `{ }` achter. */
const zonderJsxCommentaar = (bron: string) => zonderCommentaar(bron).replace(/\{\s*\}/g, ' ');

/**
 * De vaste ingang naar de vragenlijst staat onder Over jou — QS8-1038 (was: op Profiel onder de kaart Reeks,
 * QS8-899; daarvoor onder Instellingen, QS8-817).
 *
 * ⚠️ **Besluit Quinten (23-11-2026, 17:06 UTC, variant B).** De kaart staat er **voor iedereen en
 *    altijd**: ook na "Niet nu" op Vandaag en ook na invullen (criterium 2). Een voorwaarde voor
 *    de kaart (`cond ? <VragenlijstIngang …/> : null`, `cond && …`) breekt dat, en deze toets vraagt
 *    daarom dat de kaart als kaal element in het paneel Over jou staat, na naam en foto.
 *
 * ⚠️ Wat de kaart dóét, en dat de vragenlijst de parameter leest, toetst
 *    `tests/render/vragenlijst-ingang.test.ts` met de echte componenten.
 */
describe('de vaste ingang naar de vragenlijst onder Over jou', () => {
  const bron = zonderJsxCommentaar(lees('src/schermen/instellingen/Instellingenscherm.tsx'));
  const begin = bron.indexOf('function OverJouPaneel(');
  const paneel = bron.slice(begin, bron.indexOf('\n}\n', begin));

  it('staat in Over jou na de foto, zonder voorwaarde', () => {
    expect(begin).toBeGreaterThan(-1);
    expect(paneel).toMatch(/<Avatarkaart[^>]*\/>\s*<VragenlijstIngang\s+profiel=\{p\}\s*\/>/);
  });

  it('is het echte kaartcomponent uit de vragenlijst, en geen kopie', () => {
    expect(bron).toMatch(/import\s*\{\s*VragenlijstIngang\s*\}\s*from\s*'@\/schermen\/vragenlijst'/);
    expect(bron).not.toMatch(/function\s+VragenlijstIngang\b/);
  });
});
