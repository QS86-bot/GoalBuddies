import { t } from './index';

/**
 * De naam zoals de app hem toont: de naam zelf, of "Nog geen naam" (QS8-1074).
 *
 * ⚠️ Sinds 0439 begint een account zonder naam (`display_name` is `null` tot de naamstap), en is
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
