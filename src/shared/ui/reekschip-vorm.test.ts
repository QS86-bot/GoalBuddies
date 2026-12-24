import { describe, expect, it } from 'vitest';

import { reeksbalkVulling } from './reekschip-vorm';

/**
 * De balk onder de reeks — QS8-1062 (K22). Voorlopig: vier weken per volle balk (wacht op besluit).
 *
 * IJKING — met de hand, 24-12-2026: `rest === 0 ? 1 : …` vervangen door `rest / WEKEN_PER_BALK` -> rood: de volle balk.
 */
describe('reeksbalkVulling', () => {
  it.each([
    [0, 0],
    [1, 0.25],
    [3, 0.75],
    [4, 1],
    [5, 0.25],
    [8, 1],
  ])('%i weken vult %f', (reeks, vulling) => {
    expect(reeksbalkVulling(reeks)).toBe(vulling);
  });
});
