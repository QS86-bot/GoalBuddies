import { t, tAantal } from '../i18n';

/**
 * Wat het aantal dagen kost, onder de keuze in het weekdoelformulier — QS8-985.
 *
 * Vloer en plafond allebei 1 is een eigen zin: "vanaf 1 dag … bij 1 dag" zegt twee keer hetzelfde.
 */
export function dagenUitleg(plafond: number, vloer: number | null): string {
  if (vloer === null) return tAantal('weekdoelform.dagen_zonder_vloer', plafond, { plafond });
  if (plafond === 1) return t('weekdoelform.dagen_vloer_en_plafond_een');
  return tAantal('weekdoelform.dagen_met_vloer', vloer, { vloer, plafond });
}
