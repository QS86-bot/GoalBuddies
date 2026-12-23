import type { Lijstgroep } from '@/modules/buddies';
import type { TimeZone, Weekday } from '@/shared/time';

/** Wat elke regel van het scherm nodig heeft. Een object, zodat het niet op drie lagen uitgeschreven staat. */
export interface Regelcontext {
  readonly groepen: readonly Lijstgroep[];
  /** De groepen waar geen omschrijving heen gaat; `null` zolang dat niet te zeggen is. */
  readonly gesloten: readonly string[] | null;
  /** De tijdzone van de gebruiker; `null` zolang het profiel nog laadt. */
  readonly tz: TimeZone | null;
  readonly startDag: Weekday | null;
  readonly userId: string | null;
  readonly onGewijzigd: () => void;
  readonly onFout: (melding: string | null) => void;
}
