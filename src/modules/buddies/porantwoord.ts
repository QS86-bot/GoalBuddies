import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { t } from '../../shared/i18n';
import { toonNaam } from '../../shared/naam';
import { metGetekendeAvatars } from '../auth/avatar';

/**
 * Een antwoord op een por — QS8-1066, K40 (besluit Quinten 24-12-2026, optie (a)).
 *
 * Wie gepord wordt, kan antwoorden met "Ik ga ervoor" of "Bedankt". Alleen de gever ziet het antwoord. De groep ziet
 * niets, en een antwoord noemt geen week of doel: dit is geen vierde route voor tegenslag (domeinregel 7).
 *
 * ⚠️ **Deze module is niet de grens.** Wie mag antwoorden en wie het antwoord leest, beslissen `beantwoord_por()` en
 *    `mijn_porantwoorden()` (migratie 0445). `nu_niet` blijft vaag, net als bij `por()`.
 *
 * TODO(types): de RPC's van 0445 staan nog niet in de gegenereerde typen; tot de uitrol controleert Zod het antwoord.
 */
const rpcDb = (): SupabaseClient => supabase() as unknown as SupabaseClient;

export const PORANTWOORDEN = ['ik_ga_ervoor', 'bedankt'] as const;
export type Porantwoord = (typeof PORANTWOORDEN)[number];

const antwoordSchema = z.object({
  id: z.string(),
  ontvanger_id: z.string(),
  // QS8-1074 (0447): een ontvanger die er nog is, kan nog geen naam hebben. `toonNaam()` hieronder.
  display_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  antwoord: z.enum(PORANTWOORDEN),
});
export type MijnPorantwoord = Omit<z.infer<typeof antwoordSchema>, 'display_name'> & { readonly display_name: string };

export type AntwoordUitkomst = { readonly ok: true } | { readonly ok: false; readonly melding: string };

export async function beantwoordPor(id: string, antwoord: Porantwoord): Promise<AntwoordUitkomst> {
  const { data, error } = await rpcDb().rpc('beantwoord_por', { p_id: id, p_antwoord: antwoord });
  if (error) {
    reportError(new Error('Een por-antwoord mislukte'), 'buddies.beantwoordPor', { code: error.code ?? null });
    return { ok: false, melding: t('porren.mislukt') };
  }
  if (data === 'ok') return { ok: true };
  return { ok: false, melding: t('porren.nu_niet') };
}

/** De antwoorden op porren die jij gaf. Werpt bij een fout. */
export async function fetchMijnPorantwoorden(): Promise<readonly MijnPorantwoord[]> {
  const { data, error } = await rpcDb().rpc('mijn_porantwoorden');
  if (error) {
    reportError(new Error('Een por-aanroep mislukte'), 'buddies.fetchMijnPorantwoorden', { code: error.code ?? null });
    throw new Error(t('porren.laden_mislukt'));
  }
  const rijen = z.array(antwoordSchema).parse(data ?? []).map((r) => ({ ...r, display_name: toonNaam(r.display_name) }));
  return metGetekendeAvatars(rijen, 'avatar_url');
}
