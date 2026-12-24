/**
 * Het profielscherm van de onboarding — K14 en K17 (QS8-1063).
 *
 * ⚠️ Een bronscan omdat dit scherm onder de render-mocks niet laadt (zie `tests/render/scherm.ts`). De
 *    belofte: één avatar (die van de kaart), geen microfoon en geen info bij de naam, en de stijl kies je hier.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

const bron = zonderCommentaar(readFileSync(new URL('../../app/onboarding/profiel.tsx', import.meta.url), 'utf8'));
const naamveld = /<Field\b[\s\S]*?\/>/.exec(bron)?.[0] ?? '';

describe('onboarding profiel', () => {
  it('toont geen tweede avatar naast de naam en geen info erbij', () => {
    expect(bron).not.toMatch(/<Avatar[\s/>]/);
    expect(bron).not.toContain('Toelichting');
    expect(bron).toContain('<Avatarkaart');
  });

  it('heeft een naamveld zonder spraak', () => {
    expect(naamveld).toContain("t('onboarding.naam')");
    expect(naamveld).toMatch(/\bzonderSpraak\b/);
  });

  it('laat de stijl hier kiezen', () => {
    expect(bron).toContain('<Stijltegels');
  });

  it('telt geen schermen af', () => {
    expect(bron).not.toContain('eyebrow');
  });
});
