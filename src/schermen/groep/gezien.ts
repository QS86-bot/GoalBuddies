import { toestelopslag, type Opslag } from '../../shared/pwa/uitleg-onthouden';

/**
 * Wat je op dit toestel al gezien hebt van een groep — QS8-1065 (K35).
 *
 * ⚠️ **Lokaal en nooit in de database.** Een gezien-stand op de server zou per persoon tonen wanneer iemand las.
 * ⚠️ **Zonder opslag telt alles als gezien**: een label dat nooit weg kan, is erger dan geen label.
 */

export type Gezienwat = 'chat' | 'applaus';

const sleutel = (wat: Gezienwat, groupId: string) => `goalbuddies.${wat}-gezien.${groupId}`;

/** Staat er iets nieuws: een tijdstip van de server dat later is dan wat dit toestel gezien heeft. */
export function isNieuw(
  wat: Gezienwat,
  groupId: string,
  laatste: string | null,
  opslag: Opslag | null = toestelopslag(),
): boolean {
  if (laatste === null || opslag === null) return false;
  try {
    const gezien = opslag.getItem(sleutel(wat, groupId));
    return gezien === null || Date.parse(laatste) > Date.parse(gezien);
  } catch {
    return false;
  }
}

/** Schuift de stand vooruit; nooit terug, zodat een oude cache niets opnieuw "nieuw" maakt. */
export function markeerGezien(
  wat: Gezienwat,
  groupId: string,
  tot: string,
  opslag: Opslag | null = toestelopslag(),
): void {
  if (opslag === null || !isNieuw(wat, groupId, tot, opslag)) return;
  try {
    opslag.setItem(sleutel(wat, groupId), tot);
  } catch {
    // Kan het niet bewaard worden, dan staat het label er de volgende keer weer.
  }
}
