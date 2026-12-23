/**
 * De poortfuncties van het klassement — QS8-666 (A57), weergavehints en geen grenzen: `zet_groepsklassement()` beslist.
 * Geen enkele import, zodat een RLS-toets ze kan laden.
 */

/** De velden van een groep die bepalen of er een klassement bij hoort. */
export interface KlassementGroep {
  readonly status: string;
  readonly automatisch: boolean;
  readonly klassement_aan: boolean;
  readonly organization_id: string | null;
  /** Is of was de groep vindbaar? Dan nooit een klassement (MC3, QS8-959). Ontbreekt bij een server van vóór 0367. */
  readonly ooit_vindbaar?: boolean;
  readonly ontdekbaar?: boolean;
  /** Staat alleen wie ja zei erin, vanaf zijn ja (0368)? Ontbreekt bij een server van vóór 0368: dan de oude regel. */
  readonly klassement_vanaf_ja?: boolean;
}

/** Telt dit klassement per lid vanaf zijn ja? Bij twijfel de oude regel: die belooft de lezer niets extra. */
export function leesVanafJa(groep: KlassementGroep | null): boolean {
  return groep?.klassement_vanaf_ja === true;
}

/** Kan deze groep nooit (meer) een klassement hebben omdat vreemden haar konden vinden? */
export function vindbaarZonderKlassement(groep: KlassementGroep): boolean {
  return groep.ooit_vindbaar === true || groep.ontdekbaar === true;
}

/**
 * Mag deze gebruiker de schakelaar zien? Een weergavehint, geen grens.
 *
 * ⚠️ **Dezelfde toetsen als de database:** een teamgroep, een automatisch gevormde groep, een
 *    gearchiveerde groep en een groep die vindbaar is of was (QS8-959) hebben geen schakelaar, ook niet voor een beheerder. De RPC weigert ze met een eigen
 *    reden; dit voorkomt dat het scherm een knop toont die gegarandeerd faalt.
 */
export function kanKlassementZetten(groep: KlassementGroep, beheerder: boolean): boolean {
  if (!beheerder) return false;
  if (typeof groep.organization_id === 'string') return false;
  if (groep.automatisch) return false;
  if (vindbaarZonderKlassement(groep)) return false;
  return groep.status !== 'archived';
}

/**
 * Staat in Groepsbeheer de zin dat er geen klassement kan, op de plek van de schakelaar? Alleen waar de schakelaar anders
 * wél gestaan had (MC3, QS8-959).
 */
export function toonVindbaarZin(groep: KlassementGroep, beheerder: boolean): boolean {
  return vindbaarZonderKlassement(groep) && kanKlassementZetten({ ...groep, ontdekbaar: false, ooit_vindbaar: false }, beheerder);
}

/**
 * Wat vervalt er als deze groep gearchiveerd en teruggehaald wordt (MC6, QS8-959)? Ieders antwoord op "mag de groep meer
 * zien" (0367), en daarmee de stand in een klassement dat vanaf het ja telt. Een klassement met de oude regel loopt door,
 * en een groep waar niemand een ja kan geven verliest niets: daar hoort de zin niet.
 */
export function vervaltBijArchiveren(groep: KlassementGroep): 'antwoord_en_stand' | 'antwoord' | null {
  if (typeof groep.organization_id === 'string' || groep.automatisch || groep.ooit_vindbaar !== false) return null;
  return leesVanafJa(groep) ? 'antwoord_en_stand' : 'antwoord';
}

/**
 * Staat elk lid in dit klassement, ook wie nee zegt (h10, MC7 van QS8-959)? Alleen waar het klassement al bestond en aan staat.
 */
export function iedereenInKlassement(groep: { klassement_aan: boolean; klassement_vanaf_ja?: boolean | undefined }): boolean {
  return groep.klassement_aan && groep.klassement_vanaf_ja !== true;
}

/**
 * Staat de kijker zelf niet in een lijst die hij wel ziet (MC4, QS8-959)? Bij een afgekapte lijst is dat niet te zeggen.
 */
export function kijkerOntbreekt(leden: readonly string[], volledig: boolean, mijnId: string): boolean {
  return volledig && mijnId !== '' && leden.length > 0 && !leden.includes(mijnId);
}

/**
 * Toont het scherm de uitnodigingskaart: alleen een beheerder, in een groep waar het
 * klassement kán maar uit staat.
 *
 * ⚠️ De poort is `klassement_aan === false` en niet "nul rijen uit de RPC": nul rijen
 *    is ook wat een storing of een niet-lid oplevert.
 */
export function toonKlassementUitnodiging(groep: KlassementGroep, beheerder: boolean): boolean {
  return kanKlassementZetten(groep, beheerder) && !groep.klassement_aan;
}

/**
 * Wat er op de plek van het klassement staat op het groepsscherm — QS8-666 (A57), deel 3b.
 *
 * ⚠️ **De uitkomst van de RPC wint van de vlag op de groep.** Een groep die rijen teruggeeft, toont zijn lijst, ook
 *    als de gelezen groep (iets) ouder is en `klassement_aan` nog `false` zegt. Het scherm kent de regel van A57
 *    niet; `groep_klassement()` is de poort en dit toont wat zij geeft. De uitnodigingskaart komt pas aan bod als
 *    er niets te tonen is, en is een weergavehint voor een beheerder: `zet_groepsklassement()` beslist.
 *
 * ⚠️ **`'lijst'` is waar dan en alleen dan als er rijen zijn**, dezelfde voorwaarde als waarmee `GroepsklassementKaart` (`app/groep/[id].tsx`) zelf
 *    beslist of hij iets tekent. De rij "Op deze pagina" noemt het klassement dus precies als de kaart er staat.
 */
export type KlassementUitkomstVorm =
  | { readonly staat: 'ok'; readonly pagina: { readonly rijen: readonly unknown[] } }
  | { readonly staat: 'fout' };

export type KlassementPlek = 'lijst' | 'fout' | 'uitnodiging' | 'niemand' | 'niets';

/**
 * ⚠️ `weggeklikt` (QS8-784) is de eigen rij in `klassement_uitnodiging_weg`. Hij verbergt alleen de uitnodiging: een
 *    lijst of een fout gaat altijd voor. Verplicht en zonder standaardwaarde, zodat een aanroeper hem niet vergeet.
 */
export function klassementPlek(
  uitkomst: KlassementUitkomstVorm,
  groep: KlassementGroep | null,
  beheerder: boolean,
  weggeklikt: boolean,
): KlassementPlek {
  if (uitkomst.staat === 'ok' && uitkomst.pagina.rijen.length > 0) return 'lijst';
  if (uitkomst.staat === 'fout') return 'fout';
  // Aan, maar er staat nog niemand in: sinds 0368 begint een klassement leeg tot iemand ja zegt.
  if (groep?.klassement_aan === true && groep.klassement_vanaf_ja === true) return 'niemand';
  if (weggeklikt) return 'niets';
  if (groep !== null && toonKlassementUitnodiging(groep, beheerder)) return 'uitnodiging';
  return 'niets';
}
