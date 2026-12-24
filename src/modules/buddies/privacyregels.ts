import type { Sleutel } from '../../shared/i18n';

import type { Zichtbaarheid } from './schemas';

/**
 * Wat je groep van je ziet, en wat nooit — QS8-1066, K09 (besluit Quinten 24-12-2026).
 *
 * Eén lijst "Je groep ziet" en één "Je groep ziet nooit", per groep, op elk scherm waar die vraag opkomt: de
 * privacyinstellingen, het groepsscherm en de uitnodiging. Hoogstens zes regels per lijst in beeld, de rest achter
 * "Alles tonen".
 *
 * ⚠️⚠️ **Elke regel is een bewering over de database, en staat daarom onder een RLS-toets**
 *    (`tests/rls/privacyregels.test.ts`). Daar heeft elke sleutel uit `REGELS` een eigen proef tegen de echte policies
 *    en RPC's; een regel zonder proef is rood. "Ziet nooit" moet altijd waar zijn: een belofte van privacy die niet klopt
 *    is erger dan geen belofte. "Ziet" mag alleen staan waar de database het echt laat zien.
 *
 * ⚠️ **De voorwaarden komen van de server**, niet uit een eigen afleiding: `ja` is jouw antwoord op "meer laten zien"
 *    zoals `mijn_groepstoestemmingen()` het geeft, en alleen waar het mag (`kan_vragen`: geen teamgroep, niet vindbaar,
 *    niet automatisch). Een ja in een groep waar het niet mag, telt hier niet, want de database telt het daar ook niet.
 *
 * ⚠️ Puur en zonder renderer, zodat de keuze per groep zonder scherm te toetsen is.
 */
export interface Privacystand {
  readonly zichtbaarheid: Zichtbaarheid;
  /** Een groep van een organisatie: zwaarder beschermd (domeinregel 7, teamgroepen). */
  readonly team: boolean;
  /** Je zei ja op "meer laten zien", in een groep waar dat mag. */
  readonly ja: boolean;
  /** Sta je in deze groep in het klassement: het staat aan, en je zei ja of de groep valt onder de oude regel. */
  readonly inKlassement: boolean;
}

export type Regelsoort = 'ziet' | 'nooit';

interface Regel {
  readonly sleutel: Sleutel;
  readonly soort: Regelsoort;
  readonly geldt: (s: Privacystand) => boolean;
}

const altijd = () => true;

/**
 * Het register. De volgorde is de volgorde op het scherm; het belangrijkste staat boven.
 *
 * ⚠️ Een regel erbij is een bewering erbij: zet er een proef bij in `tests/rls/privacyregels.test.ts`.
 */
export const REGELS: readonly Regel[] = [
  { sleutel: 'privacy.ziet.naam', soort: 'ziet', geldt: altijd },
  { sleutel: 'privacy.ziet.doelen', soort: 'ziet', geldt: altijd },
  { sleutel: 'privacy.ziet.reeks', soort: 'ziet', geldt: altijd },
  { sleutel: 'privacy.ziet.gemist', soort: 'ziet', geldt: (s) => s.zichtbaarheid === 'open' },
  { sleutel: 'privacy.ziet.deze_week', soort: 'ziet', geldt: (s) => s.ja },
  { sleutel: 'privacy.ziet.xp', soort: 'ziet', geldt: (s) => s.ja },
  { sleutel: 'privacy.ziet.klassement', soort: 'ziet', geldt: (s) => s.inKlassement },
  { sleutel: 'privacy.ziet.berichten', soort: 'ziet', geldt: altijd },
  /** De uitzondering van domeinregel 7 die je zelf instelt: verschuldigd is leesbaar, met doel en periode (H2). */
  { sleutel: 'privacy.ziet.straf', soort: 'ziet', geldt: altijd },

  /**
   * ⚠️ **Niet "een gemiste week", en ook niet "welke week of welk doel".** De groep ziet je reeks per doel (A15,
   *    `group_overview()`), en wie elke week kijkt, ziet hem bij dát doel naar 0 gaan (security-review QS8-1066, H1).
   *    Wat strikt waar blijft: het weekdoel van die week zelf en wat je erbij schreef. Een belofte van "nooit" moet
   *    strikt waar zijn.
   */
  { sleutel: 'privacy.nooit.gemist', soort: 'nooit', geldt: (s) => s.zichtbaarheid !== 'open' },
  { sleutel: 'privacy.nooit.punten', soort: 'nooit', geldt: altijd },
  { sleutel: 'privacy.nooit.xp', soort: 'nooit', geldt: (s) => !s.ja },
  { sleutel: 'privacy.nooit.aandeel', soort: 'nooit', geldt: (s) => s.team },
  { sleutel: 'privacy.nooit.losse_doelen', soort: 'nooit', geldt: altijd },
  { sleutel: 'privacy.nooit.dagzet', soort: 'nooit', geldt: altijd },
  { sleutel: 'privacy.nooit.straf', soort: 'nooit', geldt: altijd },
];

/** Hoeveel regels per lijst er in beeld staan voordat "Alles tonen" nodig is (K09). */
export const ZICHTBAAR = 6;

/** De regels die voor deze groep gelden, per lijst, in registervolgorde. */
export function privacyregels(s: Privacystand): { readonly ziet: readonly Sleutel[]; readonly nooit: readonly Sleutel[] } {
  const geldend = REGELS.filter((r) => r.geldt(s));
  return {
    ziet: geldend.filter((r) => r.soort === 'ziet').map((r) => r.sleutel),
    nooit: geldend.filter((r) => r.soort === 'nooit').map((r) => r.sleutel),
  };
}

/**
 * De ene regel per groep in het overzicht (K09).
 *
 * ⚠️ **Met een ja is "nooit een gemiste week" niet waar**: na een gemiste week ziet de groep "Weekpas" bij je naam
 *    (QS8-958). Daarvoor een eigen zin, voorgelegd aan orchestrator B (vraag 1, 24-12-2026). De database beslist wat waar
 *    is; deze functie kiest alleen de zin die daarbij past.
 */
export function samenvattingVoor(s: Privacystand): Sleutel {
  if (s.zichtbaarheid === 'open') return 'privacy.samenvatting.open';
  return s.ja ? 'privacy.samenvatting.beschermd_ja' : 'privacy.samenvatting.beschermd';
}
