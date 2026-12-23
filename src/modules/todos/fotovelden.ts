import { AL_AANWEZIG, naBijwerken, type Schrijfuitkomst, type TaakveldenDb } from './taakvelden';

/**
 * De verzoeken rond een foto in To-do en de spelden erop — QS8-901, migratie 0368.
 *
 * ⚠️ Zelfde vorm en zelfde typebrug als `taakvelden.ts` (de tabel staat nog niet in `database.types.ts`): alleen type-imports naar buiten, zodat
 *    `tests/rls/todofoto.test.ts` precies deze verzoeken onder een echte JWT afspeelt, en de namen letterlijk in elke
 *    keten voor `kolomrechten:controle`.
 */

/** De plek van een speld, als fractie van 0 tot 1 van links en van boven. */
export interface Plek {
  readonly x: number;
  readonly y: number;
}

export interface Fotorij {
  readonly id: string;
  readonly pad: string;
}

/** Een speld zoals de database hem teruggeeft. */
export interface Speldrij {
  readonly todo_id: string;
  readonly speld_x: number;
  readonly speld_y: number;
  readonly todo_items: { readonly body: string; readonly done_at: string | null };
}

/** ⚠️ Ruim boven het plafond in 0368; de grens staat er zodat het verzoek nooit ongepagineerd is. */
const FOTOS_MAX = 50;

/** Hoeveel spelden een foto toont. Daarboven is een foto niet meer te lezen; het scherm zegt het erbij. */
export const SPELDEN_MAX = 100;

export async function leesFotos(db: TaakveldenDb, userId: string) {
  return db
    .from('todo_fotos')
    .select('id, pad')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(FOTOS_MAX)
    .overrideTypes<Fotorij[], { merge: false }>();
}

/** ⚠️ Het bestand staat er al; de insert-policy weigert een pad zonder bestand (42501). */
export async function schrijfFoto(db: TaakveldenDb, userId: string, pad: string) {
  return db
    .from('todo_fotos')
    .insert({ user_id: userId, pad: pad })
    .select('id, pad')
    .single()
    .overrideTypes<Fotorij, { merge: false }>();
}

/** De spelden van een foto, in de volgorde waarin ze gezet zijn: dat is ook hun nummer. */
export async function leesSpelden(db: TaakveldenDb, fotoId: string) {
  return db
    .from('todo_details')
    .select('todo_id, speld_x, speld_y, todo_items(body, done_at)')
    .eq('foto_id', fotoId)
    .order('geprikt_op', { ascending: true })
    .order('todo_id', { ascending: true })
    .limit(SPELDEN_MAX)
    .overrideTypes<Speldrij[], { merge: false }>();
}

/**
 * Zet een taak op een foto, of verzet hem. Eerst invoegen en bij 23505 bijwerken; waarom staat bij
 * `schrijfAfhandeldatum()`.
 */
export async function schrijfSpeld(
  db: TaakveldenDb,
  sleutel: { readonly taakId: string; readonly userId: string },
  speld: Plek & { readonly fotoId: string },
): Promise<Schrijfuitkomst> {
  const nieuw = await db.from('todo_details').insert({
    todo_id: sleutel.taakId,
    user_id: sleutel.userId,
    foto_id: speld.fotoId,
    speld_x: speld.x,
    speld_y: speld.y,
  });
  if (!nieuw.error) return { ok: true };
  if (nieuw.error.code !== AL_AANWEZIG) return { ok: false, fout: nieuw.error };

  const bij = await db
    .from('todo_details')
    .update({ foto_id: speld.fotoId, speld_x: speld.x, speld_y: speld.y })
    .eq('todo_id', sleutel.taakId)
    .select('todo_id');
  return naBijwerken(bij);
}

/** Haalt de speld van de foto; de taak blijft. De trigger in 0368 wist de plek mee. */
export async function wisSpeld(db: TaakveldenDb, taakId: string): Promise<Schrijfuitkomst> {
  const bij = await db
    .from('todo_details')
    .update({ foto_id: null })
    .eq('todo_id', taakId)
    .select('todo_id');
  return naBijwerken(bij);
}

/** Haalt de foto weg. De spelden erop verdwijnen en de taken blijven (`on delete set null` in 0368). */
export async function wisFoto(db: TaakveldenDb, fotoId: string): Promise<Schrijfuitkomst> {
  const weg = await db.from('todo_fotos').delete().eq('id', fotoId).select('id');
  return naBijwerken(weg);
}
