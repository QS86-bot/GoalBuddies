import { t } from './i18n';
import { en } from './i18n/en';
import { nl } from './i18n/nl';

/**
 * De naam zoals de app hem toont: de naam zelf, of "Nog geen naam" (QS8-1074).
 *
 * ⚠️ Sinds 0447 begint een account zonder naam (`display_name` is `null` tot de naamstap), en is
 *    een naam die uit het mailadres kwam leeggemaakt. Wie al lid was, blijft lid, dus een
 *    groepsgenoot kan `null` als naam teruggeven. Besluit Quinten (24-12-2026): daar staat dan
 *    "Nog geen naam", en niet "Onbekend lid" of een lege regel.
 *
 * ⚠️ Alleen voor iemand die bestáát. Is de persoon weg (een verwijderd account, een lege afzender),
 *    dan blijft de eigen terugval van die plek staan, zoals "Een oud-lid".
 */
export function toonNaam(naam: string | null | undefined): string {
  return naam != null && naam.trim() !== '' ? naam : t('naam.nog_geen');
}

/** De plaatsvervanger van `toonNaam()` in elke taal; een taalwissel tussen tonen en tekenen verandert er niets aan. */
const PLAATSVERVANGERS: ReadonlySet<string> = new Set([nl['naam.nog_geen'], en['naam.nog_geen']]);

/**
 * Of dit een echte naam is, en niet leeg of de plaatsvervanger van `toonNaam()` — QS8-1086.
 *
 * ⚠️ **De avatar krijgt de getoonde naam en niet de kolom.** Op veel plekken loopt de naam eerst door
 *    `toonNaam()`, en dan staat er "Nog geen naam" in plaats van `null`. Zonder deze toets maakte de fotocirkel
 *    daar initialen van: "NN" ("NY" in het Engels). Daarom vraagt `Avatar` het hier, op één plek, en niet elke
 *    aanroeper apart.
 */
export function heeftNaam(naam: string | null | undefined): naam is string {
  return naam != null && naam.trim() !== '' && !PLAATSVERVANGERS.has(naam);
}
