import {
  addDays,
  daysBetween,
  groupPeriod,
  isGeldigeIsoDatum,
  isGeldigeTijdzone,
  localDateIn,
  nextCycle,
  now,
  type GroupClock,
  type Groepsperiode,
  type IsoDate,
  type Weekday,
} from '../../shared/time';
import { reportError } from '../../lib/observability';

/**
 * De tweede klok — QS8-58.
 *
 * ⚠️ De groepsperiode is níét de persoonlijke cyclus, en de twee mogen nooit
 *    door elkaar. De persoonlijke cyclus bepaalt wanneer weekdoelen resetten en
 *    wanneer punten tellen; de groepsperiode bepaalt de weekafsluiting, De
 *    Ketting en het groepsoverzicht (domeinregel 1).
 *
 *    Sloot jij je eigen week op donderdag af en is de huddledag zondag, dan telt
 *    die afsluiting mee in de periode die zondag begon. Dat is de hele reden dat
 *    deze klok apart bestaat: leden mogen alle zeven een andere week-startdag
 *    hebben zonder dat het groepsritme uit elkaar valt.
 *
 * ⚠️ Staat apart van `api.ts` om dezelfde reden als `goals/cycles.ts`: dat
 *    bestand importeert de Supabase-client en trekt daarmee React Native mee.
 *    Deze functies zijn puur en moeten zonder renderer te testen zijn.
 */

/** De klok van een groep, uit de kolommen `huddle_day` en `tz`. */
export function groepsklok(groep: {
  readonly huddle_day: number;
  readonly tz: string;
}): GroupClock {
  return { huddleDay: (groep.huddle_day % 7) as Weekday, tz: groep.tz };
}

/** De periode waarin de groep zich nu bevindt. */
export function huidigeGroepsperiode(groep: {
  readonly huddle_day: number;
  readonly tz: string;
}): Groepsperiode {
  return groupPeriod(groepsklok(groep), now());
}

/**
 * De groepsperiode waarin een willekeurig moment viel.
 *
 * Bestaat naast `huidigeGroepsperiode` omdat "nu" niet te testen valt zonder de
 * klok vast te zetten, en omdat de weekafsluiting (EPIC 7) straks ook naar een
 * moment in het verleden moet kunnen kijken.
 */
export function groepsperiodeVan(
  groep: { readonly huddle_day: number; readonly tz: string },
  moment: Date,
): Groepsperiode {
  return groupPeriod(groepsklok(groep), moment);
}

/**
 * Is `moment` de huddledag van deze groep? — QS8-199.
 *
 * ⚠️ **Geen weekdagrekenwerk, en dat is het hele punt.** De verleiding is
 *    `new Date().getDay() === groep.huddle_day`, en die is op drie manieren fout:
 *    hij rekent in de tijdzone van het toestel in plaats van die van de groep,
 *    hij kent de coulanceperiode niet, en hij is een tijdberekening buiten
 *    `shared/time` — correctheidsregel 7 verbiedt dat met zoveel woorden.
 *
 *    Wat er wél staat is een vergelijking: de groepsperiode begínt op de
 *    huddledag, dus "vandaag is de huddledag" is precies "de lokale datum van de
 *    groep is de startdatum van de lopende periode". Eén bron van waarheid, en
 *    hij verschuift vanzelf mee als de definitie van een periode ooit wijzigt.
 *
 * ⚠️ **`periode.tz` en niet `groep.tz`.** Dezelfde waarde vandaag, maar de eerste
 *    komt uit de klok die de periode zélf berekend heeft. Zou `groepsklok()` de
 *    tijdzone ooit normaliseren, dan volgt deze vergelijking dat; met `groep.tz`
 *    zou hij stil op de rauwe kolom blijven kijken.
 */
export function isHuddledagOp(
  groep: { readonly huddle_day: number; readonly tz: string },
  moment: Date,
): boolean {
  // ⚠️ QS8-705: een zone die dít toestel niet kent (de database kent er meer
  //    dan `Intl` op een oudere Hermes of Safari, zie 0119) gooit anders een
  //    RangeError tijdens het renderen: gemeten het verschil tussen een lijstregel
  //    zonder "vandaag" en een leeg scherm. Dit is een label bij een groep en
  //    geen berekening waar iets van afhangt, dus "niet de huddledag" is de
  //    veilige terugval. Alleen die ene toestand wordt opgevangen: elke andere
  //    fout gaat door naar de foutstaat. Eén melding per zone, want dit staat op
  //    het renderpad.
  if (!isGeldigeTijdzone(groep.tz)) {
    meldOnbekendeZoneEenmaal(groep.tz);
    return false;
  }

  const periode = groepsperiodeVan(groep, moment);
  return localDateIn(periode.tz, moment) === periode.startDate;
}

