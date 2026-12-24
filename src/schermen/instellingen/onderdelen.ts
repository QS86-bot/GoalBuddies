import type { Sleutel } from '@/shared/i18n';
// ⚠️ Rechtstreeks uit `tabbladen` en niet uit de index: dit is een pure module en de index trekt React Native mee.
import { BREED_VANAF } from '@/shared/ui/tabbladen';
import type { Symbooltoon } from '@/shared/theme';
import type { Symboolglyph } from '@/shared/ui/Symboolrondje';

/**
 * De onderdelen van Instellingen — QS8-754 (patroon V10: lijst links, paneel rechts).
 *
 * ⚠️ **Een register en geen opsomming in JSX**, zodat "alle bestaande instellingen blijven bereikbaar" een
 *    toetsbare uitspraak is: `tests/beloftes/instellingen-lijst.test.ts` legt deze lijst naast de panelen en naast
 *    de catalogus. Een instelling die uit de lijst valt is dan een rode test en geen stil verdwenen scherm.
 */
export const ONDERDEEL_IDS = [
  'over-jou',
  'voortgang',
  'uiterlijk',
  'voorkeuren',
  'meldingen',
  'privacy',
  'installeren',
  'account',
] as const;

export type OnderdeelId = (typeof ONDERDEEL_IDS)[number];

export interface Onderdeel {
  readonly id: OnderdeelId;
  readonly titel: Sleutel;
  readonly uitleg: Sleutel;
  /** Het MDI-symbool in het rondje voor de rij (QS8-1039). */
  readonly glyph: Symboolglyph;
  readonly toon: Symbooltoon;
}

/**
 * De rijen van Profiel, in volgorde — QS8-1038 en QS8-1039, besluit Quinten 23-12-2026 (indeling A).
 *
 * ⚠️ **De volgorde en de symbolen zijn een besluit, geen opmaak.** Ze komen uit de MC
 *    (`docs/afdrukken/qs8-1038/mc/`), naar het profielmenu van InfluCoach: een symbool in een getint rondje,
 *    een titel, een hintregel en een pijl. Over jou en Je voortgang zijn nieuw; de rest waren de zes panelen van
 *    Instellingen (QS8-754).
 *
 * ⚠️ Account staat laatst en is dus nooit het standaardpaneel op breed scherm: account verwijderen hoort niet het
 *    eerste te zijn dat je ziet (QS8-245: dat is met opzet moeilijk bereikbaar).
 *
 * ⚠️ De adressen blijven `/instellingen/<id>` (besluit 3): er komt geen doorverwijzing.
 */
export const ONDERDELEN: readonly Onderdeel[] = [
  { id: 'over-jou', titel: 'instellingen.overjou_titel', uitleg: 'instellingen.overjou_uitleg', glyph: 'account-outline', toon: 'merk' },
  { id: 'voortgang', titel: 'instellingen.voortgang_titel', uitleg: 'instellingen.voortgang_uitleg', glyph: 'medal-outline', toon: 'merk' },
  { id: 'uiterlijk', titel: 'instellingen.uiterlijk_titel', uitleg: 'instellingen.uiterlijk_uitleg', glyph: 'palette-outline', toon: 'merk' },
  { id: 'voorkeuren', titel: 'instellingen.voorkeuren_titel', uitleg: 'instellingen.voorkeuren_uitleg', glyph: 'calendar-blank-outline', toon: 'blauw' },
  { id: 'meldingen', titel: 'instellingen.meldingen_titel', uitleg: 'instellingen.meldingen_uitleg', glyph: 'bell-outline', toon: 'blauw' },
  { id: 'privacy', titel: 'instellingen.privacy_titel', uitleg: 'instellingen.privacy_uitleg', glyph: 'account-group-outline', toon: 'blauw' },
  { id: 'installeren', titel: 'instellingen.installeren_titel', uitleg: 'instellingen.installeren_uitleg', glyph: 'cellphone-arrow-down', toon: 'grijs' },
  { id: 'account', titel: 'instellingen.account_titel', uitleg: 'instellingen.account_uitleg', glyph: 'cog-outline', toon: 'grijs' },
];

/** Het onderdeel bij een routeparameter, of `null` bij een onbekende naam. */
export function vindOnderdeel(id: string | undefined): Onderdeel | null {
  return ONDERDELEN.find((o) => o.id === id) ?? null;
}

/**
 * Lijst en paneel naast elkaar, of de lijst die naar een detailscherm gaat.
 *
 * ⚠️ Zelfde breekpunt als het menu (`BREED_VANAF`, QS8-705): twee eigen drempels naast elkaar geven een
 *    tussenbreedte waar het menu een kolom is en deze lijst nog gestapeld staat.
 */
export function paneelNaastLijst(breedte: number): boolean {
  return breedte >= BREED_VANAF;
}
