import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { toonNaam } from '../../shared/naam';
import { tekenAvatars } from '../auth/avatar';

/**
 * Wat er op een groepskaart nieuw te zien is — QS8-1065 (K35), migratie 0441.
 *
 * ⚠️ **Nooit wie nog niet bezig is** (domeinregel 7). Twee tijdstippen en de gezichten van de leden; meer niet. Wat
 *    "gezien" is, bewaart het scherm lokaal en niet in de database.
 */

/** De tab Groep toont hoogstens vijftig groepen; de RPC kapt daar ook op af. */
export const GROEPSKAARTEN_PER_VERZOEK = 50;

export interface KaartLid {
  readonly naam: string;
  /** Ondertekende URL, of `null`. */
  readonly avatarUrl: string | null;
}

export interface Groepssignalen {
  readonly leden: readonly KaartLid[];
  /** Het laatste chatbericht van een ander (ook een systeembericht), of `null`. */
  readonly laatsteBerichtOp: string | null;
  /** Het laatste applaus voor mij in deze groep, of `null`. */
  readonly laatsteApplausOp: string | null;
}

const rijenSchema = z.array(
  z.object({
    group_id: z.string(),
    // QS8-1074 (0447): een lid kan nog geen naam hebben; dan `toonNaam()` en niet een mislukte kaart.
    leden: z.array(z.object({ display_name: z.string().nullable(), avatar_url: z.string().nullable() })),
    laatste_bericht_op: z.string().nullable(),
    laatste_applaus_op: z.string().nullable(),
  }),
);

type Rij = z.infer<typeof rijenSchema>[number];

/** Eén ronde tekenen voor alle gezichten van alle kaarten (regel 12). */
async function metGezichten(rijen: readonly Rij[]): Promise<ReadonlyMap<string, Groepssignalen>> {
  const getekend = await tekenAvatars(rijen.flatMap((rij) => rij.leden.map((lid) => lid.avatar_url)));
  return new Map(
    rijen.map((rij) => [
      rij.group_id,
      {
        leden: rij.leden.map((lid) => ({
          naam: toonNaam(lid.display_name),
          avatarUrl: lid.avatar_url === null ? null : (getekend.get(lid.avatar_url) ?? null),
        })),
        laatsteBerichtOp: rij.laatste_bericht_op,
        laatsteApplausOp: rij.laatste_applaus_op,
      },
    ]),
  );
}

/**
 * Eén aanroep voor alle groepskaarten. Een groep waar je geen lid van bent ontbreekt in de uitkomst. Werpt niet: de
 * kaart werkt ook zonder deze signalen, en de fout gaat naar `reportError()`.
 */
export async function fetchGroepskaartSignalen(
  groupIds: readonly string[],
): Promise<ReadonlyMap<string, Groepssignalen>> {
  if (groupIds.length === 0) return new Map();

  // ⚠️ Typebrug: 0441 staat nog niet op productie, dus de functie staat nog niet in `database.types.ts`, en dat bestand
  //    werk je niet met de hand bij (QS8-569). Na de uitrol `npm run types:db`, deze cast weg en de ingang uit
  //    `tests/beloftes/typebrug-register.ts`. Tot dan toetst `rijenSchema` de rijen.
  const { data, error } = await (supabase() as unknown as SupabaseClient).rpc('groepskaart_signalen', {
    p_group_ids: groupIds.slice(0, GROEPSKAARTEN_PER_VERZOEK),
  });
  if (error) {
    reportError(error, 'buddies.groepskaartSignalen');
    return new Map();
  }

  const rijen = rijenSchema.safeParse(data ?? []);
  if (!rijen.success) {
    reportError(rijen.error, 'buddies.groepskaartSignalen.parse');
    return new Map();
  }
  return metGezichten(rijen.data);
}
