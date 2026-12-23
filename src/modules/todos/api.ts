import type { Tables } from '../../lib/database.types';
import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { invoerfout, type Pagina, type Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';
import { now } from '../../shared/time';

import {
  KOLOMMEN,
  leesTaken,
  schrijfAfhandeldatum,
  schrijfDeling,
  schrijfOmschrijving,
  wisOmschrijving,
  type Schrijfuitkomst,
  type TaakMetVelden,
  type TaakveldenDb,
  leesGeslotenGroepen,
  type Deelgroep,
} from './taakvelden';
import {
  VOLGORDE_MAX,
  afhandeldatumSchema,
  omschrijvingSchema,
  taakInvoerSchema,
  taakPatchSchema,
  type TaakInvoer,
} from './todo-schemas';

/**
 * De datalaag van De Lijst — QS8-380, tabel uit migratie 0246.
 *
 * ⚠️ **Een taak telt nooit mee.** Geen punten, geen reeks, geen goedkeuring,
 *    geen invloed op een doel. Dat is dezelfde grens die domeinregel 9 voor De
 *    Dagzet trekt, en om dezelfde reden: de week blijft de enige eenheid die
 *    telt. Er staat hier dus met opzet geen enkele aanroep naar `points_ledger`,
 *    `user_streaks` of `completion_approvals`.
 *
 * ⚠️ **Schrijven is eigenaar-only; lezen niet meer sinds 0248.** De policies zijn
 *    de grens. Het `eq('user_id', …)` bij het lezen houdt de gedeelde taken van
 *    een ander uit je eigen lijst — zie de aantekening bij `fetchTaken()`.
 */

/** De taak zelf, zoals een schrijfactie hem teruggeeft. */
export type Taakrij = Pick<
  Tables<'todo_items'>,
  'id' | 'body' | 'done_at' | 'order_index' | 'created_at' | 'visibility' | 'shared_group_id'
>;

/** Een taak uit De Lijst, met wat er sinds QS8-906 bij hoort. */
export type Taak = Taakrij & {
  /** ISO-datum. Alleen de eigenaar leest hem, ook bij een gedeelde taak. */
  readonly afhandeldatum: string | null;
  readonly omschrijving: string | null;
  /** De groep die de omschrijving leest, of `null`. Staat los van `shared_group_id`. */
  readonly omschrijving_gedeeld_met: string | null;
  /** De foto waar deze taak op geprikt is, of `null`. Alleen van de eigenaar (QS8-901). */
  readonly foto_id: string | null;
};

/**
 * ⚠️ Gepagineerd, altijd — CLAUDE.md schaalbaarheidsregel 10. Een to-do lijst
 *    lijkt kort tot iemand er driehonderd in zet, en dan is de dag dat je het
 *    merkt de dag dat het scherm vastloopt.
 */
export const TAKEN_PER_PAGINA = 20;

/** Zie de typebrug in `taakvelden.ts`. */
function db(): TaakveldenDb {
  return supabase() as unknown as TaakveldenDb;
}

function naarTaak({ todo_details, todo_omschrijvingen, ...rij }: TaakMetVelden): Taak {
  return {
    ...rij,
    afhandeldatum: todo_details?.afhandeldatum ?? null,
    omschrijving: todo_omschrijvingen?.tekst ?? null,
    omschrijving_gedeeld_met: todo_omschrijvingen?.gedeeld_met ?? null,
    foto_id: todo_details?.foto_id ?? null,
  };
}

/**
 * Eén pagina van je eigen lijst: open taken eerst, afgevinkte eronder.
 *
 * ⚠️⚠️ **De volgorde staat op de server en niet in het scherm, en dat is geen
 *    smaak maar een eis van paginering.** Zou het scherm de pagina groeperen,
 *    dan staat een open taak van pagina 2 onder een afgevinkte van pagina 1 —
 *    de groepering klopt dan per pagina en niet voor de lijst.
 *
 * ⚠️ `done_at` nulls first is de eerste sleutel: `null` betekent "nog te doen".
 *    Daarna de afhandeldatum, met de taken zonder datum achteraan (QS8-906).
 *    Daarna de volgorde die de gebruiker zelf zet, en `created_at` als
 *    tiebreak — zonder die laatste sleutel is de volgorde van twee taken met
 *    hetzelfde `order_index` niet vastgelegd, en dan springt de lijst tussen
 *    twee ronden.
 *
 * ⚠️⚠️ **`eq('user_id', …)` is dragend, en tot 0248 stond hier het tegendeel.**
 *    De oude aantekening zei *"er voor de index en niet voor de autorisatie —
 *    wie hem ooit weghaalt, verandert de snelheid en niet de grens."* Dat klopte
 *    zolang `todo_items` eigenaar-only was; sinds De Lijst deelbaar is, geeft
 *    `todo_items_select` je óók de gedeelde taken van je groepsgenoten.
 *
 * 📏 Gemeten als Bob, zonder deze filter: `ALICE deelt dit | bob eigen taak`.
 *    Weghalen zet dus andermans taken tússen je eigen taken, telt ze mee in
 *    `count: 'exact'` — waarmee de paginering scheefloopt — en laat
 *    `verzetTaak()` op een buurtaak van een ánder mikken.
 *
 * ⚠️ De grens die `todo_items_select` trekt is een **ándere** dan deze: die zegt
 *    *wat je mag lezen* (je eigen rijen plus de gedeelde rijen van je
 *    groepsgenoten), deze zegt *wat op jouw lijst hoort*. De policy kan die
 *    tweede niet trekken — hij weet niet welk scherm het vraagt. `todo_items_
 *    volgorde_idx` bedient hem daarnaast nog steeds; dat was en blijft waar.
 *
 *    Onder test: 'haalt precies de taken van de opgegeven gebruiker op'.
 *    Gevonden door de security-ronde op QS8-381, en het is de klasse van
 *    onwrikbare regel 18 vraag 4 met de wereld eronder verschoven in plaats van
 *    de code: een aantekening die een grendel *ontkracht* is gevaarlijker dan
 *    geen aantekening, want zij is precies wat iemand overtuigt hem weg te halen.
 */
export async function fetchTaken(
  userId: string,
  opties: { readonly pagina?: number } = {},
): Promise<Pagina<Taak>> {
  const pagina = opties.pagina ?? 0;
  const van = pagina * TAKEN_PER_PAGINA;

  const { data, error, count } = await leesTaken(db(), userId, {
    van,
    tot: van + TAKEN_PER_PAGINA - 1,
  });

  if (error) {
    reportError(error, 'todos.list', { user_id: userId });
    throw new Error(t('lijst.laden_mislukt'));
  }

  const rijen = (data ?? []).map(naarTaak);
  const totaal = count ?? rijen.length;

  return { rijen, totaal, meer: van + rijen.length < totaal };
}

/**
 * Voegt een taak toe, onderaan.
 *
 * ⚠️ **`order_index` wordt hier bepaald en niet door het formulier**, net als bij
 *    `maakMijlpaal()`. Een client die zelf een nummer verzint, botst met wat er
 *    al staat — en de volgorde is dan van wie het laatst schreef.
 *
 * ⚠️ **Geen unieke index op `(user_id, order_index)`, en dat is met opzet.** Twee
 *    toestellen die tegelijk toevoegen, rekenen allebei hetzelfde nummer uit;
 *    met een unieke index zou de tweede omvallen op iets waar de gebruiker niets
 *    aan kan doen. Nu delen ze een nummer en beslist `created_at` de volgorde.
 *    `verzetTaak()` hieronder kan zo'n paar niet uit elkaar halen, en die zegt
 *    dat ook.
 */
export async function maakTaak(userId: string, invoer: TaakInvoer): Promise<Resultaat<Taakrij>> {
  const gevalideerd = taakInvoerSchema.safeParse(invoer);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('lijst.invoer')) };
  }

  const { data: laatste, error: leesFout } = await supabase()
    .from('todo_items')
    .select('order_index')
    .eq('user_id', userId)
    .order('order_index', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (leesFout) {
    reportError(leesFout, 'todos.next', { user_id: userId });
    return { ok: false, melding: t('lijst.toevoegen_mislukt') };
  }

  // ⚠️ Geklemd op de CHECK `todo_items_order_bereik`. Zonder deze regel weigert
  //    de database de taak van iemand die precies op de grens staat, met een
  //    23514 waar hij niets aan kan doen. Hij komt dan bovenaan te staan in
  //    plaats van onderaan, en dat is de zachtere fout van de twee.
  const volgende = Math.min((laatste?.order_index ?? -1) + 1, VOLGORDE_MAX);

  const { data, error } = await supabase()
    .from('todo_items')
    .insert({ user_id: userId, body: gevalideerd.data.body, order_index: volgende })
    .select(KOLOMMEN)
    .single();

  if (error) {
    reportError(error, 'todos.create', { user_id: userId });
    return { ok: false, melding: t('lijst.toevoegen_mislukt') };
  }

  return { ok: true, waarde: data };
}

