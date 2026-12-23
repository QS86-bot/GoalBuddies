import { MAX_DAGEN_PER_WEEK, teltDagen, type Weekdoel } from '@/modules/goals';
import type { IsoDate, Nachtuilvenster } from '@/shared/time';

/**
 * Wat de nachtuilvraag op Vandaag toont — QS8-930.
 *
 * Een pure functie, zodat de beslissing zonder renderer te toetsen is. De klok
 * komt uit `nachtuilVenster()` in `shared/time`; hier wordt niets uitgerekend dat
 * een dag of een week is.
 *
 * ⚠️ **Er komt geen tweede pad naar punten.** Een ritme-weekdoel krijgt een knop die
 *    gisteren afvinkt met `vinkDagAf()`, precies wat de dagknop op de kaart doet.
 *    Een weekdoel zonder ritme krijgt alleen een verwijzing naar zijn eigen kaart,
 *    waar het gewone afronden staat. Punten ontstaan daarna zoals altijd: bij
 *    afronden en goedkeuren, nooit bij deze vraag.
 *
 * ⚠️ **Het filter op de cyclus is expliciet.** In de coulance laadt Vandaag de
 *    weekdoelen van de vorige week, en daarbuiten die van de huidige; dat die
 *    samenvalt met de week van gisteren is een eigenschap van `GRACE_HOURS` en
 *    geen garantie van dit scherm. Een account dat deze week ontstond, heeft
 *    geen vorige week, en dan blijft de lijst hier leeg.
 */

export interface NachtuilInvoer {
  readonly venster: Nachtuilvenster | null;
  readonly weekdoelen: readonly Weekdoel[];
  /** Weekdoelen met een afvinking op gisteren. `null` = nog niet geladen. */
  readonly afgevinktGisteren: ReadonlySet<string> | null;
  /** De afgevinkte dagen per weekdoel in de week van gisteren. */
  readonly dagenInDieWeek: ReadonlyMap<string, readonly string[]> | null;
  /** Heeft de gebruiker op "Nee" getikt voor deze gisteren? */
  readonly weg: boolean;
  readonly geladen: boolean;
  /** Stond de vraag al open? Dan blijft hij staan tot "Klaar" of "Nee". */
  readonly geopend: boolean;
}

export interface NachtuilVraag {
  readonly soort: 'gisteren' | 'vorige_week';
  readonly gisteren: IsoDate;
  /** Ritme-weekdoelen waar gisteren nog bij kan. */
  readonly afvinkbaar: readonly Weekdoel[];
  /** Weekdoelen zonder ritme van vorige week die nog af te ronden zijn. */
  readonly afTeRonden: readonly Weekdoel[];
}

function nogNietVol(w: Weekdoel, dagen: NachtuilInvoer['dagenInDieWeek']): boolean {
  if (!teltDagen(w)) return false;
  // Zonder plafond kan er een dag bij tot de week vol is (QS8-991).
  return (dagen?.get(w.id)?.length ?? 0) < (w.ceiling_days ?? MAX_DAGEN_PER_WEEK);
}

/** De vraag, of `null` als er niets te vragen is. */
export function nachtuilVraag(p: NachtuilInvoer): NachtuilVraag | null {
  const { venster, afgevinktGisteren } = p;
  if (venster === null || !p.geladen || p.weg || afgevinktGisteren === null) return null;

  // "Heb je gisteren nog niets afgevinkt?" — nergens, bij geen enkel doel.
  if (!p.geopend && afgevinktGisteren.size > 0) return null;

  const kandidaten = p.weekdoelen.filter(
    (w) => w.cycle_start_date === venster.cyclusVanGisteren.startDate && w.status === 'todo',
  );

  const afvinkbaar = kandidaten.filter(
    (w) => afgevinktGisteren.has(w.id) || nogNietVol(w, p.dagenInDieWeek),
  );
  const afTeRonden = venster.vorigeCyclus ? kandidaten.filter((w) => !teltDagen(w)) : [];

  if (afvinkbaar.length === 0 && afTeRonden.length === 0) return null;

  return {
    soort: afvinkbaar.length === 0 ? 'vorige_week' : 'gisteren',
    gisteren: venster.gisteren,
    afvinkbaar,
    afTeRonden,
  };
}
