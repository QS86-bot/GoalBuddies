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
    .eq('visibility', 'group')
    .eq('shared_group_id', groupId)
    .order('done_at', { ascending: false, nullsFirst: true })
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .range(bereik.van, bereik.tot)
    .overrideTypes<GroepstaakRuw[], { merge: false }>();
}
