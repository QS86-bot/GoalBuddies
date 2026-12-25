import { describe, expect, it } from 'vitest';

import { t } from '../i18n';

import { aantalDeeltjes, magVieren, reeksVoorWeek, stipPlek, viering, weekTitel, type VieringSoort } from './vieringen';

const ALLE: readonly VieringSoort[] = ['weekdoel', 'mijlpaal', 'doel'];

describe('viering', () => {
  /**
   * ⚠️ Acceptatiecriterium 1: weekdoel < mijlpaal < doel. Zonder deze test is
   *    "drie niveaus" een belofte in een issue en niet iets dat de code
   *    afdwingt — en dan tikt iemand ooit een niveau gelijk zonder het te
   *    merken.
   */
  it('loopt strikt op in intensiteit', () => {
    const niveaus = ALLE.map((s) => viering(s).niveau);
    expect(niveaus).toEqual([1, 2, 3]);

    const duren = ALLE.map((s) => viering(s).duurMs);
    expect(duren[0]).toBeLessThan(duren[1] ?? 0);
    expect(duren[1]).toBeLessThan(duren[2] ?? 0);
  });

  it('geeft elke soort een eigen titel en tekst', () => {
    const titels = new Set(ALLE.map((s) => viering(s).titel));
    expect(titels.size).toBe(ALLE.length);

    for (const soort of ALLE) {
      expect(viering(soort).tekst.length, soort).toBeGreaterThan(20);
    }
  });

  /**
   * ⚠️ Domeinregel 8: de vloer halen betekent dat de week telt. Er is dus geen
   *    zuiniger feestje voor de vloer — het verschil zit in de punten, niet in
   *    de toon. Deze test legt vast dat er precies drie soorten zijn.
   */
  it('kent geen apart, zuiniger moment voor de vloer', () => {
    expect(ALLE).toHaveLength(3);
    expect(ALLE).not.toContain('vloer');
  });
});

describe('aantalDeeltjes', () => {
  it('schaalt mee met het niveau', () => {
    expect(aantalDeeltjes(1, false)).toBeLessThan(aantalDeeltjes(2, false));
    expect(aantalDeeltjes(2, false)).toBeLessThan(aantalDeeltjes(3, false));
  });

  /**
   * Acceptatiecriterium 2. Voor iemand met vestibulaire klachten is
   * rondvliegende confetti misselijkmakend, en dit is een app die je elke week
   * opent.
   */
  it('tekent niets bij prefers-reduced-motion, op elk niveau', () => {
    for (const niveau of [1, 2, 3] as const) {
      expect(aantalDeeltjes(niveau, true), `niveau ${niveau}`).toBe(0);
    }
  });

  it('tekent wél iets als er geen bezwaar is — de positieve controle', () => {
    for (const niveau of [1, 2, 3] as const) {
      expect(aantalDeeltjes(niveau, false), `niveau ${niveau}`).toBeGreaterThan(0);
    }
  });
});

describe('de week die meteen telt (QS8-926)', () => {
  it('zegt nooit dat een buddy goedkeurde, en heeft dezelfde vorm als het gewone weekfeest', () => {
    const zelf = viering('zelfbevestigd');
    const gewoon = viering('weekdoel');

    expect(zelf.titel).not.toBe(gewoon.titel);
    expect(zelf.tekst).not.toBe(gewoon.tekst);
    expect(zelf.tekst.length).toBeGreaterThan(20);
    expect(zelf.niveau).toBe(gewoon.niveau);
    expect(zelf.duurMs).toBe(gewoon.duurMs);
  });
});

describe('magVieren', () => {
  it('viert alleen wat aan staat en nog niet gezien is', () => {
    expect(magVieren({ aan: true, alGezien: false })).toBe(true);
    expect(magVieren({ aan: false, alGezien: false })).toBe(false);
    expect(magVieren({ aan: true, alGezien: true })).toBe(false);
    expect(magVieren({ aan: false, alGezien: true })).toBe(false);
  });
});

describe('de weekviering wisselt, en noemt alleen een getal dat klopt (QS8-1066, K08)', () => {
  it('dezelfde week geeft altijd dezelfde zin, twee weken naast elkaar een andere', () => {
    expect(weekTitel('2026-11-23', null)).toBe(weekTitel('2026-11-23', null));
    expect(weekTitel('2026-11-23', null)).not.toBe(weekTitel('2026-11-22', null));
    expect([t('viering.wissel.week_binnen'), t('viering.wissel.staat')]).toContain(weekTitel('2026-11-23', 1));
  });

  it('"op rij" pas vanaf twee, en alleen met het getal dat binnenkomt', () => {
    expect(weekTitel('2026-11-23', 4)).toBe(t('viering.wissel.op_rij', { n: 4 }));
    expect(weekTitel('2026-11-23', 1)).not.toContain('1');
    expect(weekTitel('2026-11-23', null)).not.toMatch(/\d/);
  });

  it('de reeks telt alleen mee als de laatst getelde cyclus deze week is', () => {
    expect(reeksVoorWeek({ huidigeReeks: 4, laatsteCyclus: '2026-11-23' }, '2026-11-23')).toBe(4);
    expect(reeksVoorWeek({ huidigeReeks: 4, laatsteCyclus: '2026-11-16' }, '2026-11-23')).toBeNull();
    expect(reeksVoorWeek({ huidigeReeks: 4 }, '2026-11-23')).toBeNull();
    expect(reeksVoorWeek(undefined, '2026-11-23')).toBeNull();
  });

  it('elke stip staat in de rand: een kant, en een plek erlangs die binnen de hoeken blijft', () => {
    const kanten = new Set<string>();
    for (let i = 0; i < 36; i += 1) {
      const p = stipPlek(i);
      kanten.add(p.kant);
      expect(p.langs).toBeGreaterThanOrEqual(4);
      expect(p.langs).toBeLessThanOrEqual(92);
    }
    expect([...kanten].sort()).toEqual(['boven', 'links', 'onder', 'rechts']);
  });

  it('de prestatieregel noemt geen getal', () => {
    expect(t('viering.prestatie')).not.toMatch(/\d/);
    expect(t('viering.prestatie_bekijken')).not.toMatch(/\d/);
  });
});
