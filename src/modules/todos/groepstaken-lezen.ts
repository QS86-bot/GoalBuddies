import type { TaakveldenDb } from './taakvelden';

/**
 * Het verzoek achter de gedeelde to-do's van een groep — QS8-1013.
 *
 * ⚠️ **Alleen type-imports**, zodat `tests/rls/groepstaken.test.ts` precies dit verzoek onder een echte JWT afspeelt.
 *
 * ⚠️ **RLS beslist wat er terugkomt; dit filter kiest alleen de groep.** Zonder `shared_group_id` komen de eigen taken
 *    en die van andere groepen mee.
 *
 * ⚠️ **De datum staat er met opzet niet in** (besluit V1 op QS8-900): `todo_details` is alleen voor de eigenaar, en de
 *    eigenaar zou hem hier voor zijn eigen taak wel zien staan, alsof de groep hem ook leest.
 */
export const GROEPSTAAKSELECT =
  'id, user_id, body, done_at, profiles(display_name), todo_omschrijvingen(tekst, gedeeld_met)';

/** Een rij zoals `GROEPSTAAKSELECT` hem teruggeeft. */
export interface GroepstaakRuw {
  readonly id: string;
  readonly user_id: string;
  readonly body: string;
  readonly done_at: string | null;
  readonly profiles: { readonly display_name: string | null } | null;
  readonly todo_omschrijvingen: { readonly tekst: string; readonly gedeeld_met: string | null } | null;
}

/** Open taken eerst en daarna wat klaar is; binnen elk deel het nieuwste bovenaan. `id` maakt de volgorde vast. */
export async function leesGroepstaken(
  db: TaakveldenDb,
  groupId: string,
  bereik: { readonly van: number; readonly tot: number },
) {
  return db
    .from('todo_items')
    .select(GROEPSTAAKSELECT)
    .eq('shared_group_id', groupId)
    .order('done_at', { ascending: false, nullsFirst: true })
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .range(bereik.van, bereik.tot)
    .overrideTypes<GroepstaakRuw[], { merge: false }>();
}

/**
 * Of een omschrijving in deze groep leesbaar kan zijn: geen teamgroep, geen automatisch gevormde groep, en niet
 * vindbaar of ooit vindbaar geweest. Dezelfde vraag als de policy `todo_omschrijvingen_select` (0383).
 *
 * ⚠️ **Dit is geen grendel, die staat in de database.** Het is er voor de eigenaar: hij leest zijn eigen omschrijving
 *    altijd, ook als de policy hem voor de groep gesloten heeft. Zonder dit antwoord ziet hij hem op de groepspagina
 *    staan en denkt hij dat de groep hem leest.
 *
 * ⚠️ Een groep die niet leesbaar is, is niet deelbaar.
 */
export async function leesOmschrijvingDeelbaar(db: TaakveldenDb, groupId: string) {
  const { data, error } = await db
    .from('groups')
    .select('organization_id, automatisch, ontdekbaar, group_events(id)')
    .eq('id', groupId)
    .eq('group_events.event_type', 'discoverable_changed')
    .limit(1, { referencedTable: 'group_events' })
    .maybeSingle()
    .overrideTypes<GroepRuw, { merge: false }>();
  if (error) return { deelbaar: false, fout: error };
  const deelbaar =
    data !== null &&
    data.organization_id === null &&
    !data.automatisch &&
    !data.ontdekbaar &&
    data.group_events.length === 0;
  return { deelbaar, fout: null };
}

interface GroepRuw {
  readonly organization_id: string | null;
  readonly automatisch: boolean;
  readonly ontdekbaar: boolean;
  readonly group_events: readonly { readonly id: string }[];
}
