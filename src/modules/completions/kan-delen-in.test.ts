import { describe, expect, it } from 'vitest';

import { kanDelenIn, type Deelgroep } from './deelpoort';

/**
 * Het deelblok staat alleen waar delen kán (code-critic batch ronde 2). Dezelfde toets als `mijn_weekdelingen()` (0423);
 * de database beslist, dit voorkomt alleen een blok dat iets belooft wat daar nooit komt.
 */
const gewoon: Deelgroep = { status: 'active', automatisch: false, organization_id: null, ontdekbaar: false, ooit_vindbaar: false };

describe('kanDelenIn()', () => {
  it('ja in een gewone groep', () => {
    expect(kanDelenIn(gewoon)).toBe(true);
  });

  it.each([
    ['gearchiveerd', { status: 'archived' }],
    ['van een organisatie', { organization_id: 'org' }],
    ['automatisch gevormd', { automatisch: true }],
    ['vindbaar', { ontdekbaar: true }],
    ['ooit vindbaar', { ooit_vindbaar: true }],
  ])('nee als de groep %s is', (_naam, anders) => {
    expect(kanDelenIn({ ...gewoon, ...anders })).toBe(false);
  });

  it('nee bij een server zonder ooit_vindbaar', () => {
    const { ooit_vindbaar: _weg, ...zonder } = gewoon;
    expect(kanDelenIn(zonder)).toBe(false);
  });
});
