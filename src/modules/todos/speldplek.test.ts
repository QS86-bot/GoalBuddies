import { describe, expect, it } from 'vitest';

import { plekVanTik, tikVanPlek } from './speldplek';

describe('van een tik naar een plek op de foto', () => {
  it('geeft een fractie van 0 tot 1', () => {
    expect(plekVanTik({ x: 90, y: 150 }, { breedte: 360, hoogte: 200 })).toEqual({ x: 0.25, y: 0.75 });
  });

  it('dezelfde plek op een ander scherm is hetzelfde punt van de foto', () => {
    const plek = plekVanTik({ x: 117, y: 233 }, { breedte: 351, hoogte: 468 });
    const groot = tikVanPlek(plek!, { breedte: 900, hoogte: 1200 });
    expect(groot.x).toBeCloseTo(300, 1);
    expect(groot.y).toBeCloseTo((233 / 468) * 1200, 1);
  });

  it('een tik net buiten de rand landt op de rand', () => {
    const maat = { breedte: 100, hoogte: 100 };
    expect(plekVanTik({ x: -3, y: 104 }, maat)).toEqual({ x: 0, y: 1 });
  });

  it('rondt af op wat de database bewaart', () => {
    expect(plekVanTik({ x: 1, y: 2 }, { breedte: 3, hoogte: 3 })).toEqual({ x: 0.33333, y: 0.66667 });
  });

  it('zonder maat of met een onzinnige tik is er geen plek', () => {
    expect(plekVanTik({ x: 1, y: 1 }, { breedte: 0, hoogte: 100 })).toBeNull();
    expect(plekVanTik({ x: 1, y: 1 }, { breedte: 100, hoogte: 0 })).toBeNull();
    expect(plekVanTik({ x: Number.NaN, y: 1 }, { breedte: 100, hoogte: 100 })).toBeNull();
  });
});
