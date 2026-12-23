import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import type { Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';
import { addDays, type IsoDate } from '../../shared/time';

import type { DagZet } from './api';
import type { Dagzetvoorkeur } from './dagzet-vorm';

/**
 * De Dagzet en de ene groep die hem mag lezen — QS8-956, migratie 0371.
 *
 * ⚠️ **De database beslist.** Een groep leest een Dagzet uitsluitend via `groep_dagzetten()`; de tabel is eigenaar-only.
 *    Terugtrekken gaat één kant op: er is geen functie die een Dagzet alsnog naar een groep tilt (V1).
 *
 * ⚠️ De functies en kolommen van 0371 staan nog niet in de gegenereerde typen. Tot dan loopt de aanroep via een
 *    ongetypeerde rand en controleert Zod het antwoord; `tests/beloftes/typebrug-register.ts` wordt rood zodra ze er zijn.
 */
export const DAGZETTEN_PER_PAGINA = 20;

export const dagzetDb = (): SupabaseClient => supabase() as unknown as SupabaseClient;

const rijSchema = z.object({
  id: z.string(),
  naam: z.string(),
  local_date: z.string(),
  body: z.string(),
  van_mij: z.boolean(),
});

export interface Groepsdagzet {
  readonly id: string;
  readonly naam: string;
  readonly localDate: string;
  readonly body: string;
  readonly vanMij: boolean;
}

export interface Groepsdagzetten {
  readonly rijen: readonly Groepsdagzet[];
  readonly meer: boolean;
}

/** Je opgeslagen keuze; `null` als je nog nooit koos. Werpt bij een fout: een mislukte lezing is geen "nog niet gekozen". */
export async function fetchDagzetVoorkeur(userId: string): Promise<Dagzetvoorkeur | null> {
  const { data, error } = await dagzetDb()
    .from('dagzet_voorkeur')
    .select('group_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    reportError(error, 'moves.preference_read');
    throw new Error(t('dagzet.keuze_laden'));
  }
  if (data === null) return null;
  return { groupId: z.object({ group_id: z.string().nullable() }).parse(data).group_id };
}

/**
 * Je eigen Dagzetten met een groep, van de laatste zeven dagen — ook die van vorige week, en ook als die groep hem nu niet
 * ziet. Zonder deze lijst is zo'n Dagzet nergens meer terug te trekken, terwijl een nieuw ja hem weer opent (V2).
 */
export async function fetchGedeeldeDagzetten(userId: string, vandaag: IsoDate): Promise<readonly DagZet[]> {
  const { data, error } = await dagzetDb()
    .from('daily_moves')
    .select('*')
    .eq('user_id', userId)
    .not('group_id', 'is', null)
    .gte('local_date', addDays(vandaag, -7))
    .order('local_date', { ascending: false })
    .limit(50);
  if (error) {
    reportError(error, 'moves.shared_list');
    throw new Error(t('dagzet.keuze_laden'));
  }
  return (data ?? []) as DagZet[];
}

/** Bewaar de groep die voortaan voorgeselecteerd staat; `null` is alleen ik. */
export async function zetDagzetVoorkeur(groupId: string | null): Promise<Resultaat<true>> {
  return handeling(dagzetDb().rpc('zet_dagzet_voorkeur', { p_group_id: groupId }), {
    context: 'moves.preference_write',
    melding: (reden) => (reden === 'not_shareable' ? t('dagzet.groep_kan_niet') : t('dagzet.keuze_mislukt')),
  });
}

/** Maak een eigen, gedeelde Dagzet weer alleen van jou. Terug kan niet. */
export async function trekDagzetTerug(dagzetId: string): Promise<Resultaat<true>> {
  return handeling(dagzetDb().rpc('trek_dagzet_terug', { p_dagzet_id: dagzetId }), {
    context: 'moves.withdraw',
    // `not_found`: hij is al teruggetrokken, bijvoorbeeld in een tweede tabblad. De gewenste stand staat er dus.
    gelukt: (reden) => reden === 'not_found',
    melding: () => t('dagzet.terug_mislukt'),
  });
}

async function handeling(
  aanroep: PromiseLike<{ readonly data: unknown; readonly error: { readonly message: string } | null }>,
  opties: {
    readonly context: string;
    readonly gelukt?: (reden: string | undefined) => boolean;
    readonly melding: (reden: string | undefined) => string;
  },
): Promise<Resultaat<true>> {
  const { data, error } = await aanroep;
  const uitkomst = z.object({ ok: z.boolean(), reason: z.string().optional() }).safeParse(data);
  const reden = uitkomst.success ? uitkomst.data.reason : undefined;
  if (!error && uitkomst.success && (uitkomst.data.ok || opties.gelukt?.(reden) === true)) {
    return { ok: true, waarde: true };
  }
  reportError(error ?? new Error('De handeling op een Dagzet is geweigerd'), opties.context, { code: reden });
  return { ok: false, melding: opties.melding(reden) };
}

/**
 * De Dagzetten die met deze groep gedeeld zijn, laatste zeven dagen, nieuwste eerst.
 *
 * ⚠️ Een lege lijst betekent niets over een lid: er is geen verschil tussen "niets geschreven" en "niet gedeeld", en dat
 *    hoort zo (domeinregel 9). Toon er dus ook geen lege plek voor.
 */
export async function fetchGroepsdagzetten(groupId: string, na?: string): Promise<Groepsdagzetten> {
  const { data, error } = await dagzetDb().rpc('groep_dagzetten', {
    p_group_id: groupId,
    p_limiet: DAGZETTEN_PER_PAGINA + 1,
    ...(na === undefined ? {} : { p_na: na }),
  });
  if (error) {
    reportError(error, 'moves.group_list', { group_id: groupId });
    throw new Error(t('dagzet.groep_laden'));
  }
  const rijen = z.array(rijSchema).parse(data ?? []);
  return {
    rijen: rijen.slice(0, DAGZETTEN_PER_PAGINA).map((r) => ({
      id: r.id,
      naam: r.naam,
      localDate: r.local_date,
      body: r.body,
      vanMij: r.van_mij,
    })),
    meer: rijen.length > DAGZETTEN_PER_PAGINA,
  };
}
