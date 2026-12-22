import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { paginas } from '../../shared/bladeren';
import { t } from '../../shared/i18n';

/**
 * De beschermde weken van jezelf, voor de eigen weekkalender — QS8-936.
 *
 * Beschermd is: er ligt een adempauze over (`breathers`), of er is een weekpas op verbruikt
 * (`week_pass_events.event = 'spent'`).
 *
 * ⚠️ **Dit is een privé spoor van een gemiste week, en het blijft van de eigenaar.** Domeinregel 7: een eigen
 *    tegenvaller mag privé zichtbaar zijn voor jezelf, nooit voor de groep. Beide tabellen zijn eigenaar-only
 *    (`breathers_select` sinds 0307, `week_pass_events_select` sinds 0003/0122), maar de grens is niet dit
 *    `user_id`-filter alleen: `userId` komt uit de sessie, nooit uit een route, en
 *    `tests/beloftes/de-statistiekpagina-blijft-van-jezelf.test.ts` houdt deze functie van elk groepsscherm af.
 *    Een groepsscherm dat hem tóch aanroept, is precies het lek dat die test vangt.
 *
 * ⚠️ Alleen de datums: geen `goal_id`, geen `id`, geen `announced_at`. De kalender heeft niet meer nodig.
 */
export interface Pauzerij {
  readonly starts_cycle: string;
  readonly ends_cycle: string;
}

export interface Pasrij {
  readonly cycle_start_date: string;
}

export interface Beschermingsrijen {
  readonly pauzes: readonly Pauzerij[];
  readonly passen: readonly Pasrij[];
  /** `true` als een van de bronnen meer rijen had dan de grens; de kalender is dan onvolledig. */
  readonly afgekapt: boolean;
}

export const BESCHERMING_PAGINA = 500;
export const BESCHERMING_MAX_PAGINAS = 10;

interface Bron<R> {
  readonly rijen: readonly R[];
  readonly afgekapt: boolean;
}

/** Leest één bron pagina voor pagina; een volle laatste pagina betekent afgekapt. */
async function leesBron<R>(
  haal: (start: number, aantal: number) => Promise<readonly R[]>,
): Promise<Bron<R>> {
  const rijen: R[] = [];
  let afgekapt = false;
  let pagina = 0;
  for await (const blok of paginas(haal, BESCHERMING_PAGINA)) {
    rijen.push(...blok);
    pagina += 1;
    if (pagina >= BESCHERMING_MAX_PAGINAS && blok.length === BESCHERMING_PAGINA) {
      afgekapt = true;
      break;
    }
  }
  return { rijen, afgekapt };
}

/**
 * @param vanaf  startdatum (`yyyy-mm-dd`) van de eerste getoonde week, of `null` voor alles.
 * @param tot    startdatum van de huidige week: wat daarna begint, hoort niet in de kalender.
 */
export async function fetchEigenBeschermdeWeken(
  userId: string,
  vanaf: string | null,
  tot: string,
): Promise<Beschermingsrijen> {
  try {
    const [pauzes, passen] = await Promise.all([
      leesBron<Pauzerij>(async (start, aantal) => {
        let q = supabase()
          .from('breathers')
          .select('starts_cycle,ends_cycle')
          .eq('user_id', userId)
          .lte('starts_cycle', tot);
        if (vanaf !== null) q = q.gte('ends_cycle', vanaf);
        const { data, error } = await q
          .order('starts_cycle', { ascending: false })
          .range(start, start + aantal - 1);
        if (error) throw error;
        return data ?? [];
      }),
      leesBron<Pasrij>(async (start, aantal) => {
        let q = supabase()
          .from('week_pass_events')
          .select('cycle_start_date')
          .eq('user_id', userId)
          .eq('event', 'spent')
          .lte('cycle_start_date', tot);
        if (vanaf !== null) q = q.gte('cycle_start_date', vanaf);
        const { data, error } = await q
          .order('cycle_start_date', { ascending: false })
          .range(start, start + aantal - 1);
        if (error) throw error;
        return data ?? [];
      }),
    ]);
    return { pauzes: pauzes.rijen, passen: passen.rijen, afgekapt: pauzes.afgekapt || passen.afgekapt };
  } catch (error) {
    reportError(error, 'statistiek.bescherming', { user_id: userId });
    throw new Error(t('statistiek.laden_mislukt'));
  }
}
