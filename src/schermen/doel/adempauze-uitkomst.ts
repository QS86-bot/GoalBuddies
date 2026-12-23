import { t } from '@/shared/i18n';
import { addDays, localDateOf, type IsoDate } from '@/shared/time';

/**
 * Wat de gebruiker na het inplannen van een adempauze leest, en hoe een pauze in de lijst heet — QS8-873.
 *
 * ⚠️ **De zin volgt het antwoord van de database, niet een voorspelling.** `hersteld` en `teruggegeven` komen uit
 *    `plan_adempauze()` (0353). Het formulier voorspelde vooraf al wat er met een weekpas zou gebeuren
 *    (`weekpas-voorspelling.ts`); deze zin zegt achteraf wat er wérkelijk gebeurde.
 */
export function bevestigingNaInplannen(uitkomst: { readonly hersteld: number; readonly teruggegeven: number }): string {
  const delen = [t('adempauze.gelukt')];
  if (uitkomst.hersteld > 0) delen.push(t('adempauze.gelukt_minpunt_terug'));
  if (uitkomst.teruggegeven > 0) delen.push(t('adempauze.gelukt_weekpas_terug'));
  return delen.join(' ');
}

/**
 * Is deze pauze ingesteld nadat zijn laatste week al voorbij was? Dan heet hij in de lijst "Achteraf ingesteld" en
 * niet "Voorbij": dat laatste las als verlopen of mislukt.
 *
 * ⚠️ `announced_at` is het moment van aanmaken; de dag ervan telt op de kalender van de eigenaar (`shared/time`,
 *    correctheidsregel 7). De laatste dag van de pauze is de zesde dag na de start van zijn laatste cyclus.
 */
export function achterafIngesteld(pauze: { readonly ends_cycle: string; readonly announced_at: string }, tz: string): boolean {
  return localDateOf(pauze.announced_at, tz) > laatsteDagVan(pauze);
}

/** ⚠️ `ends_cycle` is de éérste dag van de laatste week, niet het einde van de pauze. */
function laatsteDagVan(pauze: { readonly ends_cycle: string }): IsoDate {
  return addDays(pauze.ends_cycle as IsoDate, 6);
}

/**
 * Is deze pauze voorbij? Pas ná haar laatste dag — QS8-1009, besluit Quinten 23-12-2026.
 *
 * ⚠️ De lijst vergeleek `ends_cycle` met vandaag, en noemde een pauze van een week dus al op haar tweede dag "Voorbij"
 *    terwijl ze nog liep.
 */
export function pauzeVoorbij(pauze: { readonly ends_cycle: string }, vandaag: string): boolean {
  return laatsteDagVan(pauze) < vandaag;
}