/**
 * Vinkt af of vinkt uit.
 *
 * ⚠️ **Afvinken haalt de regel niet weg.** Een afgevinkte taak zakt naar onderen
 *    en blijft staan; weggooien is een aparte handeling met een eigen
 *    bevestiging. Dat is ook wat QS8-381 nodig heeft.
 *
 * ⚠️ **De tijd komt uit `shared/time` en niet uit een kale `new Date()`** —
 *    correctheidsregel 7, en de lint-regel dwingt hem af. `now()` is bovendien
 *    te bevriezen, dus een test die op deze waarde let, hangt niet aan de klok
 *    van de machine.
 *
 * ⚠️ **En hij komt van het tóestel en niet van de server, en dat mag hier**: aan
 *    `done_at` hangt geen cyclus, geen punt en geen reeks. Zou er ooit iets aan
 *    gaan hangen, dan hoort dit een RPC te worden met `now()` van de database —
 *    want dan is een verzette systeemklok een scoregat.
 */
export async function zetAfgevinkt(id: string, af: boolean): Promise<Resultaat<Taakrij>> {
  // ⚠️ **Geen `{ done_at }`-verkorting, en dat is geen stijl.**
  //    `scripts/kolomrechten-controle.mjs` leest de kolomnamen uit deze aanroep
  //    om ze naast de kolomgrant te leggen, en een verkorte sleutel is voor die
  //    lezer geen objectliteraal — dan zwijgt de controle over dit hele paar.
  const wanneer = af ? now().toISOString() : null;

  const gevalideerd = taakPatchSchema.safeParse({ done_at: wanneer });
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('lijst.invoer')) };
  }

  const { data, error } = await supabase()
    .from('todo_items')
    .update({ done_at: wanneer })
    .eq('id', id)
    .select(KOLOMMEN)
    .maybeSingle();

  return naSchrijf(data, error, 'todos.check');
}

