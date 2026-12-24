// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/shared/time, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

/**
 * De publieke rand van `shared/time`.
 *
 * ⚠️ CLAUDE.md, correctheidsregel 7: geen enkele tijd- of weekberekening buiten
 *    deze module. Heb je hier iets nodig dat er niet in zit, breid dan deze
 *    module uit — reken het niet zelf uit in een query of component.
 */

export type {
  Cycle,
  Gebruikerscyclus,
  Groepsperiode,
  GroupClock,
  IsoDate,
  Klok,
  TimeZone,
  UserClock,
  Weekday,
} from './types.ts';
export { GRACE_HOURS } from './types.ts';

export { freezeNow, now, ouderDan, unfreezeNow } from './clock.ts';

export { dagberichtEtmaal, eersteLuideUur, inStilteVenster, verschovenUur } from './stilte.ts';

export type { Periodeband } from './periode.ts';
export { doelperiodeBand } from './periode.ts';

export {
  closableUserCycle,
  closableUserCycleSince,
  cyclesBetween,
  existedBeforeCycle,
  cyclesUntil,
  dagenOverInCyclus,
  groupPeriod,
  isWithinCycle,
  isWithinGrace,
  isWithinGraceSince,
  nextCycle,
  previousCycle,
  standaardHuddledag,
  userCycle,
  userCycleEndsWithin,
  userCycleOn,
} from './cycle.ts';

export type { Nachtuilvenster } from './nachtuil.ts';
export { NACHTUIL_TOT_UUR, nachtuilVenster } from './nachtuil.ts';

export {
  toonDatum,
  toonDatumKort,
  toonDatumLang,
  toonMaand,
  toonKlokDatum,
  toonKlokTijd,
  toonMoment,
  toonTijd,
} from './opmaak.ts';

export {
  addDays,
  apparaatTijdzone,
  dagenTot,
  normaliseerZone,
  tijdzones,
  daysBetween,
  isGeldigeIsoDatum,
  isGeldigeTijdzone,
  localDateIn,
  localDateOf,
  lokaalUur,
  toIsoDate,
  weekdagPeildatum,
  weekdayOf,
} from './zoned.ts';

export {
  dagIsTeKiezen,
  eersteVanDeMaand,
  maandErbij,
  maandraster,
  type Maanddag,
  type Maandraster,
} from './maandraster.ts';
