import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { t } from '../../shared/i18n';

import { metGetekendeAvatars } from '../auth/avatar';
import type { Resultaat } from '../goals';

import { GEDEELDE_FOTO_GELDIGHEID_S, metGetekendeBewijsfotos } from './bewijsfoto';

/**
 * Zelf de notitie of de bewijsfoto van één week met een groep delen — QS8-962 (DR4 half).
 *
 * ⚠️ **De database beslist alles.** Alleen `zet_weekdeling()` schrijft, alleen `gedeeld_in_groep()` leest, en de
 *    leespolicy van de foto volgt dezelfde voorwaarde. Dit bestand is de knop.
 *
 * ⚠️ Standaard uit: geen rij is niet gedeeld, en opnieuw indienen begint weer bij niets.
 *
 * TODO(types): de RPC's van 0423 staan nog niet in de gegenereerde typen; tot de uitrol controleert Zod het antwoord.
 */
const rpcDb = (): SupabaseClient => supabase() as unknown as SupabaseClient;

const keuzeSchema = z.object({
  group_id: z.string(),
  group_name: z.string(),
  mag_delen: z.boolean(),
  heeft_notitie: z.boolean(),
  heeft_foto: z.boolean(),
  deelt_notitie: z.boolean(),
  deelt_foto: z.boolean(),
  gevoelig: z.boolean(),
  completion_id: z.string().nullable(),
  // 0427: zolang die migratie niet uitgerold is, ontbreekt de kolom; de database weigert dan ook nog niet.
  bevestigd: z.boolean().optional(),
});

export interface Deelkeuze {
  readonly groupId: string;
  readonly groepsnaam: string;
  /** Zei je ja op "mag de groep meer van je zien"? Zonder dat ja valt er niets te delen. */
  readonly magDelen: boolean;
  /** Heeft de ingediende week een notitie of foto? `false` zolang er niets ingediend is. */
  readonly heeftNotitie: boolean;
  readonly heeftFoto: boolean;
  readonly notitie: boolean;
  readonly foto: boolean;
  /** Zei je dat dit doel over je gezondheid of een verslaving gaat (QS8-955)? Dan staat er een extra zin bij. */
  readonly gevoelig: boolean;
  /** De indiening die hierbij hoort; `null` zolang er niets ingediend is. */
  readonly completionId: string | null;
  /** Onwaar bij een gevoelig doel dat je voor deze groep nog niet bevestigd hebt (0427): dan kan delen niet. */
  readonly bevestigd: boolean;
}

/** De groepen waar dit weekdoel aan hangt en wat je er van deze week deelt. Werpt bij een fout. */
export async function fetchDeelkeuzes(weeklyGoalId: string): Promise<readonly Deelkeuze[]> {
  const { data, error } = await rpcDb().rpc('mijn_weekdelingen', { p_weekly_goal_id: weeklyGoalId });
  if (error) {
    reportError(error, 'completions.share_read', { weekly_goal_id: weeklyGoalId });
    throw new Error(t('delen.laden_mislukt'));
  }
  return z.array(keuzeSchema).parse(data ?? []).map((r) => ({
    groupId: r.group_id,
    groepsnaam: r.group_name,
    magDelen: r.mag_delen,
    heeftNotitie: r.heeft_notitie,
    heeftFoto: r.heeft_foto,
    notitie: r.deelt_notitie,
    foto: r.deelt_foto,
    gevoelig: r.gevoelig,
    completionId: r.completion_id,
    bevestigd: r.bevestigd ?? true,
  }));
}

/**
 * Zet wat je van deze week met één groep deelt; `false` trekt in.
 *
 * ⚠️ Laat weg wat de gebruiker niet aanraakte: een paneel dat nog openstond, zet anders een elders ingetrokken foto weer
 *    aan. `completionId` is de indiening die het scherm toonde; is er intussen een nieuwe, dan gaat er niets aan.
 */
export async function zetWeekdeling(
  weeklyGoalId: string,
  groupId: string,
  wat: { readonly notitie?: boolean; readonly foto?: boolean },
  completionId: string | null = null,
): Promise<Resultaat<true>> {
  const { data, error } = await rpcDb().rpc('zet_weekdeling', {
    p_weekly_goal_id: weeklyGoalId,
    p_group_id: groupId,
    p_notitie: wat.notitie ?? null,
    p_foto: wat.foto ?? null,
    ...(completionId === null ? {} : { p_completion_id: completionId }),
  });
  const uitkomst = z.object({ ok: z.boolean(), reason: z.string().optional() }).safeParse(data);
  if (!error && uitkomst.success && uitkomst.data.ok) return { ok: true, waarde: true };

  reportError(error ?? new Error('Delen kon niet worden vastgelegd'), 'completions.share_write', {
    code: uitkomst.success ? uitkomst.data.reason : undefined,
    group_id: groupId,
  });
  return { ok: false, melding: t('delen.opslaan_mislukt') };
}

// Een eigen blok, zodat `avatar:controle` ziet dat `fetchGedeeld()` deze avatar tekent.
const itemVelden = {
  weekly_goal_id: z.string(),
  user_id: z.string(),
  display_name: z.string(),
  avatar_url: z.string().nullable(),
  weekly_title: z.string(),
  gedeeld_op: z.string(),
  note: z.string().nullable(),
  attachment_url: z.string().nullable(),
};

export interface GedeeldItem {
  readonly weeklyGoalId: string;
  readonly userId: string;
  readonly naam: string;
  readonly avatarUrl: string | null;
  readonly titel: string;
  readonly gedeeldOp: string;
  readonly notitie: string | null;
  /** Een ondertekende URL, of `null` als het tekenen niet lukte. Nooit een kaal pad. */
  readonly fotoUrl: string | null;
  readonly heeftFoto: boolean;
}

export const GEDEELD_PER_PAGINA = 20;

export interface GedeeldePagina {
  readonly items: readonly GedeeldItem[];
  /** Er kwam een volle pagina terug, dus misschien is er meer. */
  readonly meer: boolean;
}

/** Wat leden van deze groep zelf gedeeld hebben, nieuwste eerst; `na` is het laatste item dat je al hebt. Werpt bij een fout. */
export async function fetchGedeeld(groupId: string, na: GedeeldItem | null = null): Promise<GedeeldePagina> {
  const { data, error } = await rpcDb().rpc('gedeeld_in_groep', {
    p_group_id: groupId,
    p_limit: GEDEELD_PER_PAGINA,
    ...(na === null ? {} : { p_voor: na.gedeeldOp, p_voor_id: na.weeklyGoalId }),
  });
  if (error) {
    reportError(error, 'completions.shared_list', { group_id: groupId });
    throw new Error(t('delen.blok_mislukt'));
  }
  const rijen = z.array(z.object(itemVelden)).parse(data ?? []);
  const [metFoto, metAvatar] = await Promise.all([
    metGetekendeBewijsfotos(rijen, 'attachment_url', GEDEELDE_FOTO_GELDIGHEID_S),
    metGetekendeAvatars(rijen, 'avatar_url'),
  ]);
  const items = rijen.map((r, i) => ({
    weeklyGoalId: r.weekly_goal_id,
    userId: r.user_id,
    naam: r.display_name,
    avatarUrl: metAvatar[i]?.avatar_url ?? null,
    titel: r.weekly_title,
    gedeeldOp: r.gedeeld_op,
    notitie: r.note,
    fotoUrl: metFoto[i]?.attachment_url ?? null,
    heeftFoto: r.attachment_url !== null,
  }));
  return { items, meer: rijen.length === GEDEELD_PER_PAGINA };
}
