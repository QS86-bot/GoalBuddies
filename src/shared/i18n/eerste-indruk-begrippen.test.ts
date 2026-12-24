import { describe, expect, it } from 'vitest';

import { en } from './en';
import { nl } from './nl';

/**
 * De eerste indruk noemt de begrippen van de app niet — QS8-1063, K69 en V3.
 *
 * Welkom, aanmelden, de inboxstap en de onboarding leggen nog niets uit; elk begrip komt op de plek waar je het voor het
 * eerst ziet (vloer en plafond op `/doel/plan`). De sleutels komen uit de catalogus zelf, dus een nieuwe telt mee.
 *
 * IJKING — met de hand, 24-12-2026: 'vloer' in `onboarding.verder` (nl) of 'point' in de Engelse → 'noemt geen enkel
 * begrip van de app' rood voor die taal.
 */
const EERSTE_INDRUK = /^(welkom|aanmelden|auth\.inbox|onboarding)\./;

const BEGRIPPEN = {
  nl: /vloer|plafond|weekpas|adempauze|dagzet|ketting|\bxp\b|\bpunt(en)?\b/i,
  en: /\bfloor|ceiling|week ?pass|breather|daily move|\bchain\b|\bxp\b|\bpoints?\b/i,
} as const;

const sleutelsVan = (catalogus: Record<string, string>) =>
  Object.keys(catalogus).filter((s) => EERSTE_INDRUK.test(s));

describe.each([
  ['nl', nl],
  ['en', en],
] as const)('de eerste indruk (%s)', (taal, catalogus: Record<string, string>) => {
  it('vindt genoeg sleutels, per onderdeel', () => {
    const sleutels = sleutelsVan(catalogus);
    expect(sleutels.length).toBeGreaterThanOrEqual(30);
    for (const begin of ['welkom.', 'aanmelden.', 'auth.inbox', 'onboarding.']) {
      expect(sleutels.some((s) => s.startsWith(begin)), begin).toBe(true);
    }
  });

  it('noemt geen enkel begrip van de app', () => {
    const fout = sleutelsVan(catalogus).filter((s) => BEGRIPPEN[taal].test(catalogus[s] ?? ''));
    expect(fout).toEqual([]);
  });
});

describe('de zeef ziet de begrippen wel', () => {
  it.each(['De vloer telt', 'Een plafond', 'je weekpas', 'een adempauze', 'de Dagzet', 'De Ketting', 'je XP', 'één punt', 'twee punten'])(
    'nl: %s',
    (zin) => expect(BEGRIPPEN.nl.test(zin)).toBe(true),
  );
  it.each(['the floor', 'a ceiling', 'a week pass', 'a breather', 'your Daily Move', 'the Chain', 'your XP', 'one point', 'two points'])(
    'en: %s',
    (zin) => expect(BEGRIPPEN.en.test(zin)).toBe(true),
  );
});
