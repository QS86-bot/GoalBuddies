import type { AiToestemming } from '../../shared/aitoestemming';
import { t } from '../../shared/i18n';
import { leesTodoVoorstellen, type TodoVoorstellen } from '../../shared/todovoorstel';
import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';

import type { JobVerwijzing, Uitkomst } from './jobs';

/**
 * Een ingesproken tekst laten splitsen in voorstellen voor De Lijst — QS8-902, migratie 0385.
 *
 * ⚠️ **Hier ontstaat geen taak.** De voorstellen gaan naar het scherm, en alleen wat de gebruiker aanvinkt wordt met
 *    `maakTaak()` een taak.
 *
 * ⚠️ **`neemTodoVoorstellen()` geeft het voorstel één keer.** De database wist het bij het ophalen. Wie het laat vallen,
 *    moet opnieuw vragen.
 *
 * ⚠️ Typebrug: de twee functies staan nog niet in `src/lib/database.types.ts`; ze komen erin met `npm run types:db` na de
 *    uitrol van de migratie. De wekker staat in `BRUGGEN` in `tests/beloftes/typebrug-register.ts`.
 */
interface VoorstelDb {
  readonly rpc: (
    naam: 'vraag_todo_voorstel' | 'neem_todo_voorstel',
    argumenten: Record<string, string>,
  ) => PromiseLike<{ readonly data: unknown; readonly error: { readonly message: string } | null }>;
}

function db(): VoorstelDb {
  return supabase() as unknown as VoorstelDb;
}

export type VoorstelStand =
  | { readonly stand: 'bezig' }
  | { readonly stand: 'klaar'; readonly uitkomst: TodoVoorstellen }
  | { readonly stand: 'mislukt'; readonly melding: string };

/** ⚠️ `toestemming` is verplicht en heeft geen standaard; de database en de Edge Function weigeren zonder. */
export async function vraagTodoVoorstellen(
  tekst: string,
  toestemming: AiToestemming,
): Promise<Uitkomst<JobVerwijzing>> {
  const { data, error } = await db().rpc('vraag_todo_voorstel', { p_tekst: tekst, p_toestemming: toestemming });
  if (error) {
    // ⚠️ Zonder de tekst: die hoort in geen enkele melding.
    reportError(error, 'ai.todos.vraag');
    return { ok: false, melding: t('todovoorstel.mislukt') };
  }

  const uit = (data ?? {}) as { ok?: boolean; job_id?: string; hergebruikt?: boolean; reason?: string };
  if (uit.ok !== true || uit.job_id === undefined) return { ok: false, melding: weigermelding(uit.reason) };
  return { ok: true, waarde: { jobId: uit.job_id, hergebruikt: uit.hergebruikt === true } };
}

function weigermelding(reden: string | undefined): string {
  switch (reden) {
    case 'dag_limiet':
    case 'quota_reached':
      return t('todovoorstel.daglimiet');
    case 'invoer_te_groot':
      return t('todovoorstel.te_lang');
    case 'lege_tekst':
      return t('todovoorstel.niets_gevonden');
    case 'not_signed_in':
      return t('coach.niet_ingelogd');
    default:
      return t('todovoorstel.mislukt');
  }
}

/** Laat de Edge Function de job afwerken. Het voorstel zelf komt uit `neemTodoVoorstellen()`. */
export async function werkTodoVoorstellenAf(jobId: string): Promise<Uitkomst<true>> {
  const { error } = await supabase().functions.invoke('todo-voorstellen', { body: { job_id: jobId } });
  if (error) {
    reportError(error, 'ai.todos.afwerken', { job_id: jobId });
    return { ok: false, melding: t('todovoorstel.mislukt') };
  }
  return { ok: true, waarde: true };
}

export async function neemTodoVoorstellen(jobId: string): Promise<VoorstelStand> {
  const { data, error } = await db().rpc('neem_todo_voorstel', { p_job_id: jobId });
  if (error) {
    reportError(error, 'ai.todos.neem', { job_id: jobId });
    return { stand: 'mislukt', melding: t('todovoorstel.mislukt') };
  }

  const uit = (data ?? {}) as { stand?: string; voorstel?: unknown; reden?: string };
  if (uit.stand === 'bezig') return { stand: 'bezig' };
  if (uit.stand === 'klaar') return { stand: 'klaar', uitkomst: leesTodoVoorstellen(uit.voorstel) };
  return { stand: 'mislukt', melding: weigermelding(uit.reden) };
}
