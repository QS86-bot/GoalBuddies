/**
 * De maten van de voortgangsring (QS8-999), los van de tekening zodat een test ze kan toetsen.
 *
 * ⚠️ Zonder imports, zoals `weekbalk-vorm.ts`: `react-native-svg` laadt niet in een node-test.
 */
export const RING = { maat: 48, dikte: 5 } as const;

export const RING_STRAAL = (RING.maat - RING.dikte) / 2;

/**
 * De `strokeDasharray` van de vulling, of `null` bij 0%.
 *
 * ⚠️ `null` en geen lege streep: met een ronde lijnkop tekent een streep van lengte 0 alsnog een stip, en
 *    dan lijkt er voortgang waar er geen is.
 */
export function ringVulling(procent: number): string | null {
  if (procent <= 0) return null;
  const omtrek = 2 * Math.PI * RING_STRAAL;
  return `${(omtrek * Math.min(100, procent)) / 100} ${omtrek}`;
}
