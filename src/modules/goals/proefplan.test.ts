import { describe, expect, it } from 'vitest';

import {
  DRUKTES,
  ERVARINGEN,
  maakProefplan,
  PROEFPLAN_WEKEN,
  proefplanInvoerSchema,
  type ProefplanInvoer,
} from './proefplan';

function invoer(over: Partial<ProefplanInvoer> = {}): ProefplanInvoer {
  return { doel: 'Hardlopen', dagenPerWeek: 5, drukte: 'gewoon', ervaring: 'nieuw', ...over };
}

const lijst = (p: ReturnType<typeof maakProefplan>, k: 'plafondDagen' | 'vloerDagen') =>
  p.weken.map((w) => w[k]);

describe('maakProefplan', () => {
  it('geeft voor 5 dagen, gewoon, nieuw plafond 2/3/4/5 en vloer 1/1/2/2', () => {
    const p = maakProefplan(invoer());
    expect(lijst(p, 'plafondDagen')).toEqual([2, 3, 4, 5]);
    expect(lijst(p, 'vloerDagen')).toEqual([1, 1, 2, 2]);
  });

  it('groeit bij een volle week een dag per twee weken, met vloer 1', () => {
    const p = maakProefplan(invoer({ dagenPerWeek: 7, drukte: 'vol' }));
    expect(lijst(p, 'plafondDagen')).toEqual([3, 3, 4, 4]);
    expect(lijst(p, 'vloerDagen')).toEqual([1, 1, 1, 1]);
  });

  it('houdt de invarianten voor alle 63 combinaties', () => {
    for (let dagen = 1; dagen <= 7; dagen++) {
      for (const drukte of DRUKTES) {
        for (const ervaring of ERVARINGEN) {
          const i = invoer({ dagenPerWeek: dagen, drukte, ervaring });
          const p = maakProefplan(i);
          expect(p.weken).toHaveLength(PROEFPLAN_WEKEN);
          expect(maakProefplan(i)).toEqual(p);
          p.weken.forEach((w, n) => {
            expect(w.vloerDagen).toBeGreaterThanOrEqual(1);
            expect(w.vloerDagen).toBeLessThanOrEqual(w.plafondDagen);
            expect(w.plafondDagen).toBeLessThanOrEqual(dagen);
            const vorige = p.weken[n - 1];
            if (vorige) {
              expect(w.plafondDagen).toBeGreaterThanOrEqual(vorige.plafondDagen);
              expect(w.vloerDagen).toBeGreaterThanOrEqual(vorige.vloerDagen);
            }
          });
        }
      }
    }
  });
});

describe('proefplanInvoerSchema', () => {
  const doel = (d: string) => proefplanInvoerSchema.safeParse(invoer({ doel: d }));

  it('weigert te kort en te lang, geteld in codepunten', () => {
    expect(doel('ab').success).toBe(false);
    expect(doel('😀'.repeat(201)).success).toBe(false);
    expect(doel('😀'.repeat(200)).success).toBe(true);
    expect(doel('👨‍👩‍👧‍👦'.repeat(28)).success).toBe(true); // 7 codepunten per gezin, 196
  });

  it('weigert dagen buiten 1 tot en met 7 en onbekende keuzes', () => {
    expect(proefplanInvoerSchema.safeParse(invoer({ dagenPerWeek: 0 })).success).toBe(false);
    expect(proefplanInvoerSchema.safeParse(invoer({ dagenPerWeek: 8 })).success).toBe(false);
    expect(proefplanInvoerSchema.safeParse({ ...invoer(), drukte: 'x' }).success).toBe(false);
  });

  it('haalt een regelovergang uit het doel', () => {
    const r = proefplanInvoerSchema.safeParse(invoer({ doel: 'Hard\nlopen' }));
    expect(r.success && r.data.doel.includes('\n')).toBe(false);
  });
});
