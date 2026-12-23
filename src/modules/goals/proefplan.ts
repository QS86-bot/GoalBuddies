import { z } from 'zod';

import { t } from '../../shared/i18n';
import { schoneEneRegel, telTekens } from '../../shared/tekst';
import { MAX_DAGEN_PER_WEEK } from './schemas';

/**
 * De gratis proeftool zonder account — QS8-937: "jouw doel, een weekplan met
 * vloer en plafond". Zuiver rekenwerk in code.
 *
 * ⚠️ **Hier staat geen AI, geen netwerk en geen opslag, en dat is de grens van
 *    het issue en geen toeval.** Een bezoeker zonder account heeft geen quotum en
 *    geen limiet (onwrikbare regel 5 en 6), en wat hij typt is persoonsdata
 *    zonder toestemming. `tests/beloftes/proefplan-bewaart-niets.test.ts` houdt
 *    vast dat dit bestand en zijn scherm dat zo laten.
 *
 * ⚠️ **"Week 1 tot 4" zijn rangnummers.** Geen datum, geen weekdag: de week-start
 *    is per gebruiker (domeinregel 1) en een bezoeker heeft er geen.
 *
 * ⚠️ **De functie werpt nooit.** Ongeldige invoer wordt door het schema
 *    afgevangen; zo komt wat een bezoeker typte nooit in een `Error`, en dus nooit
 *    in een foutmelding naar Sentry.
 *
 * Deze regels zijn productkeuzes en geen afgeleide waarheid; de test legt ze vast
 * zodat een wijziging een bewuste keuze is.
 */

export const PROEFPLAN_WEKEN = 4;

/** Hoe lang de server een meegenomen plan bewaart. `tests/rls/proefplan-mee.test.ts` legt dit naast de database. */
export const PROEFPLAN_BEWAARDAGEN = 7;

export const DRUKTES = ['rustig', 'gewoon', 'vol'] as const;
export const ERVARINGEN = ['nieuw', 'opnieuw', 'gewend'] as const;

export type Drukte = (typeof DRUKTES)[number];
export type Ervaring = (typeof ERVARINGEN)[number];

export const proefplanInvoerSchema = z.object({
  doel: z
    .string()
    .transform(schoneEneRegel)
    .refine((v) => telTekens(v) >= 3, { error: () => t('validatie.weekdoeltitel') })
    .refine((v) => telTekens(v) <= 200, { error: () => t('validatie.weekdoeltitel_lang') }),
  dagenPerWeek: z.number().int().min(1).max(MAX_DAGEN_PER_WEEK),
  drukte: z.enum(DRUKTES),
  ervaring: z.enum(ERVARINGEN),
});

export type ProefplanInvoer = z.infer<typeof proefplanInvoerSchema>;

export interface ProefWeek {
  readonly week: number;
  readonly plafondDagen: number;
  readonly vloerDagen: number;
}

export interface Proefplan {
  readonly doel: string;
  readonly weken: readonly ProefWeek[];
}

const AFTREK_DRUKTE: Record<Drukte, number> = { rustig: 0, gewoon: 1, vol: 2 };
const AFTREK_ERVARING: Record<Ervaring, number> = { nieuw: 2, opnieuw: 1, gewend: 0 };

function plafondVoor(invoer: ProefplanInvoer, week: number): number {
  const aftrek = AFTREK_DRUKTE[invoer.drukte] + AFTREK_ERVARING[invoer.ervaring];
  const start = Math.min(Math.max(invoer.dagenPerWeek - aftrek, 1), invoer.dagenPerWeek);
  // Wie het druk heeft, groeit een dag per twee weken in plaats van per week.
  const stap = invoer.drukte === 'vol' ? Math.floor((week - 1) / 2) : week - 1;
  return Math.min(invoer.dagenPerWeek, start + stap);
}

function vloerVoor(invoer: ProefplanInvoer, plafond: number): number {
  return invoer.drukte === 'vol' ? 1 : Math.max(1, Math.floor(plafond / 2));
}

/** Het plan van vier weken. Totaal en deterministisch: dezelfde invoer geeft hetzelfde plan. */
export function maakProefplan(invoer: ProefplanInvoer): Proefplan {
  const weken = Array.from({ length: PROEFPLAN_WEKEN }, (_, n) => {
    const plafondDagen = plafondVoor(invoer, n + 1);
    return { week: n + 1, plafondDagen, vloerDagen: vloerVoor(invoer, plafondDagen) };
  });
  return { doel: invoer.doel, weken };
}