/**
 * Werkt de tekst van een taak bij — QS8-386.
 *
 * ⚠️ **Waarom dit er is en de grant niet is ingetrokken.** `0246` gaf de
 *    eigenaar het recht zijn eigen taaktekst bij te werken, en QS8-380 gebruikte
 *    dat niet: de rij stond in `GEEN_SCHRIJFPAD` van
 *    `scripts/kolomrechten-controle.mjs` met dit issue als bestemming. Een lijst
 *    waarin je een typefout niet kunt herstellen, is een lijst waar je een regel
 *    voor weggooit en opnieuw typt — en dan is verwijderen de reparatieknop.
 *    Gebouwd dus, en niet ingetrokken; de afweging staat in
 *    `docs/decisions/2026-09-10-een-typefout-hoort-geen-verwijderknop-te-vragen.md`.
 *
 * ⚠️ **De patch is een objectliteraal**, om dezelfde reden als bij
 *    `zetVolgorde()`: `kolomrechten:controle` leest de kolomnamen uit deze
 *    aanroep om ze naast de kolomgrant te leggen. Wordt dit een opgebouwd
 *    object, dan zwijgt de controle over álle kolommen van dit paar — en dan is
 *    de grendel weg die dit issue juist heeft opgeleverd.
 *
 * ⚠️ **De grens komt uit `taakPatchSchema` en telt in codepunten** (`telTekens`),
 *    want dat is wat `char_length(btrim(body))` in `0246` telt. Zod's `.max()`
 *    telde onder 4.4.3 UTF-16-eenheden en zou een taak van 300 emoji weigeren
 *    die de database doorlaat; sinds 4.6 telt hij codepunten (QS8-673), maar
 *    `telTekens()` volgt de database en niet de dependency. QS8-118.
 */
