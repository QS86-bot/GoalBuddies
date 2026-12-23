import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * De verzoeken rond de afhandeldatum en de omschrijving van een to-do — QS8-906, migratie 0383.
 *
 * ⚠️ **Alleen type-imports**, zodat `tests/rls/taakdetails.test.ts` precies deze verzoeken onder een echte JWT
 *    afspeelt: de toets raakt de naad tussen de datalaag en de RLS, en niet een kopie van de query. `api.ts` legt er
 *    de validatie, de melding en `reportError` omheen.
 *
 * ⚠️ **De tabelnamen en de kolommen staan letterlijk in elke keten**: `kolomrechten:controle` leest ze eruit.
 *
 * ⚠️ Typebrug: `todo_details` en `todo_omschrijvingen` staan nog niet in `src/lib/database.types.ts`; ze komen erin met
 *    `npm run types:db` na de uitrol van de migratie. Tot dan neemt deze module een ongetypeerde client, en de wekker
 *    staat in `BRUGGEN` in `tests/beloftes/typebrug-register.ts`.
 */

export type TaakveldenDb = Pick<SupabaseClient, 'from'>;

/** De kolommen van de taak zelf. */
export const KOLOMMEN = 'id, body, done_at, order_index, created_at, visibility, shared_group_id';

/**
 * De taak met zijn datum en omschrijving.
 *
 * ⚠️ RLS beslist per tabel mee: voor een groepsgenoot is `todo_details` altijd leeg, en `todo_omschrijvingen` ook tot
 *    de eigenaar hem deelt.
 */
export const TAAKSELECT = `${KOLOMMEN}, todo_details(afhandeldatum, foto_id), todo_omschrijvingen(tekst, gedeeld_met)`;

/** Een rij zoals `TAAKSELECT` hem teruggeeft. */
export interface TaakMetVelden {
  readonly id: string;
  readonly body: string;
  readonly done_at: string | null;
  readonly order_index: number;
  readonly created_at: string;
  readonly visibility: string;
  readonly shared_group_id: string | null;
  readonly todo_details: { readonly afhandeldatum: string | null; readonly foto_id: string | null } | null;
  readonly todo_omschrijvingen: { readonly tekst: string; readonly gedeeld_met: string | null } | null;
}

export const AL_AANWEZIG = '23505';
/** RLS of een grant zegt nee. */
const GEWEIGERD = '42501';

export interface Schrijffout {
  readonly code?: string;
  readonly message?: string;
}
export type Schrijfuitkomst =
  | { readonly ok: true }
  /** `fout` is `null` als het verzoek slaagde maar geen rij raakte. */
  | { readonly ok: false; readonly fout: Schrijffout | null };

/**
 * Een pagina taken in de volgorde van De Lijst. Waarom de volgorde hier staat en `user_id` meegaat, staat bij
 * `fetchTaken()`.
 *
 * ⚠️ Sorteren op de ingebedde datum kan alleen zolang de relatie een-op-een is; daar zorgt de primaire sleutel
 *    `(todo_id, user_id)` voor. Zonder die sleutel weigert PostgREST het verzoek met PGRST118.
 */
export async function leesTaken(
  db: TaakveldenDb,
  userId: string,
  bereik: { readonly van: number; readonly tot: number },
) {
  return db
    .from('todo_items')
    .select(TAAKSELECT, { count: 'exact' })
    .eq('user_id', userId)
    .order('done_at', { ascending: true, nullsFirst: true })
    .order('todo_details(afhandeldatum)', { ascending: true, nullsFirst: false })
    .order('order_index', { ascending: true })
    .order('created_at', { ascending: true })
    .range(bereik.van, bereik.tot)
    .overrideTypes<TaakMetVelden[], { merge: false }>();
}

/**
 * Bewaart de afhandeldatum, of wist hem met `null`.
 *
 * ⚠️ **Eerst invoegen en bij 23505 bijwerken, en geen upsert.** Die vraagt een UPDATE-recht op elke kolom die hij
 *    meestuurt, ook op `todo_id` en `user_id`, en die liggen met opzet vast: 42501.
 *
 * ⚠️ De update vraagt de rij terug. RLS filtert een vreemde rij weg zonder foutcode, dus nul rijen is een fout.
 */
export async function schrijfAfhandeldatum(
  db: TaakveldenDb,
  sleutel: { readonly taakId: string; readonly userId: string },
  datum: string | null,
): Promise<Schrijfuitkomst> {
  const nieuw = await db
    .from('todo_details')
    .insert({ todo_id: sleutel.taakId, user_id: sleutel.userId, afhandeldatum: datum });
  if (!nieuw.error) return { ok: true };
  if (nieuw.error.code !== AL_AANWEZIG) return { ok: false, fout: nieuw.error };

  const bij = await db
    .from('todo_details')
    .update({ afhandeldatum: datum })
    .eq('todo_id', sleutel.taakId)
    .select('todo_id');
  return naBijwerken(bij);
}

