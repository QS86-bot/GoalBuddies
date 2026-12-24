/**
 * Hooguit één promotiekaart op Vandaag — QS8-1062 (K03).
 *
 * ⚠️ Deze functie kent geen zichtbaarheidsvoorwaarden: elke kaart bepaalt zelf of hij er is, en hier wordt alleen
 *    gekozen. Een tweede regel naast die van de kaart zou uit de pas gaan lopen.
 *
 * ⚠️ De volgorde is voorlopig en moet nog bevestigd worden; dit is de ene plek waar hij staat.
 */
export const PROMOTIEVOORRANG = ['proefplan', 'vragenlijst', 'beginscherm'] as const;

export type Promotie = (typeof PROMOTIEVOORRANG)[number];

export function kiesPromotie(beschikbaar: Readonly<Record<Promotie, boolean>>): Promotie | null {
  return PROMOTIEVOORRANG.find((p) => beschikbaar[p]) ?? null;
}