export async function zetTekst(id: string, tekst: string): Promise<Resultaat<Taakrij>> {
  const gevalideerd = taakPatchSchema.safeParse({ body: tekst });
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('lijst.invoer')) };
  }

  // ⚠️ De getrimde tekst uit het schema en niet de rauwe invoer: `taakTekst`
  //    doet `.trim()` vóór het tellen, dus wat gemeten is en wat opgeslagen
  //    wordt, moeten dezelfde string zijn. Anders keurt de client een taak van
  //    501 tekens met een spatie erachter goed en weigert de CHECK hem.
  // ⚠️⚠️ **Hier stond een terugval naar `tekst.trim()`, en die is weg** —
  //    gevonden in de security-review op QS8-507. `taakPatchSchema` is
  //    `.partial()`, dus `body` is in het **type** optioneel; deze functie stuurt
  //    hem altijd mee, dus in de **praktijk** was die terugval onbereikbaar.
  //
  //    Maar hij stond er als een pad dat rauwe invoer naar een gegrendelde kolom
  //    schrijft, en wie `body` ooit werkelijk optioneel maakt activeert hem
  //    zonder dat er iets rood wordt. Hard falen is hier de goedkoopste vorm: het
  //    kan niet gebeuren, en gebeurt het tóch, dan is het een storing en geen
  //    stille ongestreken schrijfactie naar `todo_items.body`.
  const schoon = gevalideerd.data.body;
  if (schoon === undefined) return { ok: false, melding: t('lijst.invoer') };

  const { data, error } = await supabase()
    .from('todo_items')
    .update({ body: schoon })
    .eq('id', id)
    .select(KOLOMMEN)
    .maybeSingle();

  return naSchrijf(data, error, 'todos.rename');
}

/**
 * Wisselt de plek van twee taken.
 *
 * ⚠️ **Twee losse PATCH-verzoeken, en dat mag hier.** Bij `milestones` moest dit
 *    een RPC worden omdat `(goal_id, order_index)` een unieke index draagt en
 *    PostgREST elk verzoek in zijn eigen transactie draait — halverwege stuklopen
 *    laat daar een halfverschoven lijst achter. `todo_items` heeft die index
 *    niet, dus het ergste dat hier kan gebeuren is dat twee taken even hetzelfde
 *    nummer dragen en `created_at` de volgorde bepaalt.
 *
 * ⚠️ **Dragen ze al hetzelfde nummer, dan doet wisselen niets**, en dat zegt deze
 *    functie met zoveel woorden in plaats van stil te slagen. Dat gebeurt alleen
 *    als twee toestellen tegelijk een taak toevoegden — zie `maakTaak()`.
 */
export async function verzetTaak(deze: Taakrij, die: Taakrij): Promise<Resultaat<true>> {
  if (deze.order_index === die.order_index) {
    return { ok: false, melding: t('lijst.verzetten_gelijk') };
  }

  const eerste = await zetVolgorde(deze.id, die.order_index);
  if (!eerste.ok) return eerste;

  const tweede = await zetVolgorde(die.id, deze.order_index);
  if (!tweede.ok) return tweede;

  return { ok: true, waarde: true };
}

/**
 * Zet één taak op een plek in de lijst.
 *
 * ⚠️ **De patch staat hier als objectliteraal en niet achter een opgebouwd
 *    object, en dat is geen stijl.** `scripts/kolomrechten-controle.mjs` leest
 *    de kolommen uit de aanroep om ze naast de kolomgrant te leggen; een object
 *    dat elders wordt samengesteld is voor die lezer onleesbaar, en dan zwijgt
 *    de controle over álle kolommen van dit paar. 📏 Dat is gemeten: de eerste
 *    versie bouwde de patch met voorwaardelijke spreads, en de controle meldde
 *    `body`, `done_at` en `order_index` alle drie als grant zonder gebruiker.
 */
async function zetVolgorde(id: string, plek: number): Promise<Resultaat<Taakrij>> {
  const gevalideerd = taakPatchSchema.safeParse({ order_index: plek });
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('lijst.invoer')) };
  }

  const { data, error } = await supabase()
    .from('todo_items')
    .update({ order_index: plek })
    .eq('id', id)
    .select(KOLOMMEN)
    .maybeSingle();

  return naSchrijf(data, error, 'todos.move');
}