const GEMELDE_ZONES = new Set<string>();

function meldOnbekendeZoneEenmaal(tz: string): void {
  if (GEMELDE_ZONES.has(tz)) return;
  GEMELDE_ZONES.add(tz);
  reportError(new Error('Onbekende tijdzone op een groep'), 'groep.huddledag', { tz });
}

/**
 * Is het vandaag de huddledag van deze groep?
 *
 * Bestaat naast `isHuddledagOp` om dezelfde reden als `huidigeGroepsperiode`
 * naast `groepsperiodeVan`: "nu" valt niet te testen zonder de klok vast te
 * zetten.
 */
export function isHuddledagVandaag(groep: {
  readonly huddle_day: number;
  readonly tz: string;
}): boolean {
  return isHuddledagOp(groep, now());
}

// ---------------------------------------------------------------------------
// De aftelling van een uitdaging — QS8-935
// ---------------------------------------------------------------------------

/** De twee startdatums die een beheerder kan kiezen: de lopende of de volgende groepsperiode. */
export function uitdagingsstarten(
  groep: { readonly huddle_day: number; readonly tz: string },
  moment: Date,
): { readonly lopend: IsoDate; readonly volgend: IsoDate } {
  const periode = groepsperiodeVan(groep, moment);
  return { lopend: periode.startDate, volgend: nextCycle(periode).startDate };
}

/** De laatste dag van een uitdaging van `weken` groepsperioden. Die dag telt mee, zoals `ends_on` in de database. */
export function uitdagingseinde(start: IsoDate, weken: number): IsoDate {
  return addDays(start, weken * 7 - 1);
}

export type Aftelling =
  /** Hij begint over `dagen` dagen. */
  | { readonly fase: 'gepland'; readonly dagen: number }
  /** Hij loopt nog `dagen` dagen, vandaag meegeteld: op de laatste dag is dat 1. */
  | { readonly fase: 'loopt'; readonly dagen: number; readonly week: number; readonly weken: number }
  | { readonly fase: 'voorbij' };

/**
 * Hoe ver is de uitdaging, op de klok van de groep?
 *
 * ⚠️ **"Vandaag" is de dag van de gróép en niet van het toestel.** Leden in twee tijdzones zien dus hetzelfde getal.
 *
 * ⚠️ **De week telt terug vanaf het einde**, in groepsperioden die ná de lopende nog komen. Verzet een beheerder de
 *    huddledag, dan blijven de datums van de uitdaging staan (ze zijn al aan de groep getoond) en vallen de perioden er
 *    niet meer precies op. Vooruit tellen gaf dan "week 5 van 4"; terugtellen eindigt altijd op de laatste week.
 *
 * Geeft `null` bij een zone die dit toestel niet kent of een datum die er geen is: geen aftelling is beter dan een
 * RangeError op het renderpad (QS8-705).
 */
export function aftellingVan(
  groep: { readonly huddle_day: number; readonly tz: string },
  uitdaging: { readonly starts_on: string; readonly ends_on: string },
  moment: Date,
): Aftelling | null {
  const { starts_on: van, ends_on: tot } = uitdaging;
  if (!isGeldigeIsoDatum(van) || !isGeldigeIsoDatum(tot)) return null;
  if (!isGeldigeTijdzone(groep.tz)) {
    meldOnbekendeZoneEenmaal(groep.tz);
    return null;
  }

  const periode = groepsperiodeVan(groep, moment);
  const vandaag = localDateIn(periode.tz, moment);
  const start = van as IsoDate;
  const einde = tot as IsoDate;

  if (vandaag < start) return { fase: 'gepland', dagen: daysBetween(vandaag, start) };
  if (vandaag > einde) return { fase: 'voorbij' };

  const weken = Math.round((daysBetween(start, einde) + 1) / 7);
  let nogTeGaan = 0;
  for (let p = nextCycle(periode); p.startDate <= einde; p = nextCycle(p)) nogTeGaan += 1;

  return {
    fase: 'loopt',
    dagen: daysBetween(vandaag, einde) + 1,
    week: Math.max(1, weken - nogTeGaan),
    weken,
  };
}
