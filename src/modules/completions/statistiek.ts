import type { SupabaseClient } from '@supabase/supabase-js';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { paginas } from '../../shared/bladeren';
import { t } from '../../shared/i18n';

/**
 * De voltooiingsmomenten van jezelf, voor de statistiekpagina — QS8-749.
 *
 * ⚠️ **De grens staat in de database.** `mijn_voltooiingsmomenten()` (0420, QS8-969) filtert op `auth.uid()` en heeft
 *    geen parameter voor een ander. Uit de tabel is `submitted_at` niet te lezen, ook niet voor jezelf: een
 *    kolomgrant kent geen eigenaar. `tests/rls/statistiek-eigen-voltooiingen.test.ts` legt het vast.
 *
 * ⚠️ Alleen drie kolommen: geen notitie, geen bewijs, geen oordeel. De Dagzet is geen bron
 *    (domeinregel 9).
 */
export interface Voltooiingsmoment {
  readonly cycle_start_date: string;
  readonly submitted_at: string;
  readonly superseded_by: string | null;
}

// TODO(types): `mijn_voltooiingsmomenten()` (0420) staat nog niet in de gegenereerde typen; de rijvorm is hier met de
// hand gelegd. Weg zodra `npm run types:db` hem kent.
const rpcDb = (): SupabaseClient => supabase() as unknown as SupabaseClient;

export const STATISTIEK_PAGINA = 500;
export const STATISTIEK_MAX_PAGINAS = 10;

export interface Voltooiingsmomenten {
  readonly rijen: readonly Voltooiingsmoment[];
  /** `true` als er meer rijen waren dan de grens; "alles" is dan onvolledig. */
  readonly afgekapt: boolean;
}

/**
 * @param userId alleen voor de foutmelding; wiens rijen het zijn bepaalt de sessie.
 * @param vanaf UTC-moment (ISO-tekst) waar de periode begint, of `null` voor alles.
 */
export async function fetchEigenVoltooiingsmomenten(
  userId: string,
  vanaf: string | null,
): Promise<Voltooiingsmomenten> {
  const rijen: Voltooiingsmoment[] = [];
  let afgekapt = false;
  let pagina = 0;

  try {
    for await (const blok of paginas(
      async (start, aantal) => {
        const { data, error } = await rpcDb()
          .rpc('mijn_voltooiingsmomenten', vanaf === null ? {} : { p_vanaf: vanaf })
          .order('submitted_at', { ascending: false })
          .range(start, start + aantal - 1);
        if (error) throw error;
        return (data ?? []) as readonly Voltooiingsmoment[];
      },
      STATISTIEK_PAGINA,
    )) {
      rijen.push(...blok);
      pagina += 1;
      if (pagina >= STATISTIEK_MAX_PAGINAS && blok.length === STATISTIEK_PAGINA) {
        afgekapt = true;
        break;
      }
    }
  } catch (error) {
    reportError(error, 'statistiek.voltooiingen', { user_id: userId });
    throw new Error(t('statistiek.laden_mislukt'));
  }

  return { rijen, afgekapt };
}
