import type { Sleutel } from '../i18n';
import type { Symbooltoon } from '../theme';

/**
 * Welk symbool en welke toon bij welke kaart horen — QS8-996.
 *
 * De tabel is de keuze van Quinten (22-12-2026, QS8-995 vraag 2 tot en met 5). **Een nieuwe rij is een visueel besluit**
 * en komt er niet als bijvangst bij. Eén tabel en geen losse symbolen per scherm: dezelfde kaart op twee schermen, of in
 * twee toestanden, heeft zo vanzelf hetzelfde symbool.
 *
 * ⚠️ **Eén pictogram per betekenis (QS8-1064, K53).** Binnen deze tabel heeft elke rij een eigen glyph, met één
 *    benoemde uitzondering: `gedeeldMet` is de groep waar het doel in staat en draagt dus het pictogram van `groep`.
 *    Vijf rijen kregen daarvoor een eigen glyph (openstaand, gedaan, getuigenis, verlaten, stand); `lijnset.test.ts`
 *    legt het vast.
 *
 * ⚠️ `oranje` staat alleen bij wat op een handeling van jou wacht; `tests/render/symboolrondje-qs8-996.test.ts` legt die twee vast.
 */
export const KAARTSYMBOLEN = {
  // Vandaag
  beoordelen: { glyph: 'clipboard-check-outline', toon: 'oranje' },
  vragenlijst: { glyph: 'comment-question-outline', toon: 'merk' },
  openstaand: { glyph: 'timer-sand', toon: 'blauw' },
  stand: { glyph: 'chart-bar', toon: 'merk' },
  gedaan: { glyph: 'check-decagram-outline', toon: 'merk' },
  dagzet: { glyph: 'notebook-outline', toon: 'blauw' },
  getuigenis: { glyph: 'eye-check-outline', toon: 'grijs' },
  // Groep
  ketting: { glyph: 'link-variant', toon: 'merk' },
  groep: { glyph: 'account-group-outline', toon: 'merk' },
  leden: { glyph: 'account-multiple-outline', toon: 'merk' },
  klassement: { glyph: 'trophy-outline', toon: 'merk' },
  helden: { glyph: 'shield-star-outline', toon: 'blauw' },
  gesprek: { glyph: 'chat-outline', toon: 'blauw' },
  takenVanDeGroep: { glyph: 'format-list-checks', toon: 'blauw' },
  teamdoelen: { glyph: 'bullseye-arrow', toon: 'groen' },
  meerTijd: { glyph: 'calendar-question', toon: 'oranje' },
  doelDelen: { glyph: 'share-variant-outline', toon: 'merk' },
  dempen: { glyph: 'bell-off-outline', toon: 'grijs' },
  verlaten: { glyph: 'door-open', toon: 'grijs' },
  // Doel
  gedeeldMet: { glyph: 'account-group-outline', toon: 'merk' },
  ookDelenMet: { glyph: 'account-multiple-plus-outline', toon: 'merk' },
  deadline: { glyph: 'calendar-clock', toon: 'blauw' },
  haalbaarheid: { glyph: 'gauge', toon: 'grijs' },
  herplannen: { glyph: 'calendar-refresh', toon: 'blauw' },
  hulp: { glyph: 'lifebuoy', toon: 'merk' },
  mijlpalen: { glyph: 'flag-checkered', toon: 'groen' },
  weekplan: { glyph: 'calendar-week', toon: 'blauw' },
  adempauze: { glyph: 'pause-circle-outline', toon: 'blauw' },
  afronden: { glyph: 'check-circle-outline', toon: 'groen' },
  beloning: { glyph: 'gift-outline', toon: 'merk' },
  straf: { glyph: 'scale-balance', toon: 'grijs' },
  archiveren: { glyph: 'archive-outline', toon: 'grijs' },
  // Profiel
  meldingen: { glyph: 'bell-outline', toon: 'blauw' },
  reeks: { glyph: 'fire', toon: 'merk' },
  statistiek: { glyph: 'chart-line', toon: 'merk' },
  prestaties: { glyph: 'medal-outline', toon: 'merk' },
  zoZietJeGroepJe: { glyph: 'eye-outline', toon: 'blauw' },
  organisaties: { glyph: 'office-building-outline', toon: 'grijs' },
  uitloggen: { glyph: 'logout', toon: 'grijs' },
} as const satisfies Readonly<Record<string, { readonly glyph: string; readonly toon: Symbooltoon }>>;

export type Kaartsymbool = keyof typeof KAARTSYMBOLEN;

/**
 * Het grote rondje boven een leeg scherm of een lege lijst — QS8-998, uit dezelfde tabel van Quinten (vraag 12).
 *
 * ⚠️ Niet binnen een kaart die zelf al een rondje heeft; daar blijft de lege staat één regel. Welke plekken dat zijn staat
 *    met reden in `tests/beloftes/lege-staten-qs8-998.test.ts`.
 *
 * ⚠️ `onbekend` is voor "bestaat niet of is niet voor jou" en is grijs: geen rood en geen uitroepteken, want er is
 *    niets misgegaan en de tekst zegt met opzet niet welk van de twee het is.
 */
export const LEEGSYMBOLEN = {
  doelen: { glyph: 'bullseye-arrow', toon: 'groen' },
  lijst: { glyph: 'format-list-checks', toon: 'blauw' },
  beoordelen: { glyph: 'clipboard-check-outline', toon: 'blauw' },
  mensen: { glyph: 'account-group-outline', toon: 'blauw' },
  meldingen: { glyph: 'bell-outline', toon: 'merk' },
  statistiek: { glyph: 'chart-line', toon: 'merk' },
  klassementen: { glyph: 'trophy-outline', toon: 'merk' },
  prestaties: { glyph: 'medal-outline', toon: 'merk' },
  overzicht: { glyph: 'view-dashboard-outline', toon: 'merk' },
  zoeken: { glyph: 'magnify', toon: 'merk' },
  onbekend: { glyph: 'help-circle-outline', toon: 'grijs' },
} as const satisfies Readonly<Record<string, { readonly glyph: string; readonly toon: Symbooltoon }>>;

export type Leegsymbool = keyof typeof LEEGSYMBOLEN;

/**
 * Het symbool bij elke bestemming van het menu — QS8-997, uit dezelfde tabel van Quinten.
 *
 * ⚠️ De kleur wijst een bestemming aan en zegt niets over een stand: welke pagina je open hebt blijft de rand, de
 *    achtergrond en het vette label, en dat er iets wacht blijft de stip.
 */
const MENUSYMBOLEN = {
  'tab.vandaag': { glyph: 'white-balance-sunny', toon: 'merk' },
  'tab.doelen': { glyph: 'bullseye-arrow', toon: 'groen' },
  'tab.groep': { glyph: 'account-group-outline', toon: 'blauw' },
  'tab.lijst': { glyph: 'format-list-checks', toon: 'blauw' },
  'tab.profiel': { glyph: 'account-circle-outline', toon: 'merk' },
} as const satisfies Partial<Record<Sleutel, { readonly glyph: string; readonly toon: Symbooltoon }>>;

type Menusymbool = (typeof MENUSYMBOLEN)[keyof typeof MENUSYMBOLEN];

/** `undefined` op een scherm dat bij geen bestemming hoort: de kop heet dan "Menu" en krijgt geen rondje. */
export function menusymbool(sleutel: Sleutel): Menusymbool | undefined {
  return (MENUSYMBOLEN as Partial<Record<Sleutel, Menusymbool>>)[sleutel];
}
