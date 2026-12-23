import {
  cyclesBetween,
  nextCycle,
  userCycleOn,
  type Gebruikerscyclus,
  type IsoDate,
  type UserClock,
} from '@/shared/time';

/**
 * De kalender van weken — QS8-749.
 *
 * ⚠️ **Er is geen "gemist"-staat, en dat is de vorm van het type.** Een week is `actief` (er is
 *    iets ingediend) of niet. Een week zonder voltooiing is neutraal: een omlijning, geen
 *    kleur van falen, geen woord als "gemist" (domeinregel 7). De component voegt er een
 *    vorm en een woord aan toe, zodat kleur niet het enige onderscheid is.
 *
 * ⚠️ **Een beschermde week is een derde staat naast actief en rustig — QS8-936.** Een adempauze of een
 *    verbruikte weekpas geeft op je EIGEN kalender een gearceerde tegel. Het is een union en geen tweede
 *    boolean, dus een week die tegelijk actief én beschermd is kan niet bestaan: `actief` gaat voor, want er
 *    is dan iets ingediend. Een beschermde week telt niet als echte week (lege staat, tijdstippen en het
 *    begin van "alles" kijken alleen naar voltooiingen). De bescherming is een privé spoor van een gemiste
 *    week en blijft op dit eigen scherm (domeinregel 7).
 *
 * ⚠️ **Geen percentage en geen aantal weken zonder.** Een getal onder 100 maakt gemiste weken
 *    afleidbaar (verbeterplan §6); er wordt alleen geteld wat er wél was.
 *
 * ⚠️ **Een voltooiing hoort bij de week van zijn `cycle_start_date`, gelezen op het raster van
 *    de huidige week-start.** Wie zijn week-start wijzigt, ziet oude weken op het nieuwe raster.
 */
export type Weekstaat = 'actief' | 'beschermd' | 'rustig';

export interface Weekcel {
  readonly start: IsoDate;
  readonly staat: Weekstaat;
  readonly isHuidig: boolean;
}

/** Wat de kalender van de bescherming weet; structureel, zodat de vorm geen moduletype importeert. */
export interface Bescherming {
  readonly pauzes: readonly { readonly starts_cycle: string; readonly ends_cycle: string }[];
  readonly passen: readonly { readonly cycle_start_date: string }[];
}

export const GEEN_BESCHERMING: Bescherming = { pauzes: [], passen: [] };

interface Weekbereik {
  readonly van: IsoDate;
  readonly tot: IsoDate;
}

/**
 * De weken van de bescherming, gelezen op het raster van de huidige week-start.
 *
 * ⚠️ Elke datum gaat door `userCycleOn`; er wordt nergens met datums gerekend. Een bereik wordt alleen
 *    vergeleken op de volgorde van `IsoDate`-tekst, zoals `oudsteWeek` dat ook doet. Een pauze op een oud
 *    raster rondt zo af op de weken die zijn begin en eind raken.
 */
function beschermdeWeken(klok: UserClock, bescherming: Bescherming) {
  const passen = new Set<string>();
  for (const pas of bescherming.passen) {
    const week = userCycleOn(klok, pas.cycle_start_date);
    if (week !== null) passen.add(week.startDate);
  }
  const bereiken: Weekbereik[] = [];
  for (const pauze of bescherming.pauzes) {
    const van = userCycleOn(klok, pauze.starts_cycle);
    const tot = userCycleOn(klok, pauze.ends_cycle);
    if (van !== null && tot !== null && van.startDate <= tot.startDate) {
      bereiken.push({ van: van.startDate, tot: tot.startDate });
    }
  }
  return (start: IsoDate): boolean =>
    passen.has(start) || bereiken.some((b) => b.van <= start && start <= b.tot);
}

/** Bovengrens op het aantal cellen, zodat "alles" na tien jaar geen tienduizend views tekent. */
export const MAX_WEKEN = 260;

export function weekkalender(
  klok: UserClock,
  eerste: Gebruikerscyclus,
  huidige: Gebruikerscyclus,
  cyclusDatums: readonly string[],
  bescherming: Bescherming = GEEN_BESCHERMING,
): readonly Weekcel[] {
  const beschermd = beschermdeWeken(klok, bescherming);
  const actief = new Set<string>();
  for (const datum of cyclusDatums) {
    const week = userCycleOn(klok, datum);
    if (week !== null) actief.add(week.startDate);
  }

  const aantal = Math.min(Math.max(cyclesBetween(eerste, huidige) + 1, 1), MAX_WEKEN);
  const cellen: Weekcel[] = [];
  let week = eerste;
  const begin = cyclesBetween(eerste, huidige) + 1 - aantal;
  for (let i = 0; i < begin; i += 1) week = nextCycle(week);
  for (let i = 0; i < aantal; i += 1) {
    cellen.push({
      start: week.startDate,
      staat: weekstaat(actief.has(week.startDate), beschermd(week.startDate)),
      isHuidig: week.startDate === huidige.startDate,
    });
    week = nextCycle(week);
  }
  return cellen;
}

/** Actief gaat voor beschermd: is er iets ingediend, dan is het een echte week (QS8-936). */
function weekstaat(actief: boolean, beschermd: boolean): Weekstaat {
  if (actief) return 'actief';
  return beschermd ? 'beschermd' : 'rustig';
}

/** De eerste week van "alles": die van de oudste voltooiing, anders de huidige. */
export function oudsteWeek(
  klok: UserClock,
  huidige: Gebruikerscyclus,
  cyclusDatums: readonly string[],
): Gebruikerscyclus {
  let oudste = huidige;
  for (const datum of cyclusDatums) {
    const week = userCycleOn(klok, datum);
    if (week !== null && week.startDate < oudste.startDate) oudste = week;
  }
  return oudste;
}
