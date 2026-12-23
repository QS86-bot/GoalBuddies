/**
 * Welke regel er onder een wachtende week staat, of geen: QS8-1017 (niemand kan goedkeuren) gaat vóór QS8-1053 (de
 * drempel is niet meer te halen).
 */
export function regelOnderWeek(
  weekdoel: { readonly id: string; readonly goal_id: string },
  zonderBeoordelaar: ReadonlySet<string>,
  zonderTermijn: ReadonlySet<string>,
): 'zonder_buddy' | 'zonder_termijn' | null {
  if (zonderBeoordelaar.has(weekdoel.goal_id)) return 'zonder_buddy';
  if (zonderTermijn.has(weekdoel.id)) return 'zonder_termijn';
  return null;
}
