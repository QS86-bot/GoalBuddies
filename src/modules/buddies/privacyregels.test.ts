import { describe, expect, it } from 'vitest';

import { en } from '../../shared/i18n/en';
import { nl } from '../../shared/i18n/nl';

import { privacyregels, REGELS, samenvattingVoor, type Privacystand } from './privacyregels';

/**
 * Welke regels een groep krijgt — QS8-1066, K09. Of elke regel waar is, toetst `tests/rls/privacyregels.test.ts`
 * tegen de database; hier staat dat de lijst bij elke stand met zichzelf klopt.
 *
 * IJKING — met de hand, 24-12-2026, één mutatie per grendel:
 *   A  `privacy.nooit.gemist` alleen zonder ja -> rood: 'met een ja'.
 *   B  `privacy.ziet.gemist` ook in een beschermde groep -> rood: 'nooit tegelijk'.
 *   C  `samenvattingVoor` negeert `ja` -> rood: 'de samenvatting'.
 */
const stand = (s: Partial<Privacystand> = {}): Privacystand => ({
  zichtbaarheid: 'beschermd',
  team: false,
  ja: false,
  inKlassement: false,
  ...s,
});

const B = [false, true] as const;
const alleStanden: Privacystand[] = (['beschermd', 'open'] as const).flatMap((zichtbaarheid) =>
  B.flatMap((team) => B.flatMap((ja) => B.map((inKlassement) => ({ zichtbaarheid, team, ja, inKlassement })))),
);

describe('privacyregels', () => {
  it('beschermd zonder ja: een gemiste week en XP staan onder "ziet nooit"', () => {
    const { ziet, nooit } = privacyregels(stand());
    expect(nooit).toContain('privacy.nooit.gemist');
    expect(nooit).toContain('privacy.nooit.xp');
    expect(ziet).not.toContain('privacy.ziet.gemist');
    expect(ziet).not.toContain('privacy.ziet.deze_week');
  });

  it('met een ja: nog steeds nooit welke week of welk doel, en wel "Weekpas" en XP', () => {
    const { ziet, nooit } = privacyregels(stand({ ja: true }));
    expect(nooit).toContain('privacy.nooit.gemist');
    expect(ziet).toContain('privacy.ziet.deze_week');
    expect(ziet).toContain('privacy.ziet.xp');
  });

  it('open: de gemiste weken staan onder "ziet"', () => {
    const { ziet, nooit } = privacyregels(stand({ zichtbaarheid: 'open' }));
    expect(ziet).toContain('privacy.ziet.gemist');
    expect(nooit.some((s) => s.startsWith('privacy.nooit.gemist'))).toBe(false);
  });

  it('een teamgroep noemt het aandeel onder "ziet nooit"', () => {
    expect(privacyregels(stand({ team: true })).nooit).toContain('privacy.nooit.aandeel');
  });

  it('bij elke stand staat iets nooit tegelijk onder "ziet" en "ziet nooit"', () => {
    for (const s of alleStanden) {
      const { ziet, nooit } = privacyregels(s);
      const tag = JSON.stringify(s);
      expect(ziet.includes('privacy.ziet.xp'), tag).not.toBe(nooit.includes('privacy.nooit.xp'));
      expect(ziet.includes('privacy.ziet.gemist'), tag).toBe(!nooit.some((k) => k.startsWith('privacy.nooit.gemist')));
      expect(nooit, tag).toContain('privacy.nooit.punten');
    }
  });

  it('de samenvatting: beschermd, beschermd met ja, en open', () => {
    expect(samenvattingVoor(stand())).toBe('privacy.samenvatting.beschermd');
    expect(samenvattingVoor(stand({ ja: true }))).toBe('privacy.samenvatting.beschermd_ja');
    expect(samenvattingVoor(stand({ zichtbaarheid: 'open', ja: true }))).toBe('privacy.samenvatting.open');
  });

  it('elke regel staat in beide catalogi, zonder getal', () => {
    for (const r of REGELS) {
      expect(nl[r.sleutel], r.sleutel).toBeTruthy();
      expect((en as Record<string, string>)[r.sleutel], r.sleutel).toBeTruthy();
      expect(nl[r.sleutel]).not.toMatch(/\d/);
    }
  });
});

describe('de samenvattingen beloven niets wat de reeks verraadt (security-review H1, besluit Quinten 24-12-2026)', () => {
  it.each(['privacy.samenvatting.beschermd', 'privacy.samenvatting.beschermd_ja', 'uitnodiging.kern_beschermd'] as const)(
    '%s noemt de reeks en belooft alleen het weekdoel zelf',
    (k) => {
      expect(nl[k]).toMatch(/reeks/);
      expect(nl[k]).toMatch(/weekdoel/);
      expect(nl[k]).not.toMatch(/nooit een gemiste week|nooit welk doel|gemiste week krijgt niemand/);
      expect(en[k]).toMatch(/streak/);
    },
  );
});

