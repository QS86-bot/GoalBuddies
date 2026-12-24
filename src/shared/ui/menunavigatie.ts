import { TABBLADEN } from './tabbladen';

/**
 * Of een tik in het menu de huidige route vervangt of er een stap bij zet — QS8-905.
 *
 * ⚠️⚠️ **Alleen een tabblad als bestemming vervangt.** De tabbladen (`app/(tabs)`) zijn één navigator: daar
 *    is wisselen geen stap terug, en `replace` houdt de geschiedenis vlak. Alles daarbuiten, zoals Instellingen,
 *    staat in de stapel erbóven. 📏 Live gemeten (23-12-2026): met `replace` wiste de menuknop naar Instellingen het
 *    tabblad waar je vandaan kwam (`history.length` bleef 4), `canGoBack()` was onwaar en terug viel op Vandaag.
 *
 * ⚠️ **Het scherm waar je al staat vervangt ook**, anders zet een tweede tik op Instellingen een tweede Instellingen
 *    op de stapel en kost terug twee tikken. En wie van Instellingen naar een tabblad gaat, vervangt: Instellingen
 *    is dan geen plek meer om naar terug te gaan.
 */
export function vervangtBijMenu(doel: string, staatErAl: boolean): boolean {
  return staatErAl || TABBLADEN.some((tab) => tab.pad === doel);
}
