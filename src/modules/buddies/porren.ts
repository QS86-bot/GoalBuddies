import { reportError } from '../../lib/observability';
import { t } from '../../shared/i18n';
import { metGetekendeAvatars } from '../auth/avatar';

import type { Database } from '../../lib/database.types.correcties';
import { supabase } from '../../lib/supabase';

type Functies = Database['public']['Functions'];

/**
 * De clientkant van het porren — QS8-928.
 *
 * ⚠️ **Deze module is niet de grens.** Wie porbaar is, de limieten per dag, de blokkade en de toestemming beslist
 *    `por()` in de database. De knop is alleen de knop.
 *
 * ⚠️ **`nu_niet` blijft vaag, en dat is de belofte:** een blokkade, een ingetrokken toestemming en een volle ontvanger
 *    geven één en dezelfde tekst. Splits die niet uit in een scherm; daarmee verraad je wie wie geblokkeerd heeft.
 */

export type PorbaarLid = Functies['porbare_leden']['Returns'][number];
export type MijnPor = Functies['mijn_porren']['Returns'][number];

export type PorUitkomst =
  | { readonly gepord: true }
  | { readonly gepord: false; readonly melding: string };

/** Wie je in deze groep kunt porren. Werpt bij een fout. */
export async function fetchPorbareLeden(groupId: string): Promise<readonly PorbaarLid[]> {
  const { data, error } = await supabase().rpc('porbare_leden', { p_group_id: groupId });
  if (error) throw mislukt('buddies.fetchPorbareLeden', error.code, 'porren.laden_mislukt');
  return data ?? [];
}

export async function geefPor(groupId: string, userId: string): Promise<PorUitkomst> {
  const { data, error } = await supabase().rpc('por', { p_group_id: groupId, p_ontvanger: userId });
  if (error) {
    mislukt('buddies.geefPor', error.code, 'porren.mislukt');
    return { gepord: false, melding: t('porren.mislukt') };
  }
  // Al gepord is de gewenste stand: een tweede tabblad geeft geen fout.
  if (data === 'ok' || data === 'al_gepord') return { gepord: true };
  if (data === 'dagmax') return { gepord: false, melding: t('porren.dagmax') };
  return { gepord: false, melding: t('porren.nu_niet') };
}

/** De porren die jij nog niet gezien hebt. Werpt bij een fout. */
export async function fetchMijnPorren(): Promise<readonly MijnPor[]> {
  const { data, error } = await supabase().rpc('mijn_porren');
  if (error) throw mislukt('buddies.fetchMijnPorren', error.code, 'porren.laden_mislukt');
  return metGetekendeAvatars(data ?? [], 'avatar_url');
}

export async function zetPorrenGezien(ids: readonly string[]): Promise<void> {
  const { error } = await supabase().rpc('porren_gezien', { p_ids: [...ids] });
  if (error) throw mislukt('buddies.zetPorrenGezien', error.code, 'porren.mislukt');
}

/** Heb jij porren uitgezet? Werpt bij een fout: "uit" of "aan" raden zou liegen over wie je kan porren. */
export async function fetchPorrenUit(): Promise<boolean> {
  const { data, error } = await supabase().rpc('porren_uit');
  if (error) throw mislukt('buddies.fetchPorrenUit', error.code, 'porren.instelling_laden_mislukt');
  return data === true;
}

export async function zetPorrenUit(uit: boolean): Promise<void> {
  const { error } = await supabase().rpc('zet_porren_uit', { p_uit: uit });
  if (error) throw mislukt('buddies.zetPorrenUit', error.code, 'porren.mislukt');
}

/**
 * Staat de pushmelding bij een por aan voor de app — QS8-976? Bepaalt alleen of de schakelaar te zien is.
 *
 * ⚠️ Bij een fout `false`: een schakelaar tonen die niets doet, is een belofte die niet geldt.
 */
export async function fetchPorpushAan(): Promise<boolean> {
  const { data, error } = await supabase().rpc('porpush_aan');
  if (error) {
    reportError(new Error('Een por-aanroep mislukte'), 'buddies.fetchPorpushAan', { code: error.code ?? null });
    return false;
  }
  return data === true;
}

function mislukt(
  plek: string,
  code: string | undefined,
  sleutel: 'porren.laden_mislukt' | 'porren.instelling_laden_mislukt' | 'porren.mislukt',
): Error {
  reportError(new Error('Een por-aanroep mislukte'), plek, { code: code ?? null });
  return new Error(t(sleutel));
}
