import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';

import { feedbackSchema, type FeedbackReden } from './feedback-schemas';

/**
 * Feedback insturen en (voor de platformbeheerder) lezen — QS8-1065 (K48), migratie 0440.
 *
 * ⚠️ **De database is de grens.** De daglimiet, de lengte en wie er leest beslissen `stuur_feedback()` en
 *    `feedback_voor_beheerder()`. De indiener komt niet mee terug, dus beloof geen antwoord.
 *
 * ⚠️ Typebrug: 0440 staat nog niet op productie, dus de twee functies staan nog niet in `database.types.ts`, en dat
 *    bestand werk je niet met de hand bij (QS8-569). Na de uitrol `npm run types:db`, `zonderTypen()` weg en de ingang
 *    uit `tests/beloftes/typebrug-register.ts`. Tot dan toetsen de schema's de antwoorden.
 */
const zonderTypen = (): SupabaseClient => supabase() as unknown as SupabaseClient;

export const FEEDBACK_PER_PAGINA = 20;

export type StuurUitkomst = { readonly ok: true } | { readonly ok: false; readonly reden: FeedbackReden };

export interface FeedbackRij {
  readonly id: string;
  readonly tekst: string;
  readonly createdAt: string;
}

export interface FeedbackCursor {
  readonly at: string;
  readonly id: string;
}

export type FeedbackPagina =
  | { readonly ok: true; readonly rijen: readonly FeedbackRij[]; readonly cursor: FeedbackCursor | null }
  | { readonly ok: false };

const antwoordSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
});

const rijenSchema = z.array(z.object({ id: z.string(), tekst: z.string(), created_at: z.string() }));

function redenVan(waarde: string | undefined): FeedbackReden {
  return waarde === 'leeg' || waarde === 'te_lang' || waarde === 'limiet' ? waarde : 'fout';
}

export async function stuurFeedback(invoer: string): Promise<StuurUitkomst> {
  const tekst = feedbackSchema.safeParse(invoer);
  if (!tekst.success) return { ok: false, reden: redenVan(tekst.error.issues[0]?.message) };

  const { data, error } = await zonderTypen().rpc('stuur_feedback', { p_tekst: tekst.data });
  if (error) {
    reportError(error, 'feedback.sturen');
    return { ok: false, reden: 'fout' };
  }

  const antwoord = antwoordSchema.safeParse(data);
  if (!antwoord.success) {
    reportError(antwoord.error, 'feedback.sturen.parse');
    return { ok: false, reden: 'fout' };
  }
  return antwoord.data.ok ? { ok: true } : { ok: false, reden: redenVan(antwoord.data.reason) };
}

/** Eén pagina feedback, nieuwste eerst. Leeg voor wie geen platformbeheerder is. */
export async function fetchFeedbackVoorBeheerder(na: FeedbackCursor | null = null): Promise<FeedbackPagina> {
  const { data, error } = await zonderTypen().rpc('feedback_voor_beheerder', {
    p_limit: FEEDBACK_PER_PAGINA,
    ...(na === null ? {} : { p_na_at: na.at, p_na_id: na.id }),
  });
  if (error) {
    reportError(error, 'feedback.lezen');
    return { ok: false };
  }

  const gelezen = rijenSchema.safeParse(data ?? []);
  if (!gelezen.success) {
    reportError(gelezen.error, 'feedback.lezen.parse');
    return { ok: false };
  }

  const rijen = gelezen.data.map((rij) => ({ id: rij.id, tekst: rij.tekst, createdAt: rij.created_at }));
  const laatste = rijen.length === FEEDBACK_PER_PAGINA ? rijen[rijen.length - 1] : undefined;
  return { ok: true, rijen, cursor: laatste ? { at: laatste.createdAt, id: laatste.id } : null };
}