/**
 * Bewaart de omschrijving. Deelt nooit: een nieuwe rij is prive, en een bijgewerkte houdt de stand die hij had.
 * Zelfde vorm als `schrijfAfhandeldatum()`, om dezelfde reden.
 *
 * ⚠️ **`gezien` is de deelstand die het scherm toonde, en de update eist hem** (QS8-908). Zet een ander toestel het
 *    delen aan terwijl dit scherm nog "niet gedeeld" toont, dan zou de nieuwe tekst zonder waarschuwing bij de groep
 *    staan. Nu raakt de update nul rijen.
 */
export async function schrijfOmschrijving(
  db: TaakveldenDb,
  sleutel: { readonly taakId: string; readonly userId: string },
  tekst: string,
  gezien: string | null,
): Promise<Schrijfuitkomst> {
  const nieuw = await db
    .from('todo_omschrijvingen')
    .insert({ todo_id: sleutel.taakId, user_id: sleutel.userId, tekst: tekst });
  if (!nieuw.error) return { ok: true };
  if (nieuw.error.code !== AL_AANWEZIG) return { ok: false, fout: nieuw.error };

  const basis = db.from('todo_omschrijvingen').update({ tekst: tekst }).eq('todo_id', sleutel.taakId);
  const bij = await (gezien === null ? basis.is('gedeeld_met', null) : basis.eq('gedeeld_met', gezien)).select('todo_id');
  if (bij.error?.code !== GEWEIGERD) return naBijwerken(bij);

  // ⚠️ De policy toetst de hele rij, dus een achtergebleven deling die niet meer mag, houdt ook de tekst tegen. Hij
  //    was toch al onleesbaar; hij gaat weg en de tekst wordt bewaard.
  const dicht = await db
    .from('todo_omschrijvingen')
    .update({ tekst: tekst, gedeeld_met: null })
    .eq('todo_id', sleutel.taakId)
    .select('todo_id');
  return naBijwerken(dicht);
}

/** De enige schrijver van `gedeeld_met`. De database weigert elke andere groep dan die van de taak (42501). */
export async function schrijfDeling(
  db: TaakveldenDb,
  taakId: string,
  groupId: string | null,
): Promise<Schrijfuitkomst> {
  const bij = await db
    .from('todo_omschrijvingen')
    .update({ gedeeld_met: groupId })
    .eq('todo_id', taakId)
    .select('todo_id');
  return naBijwerken(bij);
}

/** Wat een groep moet laten zien om te weten of een omschrijving erheen kan. */
export interface Deelgroep {
  readonly id: string;
  readonly organization_id: string | null;
  readonly automatisch: boolean;
  readonly ontdekbaar: boolean;
}

/**
 * De groepen waar geen omschrijving heen gaat — dezelfde vier vragen als de policy van 0383: een teamgroep, een
 * automatisch gevormde groep, een vindbare groep, en een groep die ooit vindbaar was (`group_events`).
 *
 * ⚠️ De database is de grendel; dit is alleen wat het scherm aanbiedt en belooft. `null` is *niet te zeggen*, en dan
 *    biedt het scherm niets aan.
 */
export async function leesGeslotenGroepen(
  db: TaakveldenDb,
  groepen: readonly Deelgroep[],
): Promise<readonly string[] | null> {
  const nu = groepen.filter((g) => g.organization_id !== null || g.automatisch || g.ontdekbaar).map((g) => g.id);
  const rest = groepen.map((g) => g.id).filter((id) => !nu.includes(id));
  if (rest.length === 0) return nu;

  const ooit = await db
    .from('group_events')
    .select('group_id')
    .eq('event_type', 'discoverable_changed')
    .in('group_id', rest)
    .limit(1000);
  if (ooit.error) return null;
  // Elke wissel schrijft een regel, dus een groep kan er meer dan een keer in staan.
  return [...new Set([...nu, ...(ooit.data ?? []).map((r) => (r as { group_id: string }).group_id)])];
}

/** Haalt de omschrijving weg. Nul rijen is goed: dan was er al geen. Staat onderaan, zie `verwijderTaak()`. */
export async function wisOmschrijving(db: TaakveldenDb, taakId: string): Promise<Schrijfuitkomst> {
  const weg = await db.from('todo_omschrijvingen').delete().eq('todo_id', taakId);
  return weg.error ? { ok: false, fout: weg.error } : { ok: true };
}

export function naBijwerken(bij: {
  readonly data: readonly unknown[] | null;
  readonly error: Schrijffout | null;
}): Schrijfuitkomst {
  if (bij.error) return { ok: false, fout: bij.error };
  return (bij.data ?? []).length === 0 ? { ok: false, fout: null } : { ok: true };
}
