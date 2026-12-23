// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/shared/time, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

import { nextCycle, userCycle } from './cycle.ts';
import type { IsoDate, UserClock, Weekday } from './types.ts';
import { addDays, isGeldigeIsoDatum, localDateIn, parseIsoDate, toIsoDate, weekdayOf } from './zoned.ts';

/**
 * Van een gesproken tijdsaanduiding naar een datum — QS8-902.
 *
 * ⚠️ **De AI rekent niet, dit bestand wel.** Het model zegt alleen wélke soort aanduiding er stond ("vrijdag", "over
 *    twee weken"); de datum komt hier uit de klok van de gebruiker (correctheidsregel 7). Zo is "morgen" om 23.30 uur
 *    in Amsterdam een andere dag dan op hetzelfde moment in New York, en is dat te toetsen zonder een model.
 *
 * ⚠️ **Bij twijfel geen datum.** `null` is een gewoon antwoord: het scherm toont dan geen datum en de gebruiker kiest er
 *    zelf een. Een verzonnen datum valt pas op als hij voorbij is.
 */

export const DATUMSOORTEN = [
  'geen',
  'vandaag',
  'morgen',
  'overmorgen',
  'weekdag',
  'weekdag_volgende_week',
  'volgende_week',
  'over_dagen',
  'over_weken',
  'over_maanden',
  'kalenderdatum',
] as const;

export type Datumsoort = (typeof DATUMSOORTEN)[number];

/** Alle getallen zijn 0 als ze er bij deze soort niet toe doen; een weekdag telt van 0 (zondag) tot 6. */
export interface Datumwoord {
  readonly soort: Datumsoort;
  readonly aantal: number;
  readonly weekdag: number;
  readonly dag: number;
  readonly maand: number;
  readonly jaar: number;
}

/** Verder vooruit dan dit is een verspreking of een verzinsel. */
const MAX_DAGEN_VOORUIT = 3660;

export function datumUitWoord(woord: Datumwoord, klok: UserClock, nu: Date): IsoDate | null {
  const vandaag = localDateIn(klok.tz, nu);
  const datum = losOp(woord, klok, nu, vandaag);
  if (datum === null || datum < vandaag || datum > addDays(vandaag, MAX_DAGEN_VOORUIT)) return null;
  return datum;
}

function losOp(woord: Datumwoord, klok: UserClock, nu: Date, vandaag: IsoDate): IsoDate | null {
  switch (woord.soort) {
    case 'vandaag':
      return vandaag;
    case 'morgen':
      return addDays(vandaag, 1);
    case 'overmorgen':
      return addDays(vandaag, 2);
    case 'weekdag':
      return isWeekdag(woord.weekdag) ? eerstvolgende(vandaag, woord.weekdag) : null;
    case 'weekdag_volgende_week':
      return isWeekdag(woord.weekdag) ? dagInVolgendeWeek(klok, nu, woord.weekdag) : null;
    case 'volgende_week':
      return nextCycle(userCycle(klok, nu)).startDate;
    case 'over_dagen':
      return over(vandaag, woord.aantal, 1);
    case 'over_weken':
      return over(vandaag, woord.aantal, 7);
    case 'over_maanden':
      return overMaanden(vandaag, woord.aantal);
    case 'kalenderdatum':
      return kalenderdatum(woord, vandaag);
    default:
      return null;
  }
}

function isWeekdag(n: number): n is Weekday {
  return Number.isInteger(n) && n >= 0 && n <= 6;
}

/** ⚠️ Nooit vandaag: wie op vrijdag "vrijdag" zegt, bedoelt de volgende, anders zei hij "vandaag". */
function eerstvolgende(vandaag: IsoDate, weekdag: Weekday): IsoDate {
  return addDays(vandaag, ((weekdag - weekdayOf(vandaag) + 6) % 7) + 1);
}

/** De week van de gebruiker zelf: zijn startdag bepaalt waar "volgende week" begint. */
function dagInVolgendeWeek(klok: UserClock, nu: Date, weekdag: Weekday): IsoDate {
  const start = nextCycle(userCycle(klok, nu)).startDate;
  return addDays(start, (weekdag - weekdayOf(start) + 7) % 7);
}

function over(vandaag: IsoDate, aantal: number, dagen: number): IsoDate | null {
  if (!Number.isInteger(aantal) || aantal < 1 || aantal * dagen > MAX_DAGEN_VOORUIT) return null;
  return addDays(vandaag, aantal * dagen);
}

/** 31 januari plus een maand is de laatste dag van februari, en niet 3 maart. */
function overMaanden(vandaag: IsoDate, aantal: number): IsoDate | null {
  if (!Number.isInteger(aantal) || aantal < 1 || aantal > 120) return null;
  const { year, month, day } = parseIsoDate(vandaag);
  const maanden = month - 1 + aantal;
  const jaar = year + Math.floor(maanden / 12);
  const maand = (maanden % 12) + 1;
  for (let dag = day; dag >= 28; dag -= 1) {
    const datum = geldig(jaar, maand, dag);
    if (datum !== null) return datum;
  }
  return geldig(jaar, maand, day);
}

/** Zonder jaar (of zonder maand) de eerstvolgende keer dat die dag bestaat en nog komt, vandaag meegeteld. */
function kalenderdatum(woord: Datumwoord, vandaag: IsoDate): IsoDate | null {
  if (woord.jaar !== 0) return geldig(woord.jaar, woord.maand, woord.dag);
  const { year, month } = parseIsoDate(vandaag);
  // Acht jaar en niet één: 29 februari bestaat niet elk jaar, en rond een eeuw soms acht jaar niet.
  const stap = woord.maand === 0 ? 1 : 12;
  const begin = woord.maand === 0 ? month - 1 : woord.maand - 1;
  for (let i = begin; i <= begin + 96; i += stap) {
    const datum = geldig(year + Math.floor(i / 12), (i % 12) + 1, woord.dag);
    if (datum !== null && datum >= vandaag) return datum;
  }
  return null;
}

function geldig(jaar: number, maand: number, dag: number): IsoDate | null {
  if (![jaar, maand, dag].every((n) => Number.isInteger(n) && n > 0) || jaar < 1000 || jaar > 9999) return null;
  const datum = toIsoDate(jaar, maand, dag);
  return isGeldigeIsoDatum(datum) ? datum : null;
}