/**
 * De gedeelde afhandeling van een PATCH op één taak.
 *
 * ⚠️ **Nul rijen is hier een fout en geen stilte.** RLS filtert een taak van
 *    iemand anders weg zónder foutcode, dus een PATCH die niets raakte geeft
 *    `data === null` en `error === null`. Zou dit als succes tellen, dan meldt
 *    het scherm "opgeslagen" bij een wijziging die nergens landde — precies de
 *    stille terugzetting van QS8-314.
 */
function naSchrijf(
  data: Taakrij | null,
  error: { readonly code?: string } | null,
  bron: string,
): Resultaat<Taakrij> {
  if (error) {
    reportError(error, bron);
    return { ok: false, melding: t('lijst.opslaan_mislukt') };
  }

  if (data === null) {
    return { ok: false, melding: t('lijst.bestaat_niet') };
  }

  return { ok: true, waarde: data };
}

/**
 * Deelt één taak met één groep, of zet hem terug op prive — QS8-381, 0248.
 *
 * ⚠️ **Een RPC en geen PATCH, en dat is de kern van dit issue.** `visibility` en
 *    `shared_group_id` staan in geen enkele kolomgrant en `pin_taak()` weigert ze
 *    bovendien; `zet_taakzichtbaarheid()` is het enige pad. Een deelknop die een
 *    kolom schrijft, is geen deelknop maar een lek dat er goed uitziet — de les
 *    van EPIC 5 die in CLAUDE.md bij domeinregel 7 staat.
 *
 * ⚠️ **`groupId` is `null` om terug te zetten**, en dat is geen randgeval maar
 *    het halve doel. 📏 Bij `daily_moves` trok 0197 UPDATE en DELETE in, en
 *    sindsdien is de zichtbaarheid van een Dagzet onveranderlijk: een lijst die
 *    je openbaar maakt en nooit meer prive kunt zetten, is geen keuze maar een val.
 */
export async function deelTaak(id: string, groupId: string | null): Promise<Resultaat<true>> {
  const { data, error } = await supabase().rpc('zet_taakzichtbaarheid', {
    p_taak: id,
    p_group_id: groupId,
  });

  if (error) {
    reportError(error, 'todos.share');
    return { ok: false, melding: t('lijst.delen_mislukt') };
  }

  const uit = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uit.ok !== true) {
    return { ok: false, melding: deelmelding(uit.reason) };
  }

  return { ok: true, waarde: true };
}

/**
 * De reden uit de RPC als zin.
 *
 * ⚠️ **Elke reden krijgt zijn eigen tekst en niet één terugval**, want de twee
 *    die een gebruiker kan raken zeggen iets anders: de taak bestaat niet meer,
 *    of je bent geen lid meer van die groep. Een enkele melding zou hem laten
 *    zoeken naar de verkeerde oorzaak.
 */
function deelmelding(reden: string | undefined): string {
  if (reden === 'not_found') return t('lijst.bestaat_niet');
  if (reden === 'geen_groepsgenoot') return t('lijst.geen_groepsgenoot');
  if (reden === 'teamgroep') return t('lijst.niet_in_teamgroep');
  return t('lijst.delen_mislukt');
}

/**
 * Zet de afhandeldatum van een taak, of haalt hem weg met `null` — QS8-906.
 *
 * ⚠️ Een datum in het verleden mag. De groep ziet hem nooit (besluit V1).
 */
export async function zetDetails(
  userId: string,
  taakId: string,
  afhandeldatum: string | null,
): Promise<Resultaat<true>> {
  const gevalideerd = afhandeldatumSchema.safeParse(afhandeldatum);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('lijst.invoer')) };
  }
  const uit = await schrijfAfhandeldatum(db(), { taakId, userId }, gevalideerd.data);
  return naVeld(uit, 'todos.details', veldmelding(uit));
}

