import { useEffect, useState } from 'react';

import { groepenMetZinTerug } from '@/modules/buddies';

/**
 * De groepen in de wachtrij waar een zin terug mag — QS8-1065, K07.
 *
 * ⚠️ `null` zolang het niet bekend is, en dan staat het veld er niet: dicht bij twijfel, zie `groepenMetZinTerug()`.
 *    De sleutel is de gesorteerde lijst groeps-id's, zodat een verversing van de wachtrij met dezelfde groepen niets
 *    opnieuw ophaalt.
 */
export function useZinTerugMag(rijen: readonly { readonly group_id: string }[] | undefined): ReadonlySet<string> | null {
  const sleutel = [...new Set((rijen ?? []).map((r) => r.group_id))].sort().join(',');
  const [mag, setMag] = useState<{ sleutel: string; groepen: ReadonlySet<string> } | null>(null);

  useEffect(() => {
    let levend = true;
    void groepenMetZinTerug(sleutel === '' ? [] : sleutel.split(',')).then((groepen) => {
      if (levend) setMag({ sleutel, groepen });
    });
    return () => {
      levend = false;
    };
  }, [sleutel]);

  return mag !== null && mag.sleutel === sleutel ? mag.groepen : null;
}
