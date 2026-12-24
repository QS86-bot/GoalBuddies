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
} from './types';
export { GRACE_HOURS } from './types';

export { freezeNow, now, ouderDan, unfreezeNow } from './clock';

export { dagberichtEtmaal, eersteLuideUur, inStilteVenster, verschovenUur } from './stilte';

export type { Periodeband } from './periode';
export { doelperiodeBand } from './periode';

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
} from './cycle';

export type { Nachtuilvenster } from './nachtuil';
export { NACHTUIL_TOT_UUR, nachtuilVenster } from './nachtuil';

export {
  toonDatum,
  toonDatumKort,
  toonDatumLang,
  toonMaand,
  toonKlokDatum,
  toonKlokTijd,
  toonMoment,
  toonTijd,
} from './opmaak';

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
} from './zoned';

export {
  dagIsTeKiezen,
  eersteVanDeMaand,
  maandErbij,
  maandraster,
  type Maanddag,
  type Maandraster,
} from './maandraster';