/**
 * Bewaart de omschrijving van een taak; een lege tekst haalt hem weg — QS8-906.
 *
 * ⚠️ **Bewaren deelt niet, maar wat al gedeeld is, blijft gedeeld.** Een nieuwe
 *    omschrijving is prive. Wie een gedeelde omschrijving aanpast, laat de groep
 *    de nieuwe tekst lezen; wie hem leegmaakt en later opnieuw schrijft, deelt
 *    hem niet meer.
 */
export async function zetOmschrijving(
  userId: string,
  taakId: string,
  tekst: string,
  gezien: string | null,
): Promise<Resultaat<true>> {
  const gevalideerd = omschrijvingSchema.safeParse(tekst);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('lijst.invoer')) };
  }
  const schoon = gevalideerd.data;
  const uit =
    schoon === ''
      ? await wisOmschrijving(db(), taakId)
      : await schrijfOmschrijving(db(), { taakId, userId }, schoon, gezien);
  // Nul rijen bij een bestaande rij: de deelstand is elders veranderd. Zie `schrijfOmschrijving()`.
  if (!uit.ok && uit.fout === null) return { ok: false, melding: t('lijst.elders_gewijzigd') };
  return naVeld(uit, 'todos.description', veldmelding(uit));
}

/**
 * Deelt de omschrijving met de groep waar de taak al mee gedeeld is, of haalt
 * die deling weg met `null` — QS8-906, besluit V2.
 *
 * ⚠️ **De aanroeper geeft de groep die het scherm noemde, en geen `true`.** Is de
 *    taak intussen op een ander toestel met een andere groep gedeeld, dan weigert
 *    de database. Met een `true` zou de omschrijving opengaan voor een groep die
 *    de gebruiker niet gezien heeft.
 */
export async function deelOmschrijving(
  taakId: string,
  groupId: string | null,
): Promise<Resultaat<true>> {
  const uit = await schrijfDeling(db(), taakId, groupId);
  return naVeld(uit, 'todos.shareDescription', t('lijst.omschrijving_delen_mislukt'));
}

/** De groepen waar geen omschrijving heen gaat, of `null` als dat niet te lezen is. Zie `leesGeslotenGroepen()`. */
export async function fetchGeslotenGroepen(groepen: readonly Deelgroep[]): Promise<readonly string[] | null> {
  return leesGeslotenGroepen(db(), groepen);
}

/**
 * `42501` komt van de insert-policy en `23503` van de foreign key: de taak
 * bestaat niet (meer), of is niet van jou.
 */
function veldmelding(uit: Schrijfuitkomst): string {
  const code = uit.ok ? undefined : uit.fout?.code;
  return code === '42501' || code === '23503'
    ? t('lijst.bestaat_niet')
    : t('lijst.opslaan_mislukt');
}

/** ⚠️ Nul rijen (`fout === null`) is een fout en geen stilte — zie `naSchrijf()`. */
function naVeld(uit: Schrijfuitkomst, bron: string, melding: string): Resultaat<true> {
  if (uit.ok) return { ok: true, waarde: true };
  if (uit.fout === null) return { ok: false, melding: t('lijst.bestaat_niet') };
  reportError(uit.fout, bron);
  return { ok: false, melding };
}

/**
 * Verwijdert een taak. Onomkeerbaar; het scherm vraagt eerst.
 *
 * ⚠️ **Deze functie staat onderaan en dat is geen willekeur.**
 *    `scripts/kolomrechten-controle.mjs` leest een keten vanaf de tabelnaam tot
 *    aan de volgende, en een `.delete()` heeft geen kolommen om te lezen. Stond
 *    deze functie tussen twee schrijvers in, dan pakte die lezer de
 *    schrijfaanroep van de vólgende functie op en meldde "geen objectliteraal": een
 *    ongemeten paar, en ongemeten is in dit project niet groen. 📏 Precies dat
 *    gebeurde, en het is de reden dat deze regel hier staat in plaats van een
 *    rij in `NIET_TE_LEZEN` — een uitzondering die je met een verhuizing kunt
 *    vermijden, hoort geen uitzondering te worden.
 */
export async function verwijderTaak(id: string): Promise<Resultaat<true>> {
  const { error } = await supabase().from('todo_items').delete().eq('id', id);

  if (error) {
    reportError(error, 'todos.delete');
    return { ok: false, melding: t('lijst.verwijderen_mislukt') };
  }

  return { ok: true, waarde: true };
}
