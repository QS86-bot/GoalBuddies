import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';

/**
 * In welke van deze groepen mag een beoordelaar een zin terugschrijven? — QS8-1065, K07.
 *
 * ⚠️ Niet in een groep die vindbaar is of was (`groups.ooit_vindbaar`). Daar kunnen onbekenden in zitten, en een zin aan
 *    een onbekende is een privékanaal. Quinten koos de strengste variant (24-12-2026). Sinds 0452 (QS8-1073) is een zin
 *    terug wél te melden, en Quinten besloot op 30-12-2026 (V4) dat deze regel toch blijft. De database dwingt het twee keer af: `bevestigingen_van_mijn_weken()` geeft daar geen zin terug, en een
 *    trigger laat hem bij het schrijven al vallen. Dit bestand zorgt er alleen voor dat het veld er dan niet staat, zodat
 *    niemand een zin typt die nooit aankomt.
 *
 * ⚠️ **Dicht bij twijfel.** Een fout of een groep die niet terugkomt telt als "niet": de lege set. De beoordelaar mist dan
 *    hooguit een veld; het omgekeerde zou een veld tonen voor een zin die verdwijnt.
 */
export async function groepenMetZinTerug(groupIds: readonly string[]): Promise<ReadonlySet<string>> {
  const uniek = [...new Set(groupIds)].slice(0, 50);
  if (uniek.length === 0) return new Set();

  const { data, error } = await supabase()
    .from('groups')
    .select('id, ooit_vindbaar')
    .in('id', uniek)
    .limit(50);

  if (error) {
    reportError(error, 'buddies.groepenMetZinTerug');
    return new Set();
  }
  return new Set((data ?? []).filter((g) => g.ooit_vindbaar === false).map((g) => g.id));
}
