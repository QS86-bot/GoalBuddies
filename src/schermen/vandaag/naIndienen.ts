import type { Opslag } from '@/shared/pwa';

/**
 * Welke eenmalige kaart na het indienen op Vandaag staat — QS8-1065 (K19 en K29).
 *
 * ⚠️ **"Eenmalig" is per toestel, in lokale opslag**, zoals `shared/pwa/uitleg-onthouden.ts`: het zegt iets over dit toestel
 *    en niet over de persoon. Onleesbare opslag telt als gezien, want een kaart die bij elk bezoek terugkomt is zeuren.
 */

export type NaIndienenSoort = 'geen_buddy' | 'meldingen' | 'eerste_week';

const SOORTEN: readonly NaIndienenSoort[] = ['geen_buddy', 'meldingen', 'eerste_week'];

export interface NaIndienenFeiten {
  readonly heeftIngediend: boolean;
  /**
   * `true` als bij een ingediende week niemand kan goedkeuren, `false` als er overal iemand is, en `null` zolang dat niet
   * bekend is. Bij `null` komt er geen kaart: `geen_buddy` gaat voor, en die volgorde kan dan niet beslist worden.
   */
  readonly zonderBuddy: boolean | null;
  /** Alleen waar bij de meldingenstand `uit`; niet bij geweigerd of niet ondersteund. */
  readonly meldingenUit: boolean;
  /** Er is een goedgekeurde week en het is de eerste. */
  readonly eersteWeek: boolean;
  readonly gezien: ReadonlySet<NaIndienenSoort>;
}

export function naIndienenKaart(f: NaIndienenFeiten): NaIndienenSoort | null {
  if (!f.heeftIngediend || f.zonderBuddy === null) return null;
  if (f.zonderBuddy && !f.gezien.has('geen_buddy')) return 'geen_buddy';
  if (f.meldingenUit && !f.gezien.has('meldingen')) return 'meldingen';
  if (f.eersteWeek && !f.gezien.has('eerste_week')) return 'eerste_week';
  return null;
}

const sleutel = (soort: NaIndienenSoort) => `goalbuddies.na-indienen-${soort}-gezien`;

export function gezieneKaarten(opslag: Opslag | null): ReadonlySet<NaIndienenSoort> {
  if (opslag === null) return new Set(SOORTEN);
  try {
    return new Set(SOORTEN.filter((s) => opslag.getItem(sleutel(s)) !== null));
  } catch {
    return new Set(SOORTEN);
  }
}

export function onthoudKaartGezien(opslag: Opslag | null, soort: NaIndienenSoort): void {
  if (opslag === null) return;
  try {
    opslag.setItem(sleutel(soort), '1');
  } catch {
    // Niet te bewaren: de kaart komt een volgende keer terug.
  }
}
