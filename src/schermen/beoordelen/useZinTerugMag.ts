import { groepenMetZinTerug } from '@/modules/buddies';
import { useAsync } from '@/shared/ui';

/**
 * De groepen in de wachtrij waar een zin terug mag — QS8-1065, K07.
 *
 * ⚠️ `null` zolang het niet bekend is, en dan staat het veld er niet: dicht bij twijfel, zie `groepenMetZinTerug()`.
 *    De sleutel is de gesorteerde lijst groeps-id's, zodat een verversing van de wachtrij met dezelfde groepen niets
 *    opnieuw ophaalt.
 */
export function useZinTerugMag(rijen: readonly { readonly group_id: string }[] | undefined): ReadonlySet<string> | null {
  const sleutel = [...new Set((rijen ?? []).map((r) => r.group_id))].sort().join(',');
  const { data } = useAsync(
    async () => ({ sleutel, groepen: await groepenMetZinTerug(sleutel === '' ? [] : sleutel.split(',')) }),
    [sleutel],
  );

  // De sleutel gaat mee in het antwoord: een antwoord voor een vorige wachtrij telt niet.
  return data !== undefined && data.sleutel === sleutel ? data.groepen : null;
}
