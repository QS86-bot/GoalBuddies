import { describe, expect, it } from 'vitest';

import { geverNamen, metEigenSoort, nieuwePorties } from './applaus-weergave';

describe('nieuwePorties', () => {
  it('slaat null en al geziene voltooiingen over en ontdubbelt', () => {
    expect(nieuwePorties(['a', null, 'b', 'a', 'c'], new Set(['c']), 50)).toEqual([['a', 'b']]);
  });

  it('knipt in porties van de gevraagde grootte, zodat er geen verzoek per bericht komt', () => {
    const ids = Array.from({ length: 5 }, (_, i) => `id${i}`);
    expect(nieuwePorties(ids, new Set(), 2)).toEqual([['id0', 'id1'], ['id2', 'id3'], ['id4']]);
  });

  it('geeft niets terug als alles al gezien is', () => {
    expect(nieuwePorties(['a'], new Set(['a']), 50)).toEqual([]);
  });
});

describe('metEigenSoort', () => {
  it('zet aan en terug zonder de oude map te veranderen', () => {
    const leeg = new Map<string, ReadonlySet<'applaus' | 'top' | 'sterk'>>();
    const aan = metEigenSoort(leeg, 'a', 'top', true);
    expect(aan.get('a')?.has('top')).toBe(true);
    expect(leeg.size).toBe(0);
    expect(metEigenSoort(aan, 'a', 'top', false).get('a')?.has('top')).toBe(false);
  });

  it('laat andere soorten en voltooiingen staan', () => {
    const start = metEigenSoort(metEigenSoort(new Map(), 'a', 'applaus', true), 'b', 'sterk', true);
    const na = metEigenSoort(start, 'a', 'top', true);
    expect([...(na.get('a') ?? [])].sort()).toEqual(['applaus', 'top']);
    expect(na.get('b')?.has('sterk')).toBe(true);
  });
});

describe('geverNamen', () => {
  it('gebruikt de naam en valt voor een onbekende of lege naam terug op de neutrale vervanging', () => {
    const namen = new Map([['u1', 'Anna'], ['u2', '  ']]);
    expect(geverNamen(['u1', 'u2', 'u3'], namen, 'een groepslid')).toEqual(['Anna', 'een groepslid', 'een groepslid']);
  });
});
