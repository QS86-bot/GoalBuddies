/** Na zoveel weken op rij is de balk van het reekschip weer vol. */
const WEKEN_PER_BALK = 4;

/**
 * Hoe vol de balk onder de reeks is, van 0 tot 1 — QS8-1062 (K22).
 *
 * ⚠️ **De balk hoort bij de reeks en nooit bij punten** (domeinregel 10): de invoer is alleen het aantal weken op rij.
 */
// TODO(QS8-1062): wacht op besluit
export function reeksbalkVulling(reeks: number): number {
  if (reeks <= 0) return 0;
  const rest = reeks % WEKEN_PER_BALK;
  return rest === 0 ? 1 : rest / WEKEN_PER_BALK;
}
