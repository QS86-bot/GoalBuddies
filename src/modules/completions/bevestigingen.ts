import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { toonNaam } from '../../shared/naam';
import { metGetekendeAvatars } from '../auth/avatar';

/**
 * Wie mijn week bevestigde, met de zin terug — QS8-1065 (K07), migratie 0439.
 *
 * ⚠️ **De database beslist wie dit leest.** `bevestigingen_van_mijn_weken()` geeft alleen rijen over eigen weken die
 *    `approved` zijn. Een week die vanzelf of zelf bevestigd is, heeft geen rij en dus geen naamregel.
 */

/** De RPC kapt zelf op twintig weken af; dit is de kopie voor de aanroeper. */
export const BEVESTIGINGEN_PER_VERZOEK = 20;

export interface Bevestiging {
  readonly weeklyGoalId: string;
  /**
   * `null` als de beoordelaar zijn account verwijderd heeft; dan is de zin ook gewist. Een beoordelaar die er nog is
   * maar (nog) geen naam heeft, heet "Nog geen naam" (QS8-1074, `beoordelaar_bestaat` uit 0447).
   */
  readonly naam: string | null;
  /** Ondertekende URL, of `null`. */
  readonly avatarUrl: string | null;
  readonly zin: string | null;
  readonly bevestigdOp: string;
}

const rijenSchema = z.array(
  z.object({
    weekly_goal_id: z.string(),
    naam: z.string().nullable(),
    avatar_url: z.string().nullable(),
    zin: z.string().nullable(),
    bevestigd_op: z.string(),
    // 0447 (batch R4b, B1). Ontbreekt hij (een server vóór 0447), dan `false`: daar is `null` altijd een oud-lid.
    beoordelaar_bestaat: z.boolean().optional().default(false),
  }),
);

/**
 * Eén aanroep voor alle weekkaarten samen. Werpt niet: dit is een bijschrift onder een week, en valt het weg dan
 * blijft de kaart zoals hij was. De fout gaat wel naar `reportError()`.
 */
export async function fetchBevestigingen(weekdoelIds: readonly string[]): Promise<readonly Bevestiging[]> {
  if (weekdoelIds.length === 0) return [];

  // ⚠️ Typebrug: 0439 staat nog niet op productie, dus de functie staat nog niet in `database.types.ts`, en dat bestand
  //    werk je niet met de hand bij (QS8-569). Na de uitrol `npm run types:db`, deze cast weg en de ingang uit
  //    `tests/beloftes/typebrug-register.ts`. Tot dan toetst `rijenSchema` de rijen.
  const { data, error } = await (supabase() as unknown as SupabaseClient).rpc('bevestigingen_van_mijn_weken', {
    p_weekly_goal_ids: weekdoelIds.slice(0, BEVESTIGINGEN_PER_VERZOEK),
  });
  if (error) {
    reportError(error, 'approvals.bevestigingen');
    return [];
  }

  const rijen = rijenSchema.safeParse(data ?? []);
  if (!rijen.success) {
    reportError(rijen.error, 'approvals.bevestigingen.parse');
    return [];
  }

  const getekend = await metGetekendeAvatars(rijen.data, 'avatar_url');
  return getekend.map((rij) => ({
    weeklyGoalId: rij.weekly_goal_id,
    naam: rij.naam ?? (rij.beoordelaar_bestaat ? toonNaam(null) : null),
    avatarUrl: rij.avatar_url,
    zin: rij.zin,
    bevestigdOp: rij.bevestigd_op,
  }));
}
