import type { Sleutel } from '../i18n';
import type { Symbooltoon } from '../theme';

/**
 * Welk symbool en welke toon bij welke kaart horen — QS8-996.
 *
 * De tabel is de keuze van Quinten (22-12-2026, QS8-995 vraag 2 tot en met 5). **Een nieuwe rij is een visueel besluit**
 * en komt er niet als bijvangst bij. Eén tabel en geen losse symbolen per scherm: dezelfde kaart op twee schermen, of in
 * twee toestanden, heeft zo vanzelf hetzelfde symbool.
 *
 * ⚠️ `oranje` staat alleen bij wat op een handeling van jou wacht; `tests/render/symboolrondje-qs8-996.test.ts` legt die twee vast.
 */
export const KAARTSYMBOLEN = {
  // Vandaag
  beoordelen: { glyph: 'clipboard-check-outline', toon: 'oranje' },
  vragenlijst: { glyph: 'comment-question-outline', toon: 'merk' },
  openstaand: { glyph: 'calendar-clock', toon: 'blauw' },
  stand: { glyph: 'chart-line', toon: 'merk' },
  gedaan: { glyph: 'medal-outline', toon: 'merk' },
  dagzet: { glyph: 'notebook-outline', toon: 'blauw' },
  getuigenis: { glyph: 'eye-outline', toon: 'grijs' },
  // Groep
  ketting: { glyph: 'link-variant', toon: 'merk' },
  groep: { glyph: 'account-group-outline', toon: 'merk' },
  leden: { glyph: 'account-multiple-outline', toon: 'merk' },
  klassement: { glyph: 'trophy-outline', toon: 'merk' },
  helden: { glyph: 'shield-star-outline', toon: 'blauw' },
  gesprek: { glyph: 'chat-outline', toon: 'blauw' },
  teamdoelen: { glyph: 'bullseye-arrow', toon: 'groen' },
  meerTijd: { glyph: 'calendar-question', toon: 'oranje' },
  doelDelen: { glyph: 'share-variant-outline', toon: 'merk' },
  dempen: { glyph: 'bell-off-outline', toon: 'grijs' },
  verlaten: { glyph: 'logout', toon: 'grijs' },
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
  'tab.instellingen': { glyph: 'cog-outline', toon: 'grijs' },
} as const satisfies Partial<Record<Sleutel, { readonly glyph: string; readonly toon: Symbooltoon }>>;

type Menusymbool = (typeof MENUSYMBOLEN)[keyof typeof MENUSYMBOLEN];

/** `undefined` op een scherm dat bij geen bestemming hoort: de kop heet dan "Menu" en krijgt geen rondje. */
export function menusymbool(sleutel: Sleutel): Menusymbool | undefined {
  return (MENUSYMBOLEN as Partial<Record<Sleutel, Menusymbool>>)[sleutel];
}
