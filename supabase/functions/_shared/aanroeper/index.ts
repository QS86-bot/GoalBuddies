// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/shared/aanroeper, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

/**
 * Wie mag een geplande Edge Function aanroepen — QS8-835.
 *
 * ⚠️⚠️ **Twee wegen naar binnen, en de tweede is smal met opzet.**
 *    1. Een JWT met de rol `service_role`. Zo roept de GitHub-workflow de jobs
 *       aan (het reservenet, elke zes uur). Het platform heeft de handtekening
 *       al gecontroleerd (`verify_jwt`), dus de rol lezen is genoeg.
 *    2. Het **cron-geheim** in de header `x-cron-geheim`. Zo roept `pg_cron` via
 *       `pg_net` de jobs aan, elk uur. Het geheim staat in Vault en als
 *       Edge-secret `CRON_SECRET`, en het is **niet** de service-role-key.
 *
 *    Het bezwaar van 19-08-2026 tegen `pg_cron` was dat de service-role-key dan
 *    in de database komt te staan (CLAUDE.md beveiligingsregel 4). Dat lost dit
 *    op, en het negeert het niet: wie het cron-geheim uit de database haalt, kan
 *    alleen een job starten die idempotent is. Lezen of schrijven buiten wat die
 *    job zelf doet, kan hij niet; de functie werkt met haar eigen sleutel uit de
 *    omgeving. Besluit van Quinten, 06-12-2026 (optie B2). Uitleg in
 *    `docs/decisions/2026-12-06-de-uurjobs-lopen-op-pg-cron-met-een-eigen-geheim.md`.
 *
 * ⚠️ **`verify_jwt` blijft aan.** `pg_net` stuurt de anon-key als Bearer mee:
 *    die is openbaar, maar het is wel een geldig JWT, dus het platform laat het
 *    verzoek door tot hier. Het geheim is wat de deur opent, niet de JWT.
 *
 * ⚠️ **Een cron-aanroep valt nooit terug op de Bearer.** De oude vorm
 *    `SUPABASE_SERVICE_ROLE_KEY ?? <Bearer>` was veilig zolang de Bearer altijd
 *    een service-role-JWT was. Bij een cron-aanroep is de Bearer de anon-key: de
 *    job zou dan stil als `anon` draaien en overal op RLS stuklopen. Zonder
 *    sleutel in de omgeving geeft `toegangVan()` daarom `geen_systeemsleutel`.
 *
 * Puur en zonder Deno-API's, zodat vitest hem hier toetst; `npm run edge:sync`
 * zet een kopie in `supabase/functions/_shared/aanroeper/`.
 */

import { binnenTermijn } from '../termijn/index.ts';

/** De header waarin `pg_net` het cron-geheim meestuurt. */
export const CRON_HEADER = 'x-cron-geheim';

/**
 * Korter dan dit (in bytes) telt een geheim als niet gezet.
 *
 * ⚠️ Een leeg of kort `CRON_SECRET` mag de deur nooit openen. `openssl rand -hex 32`
 *    geeft 64 tekens; 32 is de bodem die een vergissing (een placeholder, een
 *    halve plak) nog tegenhoudt.
 */
export const MINIMALE_GEHEIMLENGTE = 32;

/** De rol uit een JWT, zonder de handtekening te controleren: dat deed het platform al. */
export function rolUit(authHeader: string): string {
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const stukken = token.split('.');
  if (stukken.length !== 3) return '';

  try {
    const payload = (stukken[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(payload.padEnd(payload.length + ((4 - (payload.length % 4)) % 4), '='));
    const claims = JSON.parse(json) as { role?: unknown };
    return typeof claims.role === 'string' ? claims.role : '';
  } catch {
    return '';
  }
}

/**
 * Twee teksten vergelijken in een tijd die niet afhangt van waar ze verschillen.
 *
 * ⚠️ `===` stopt bij het eerste verschillende teken, en dat lekt via de
 *    responstijd hoe lang het goede voorvoegsel is. Hier loopt de lus altijd over
 *    de volle lengte van de langste. Dat de **lengte** zelf lekt, is aanvaard:
 *    die staat vast en is geen geheim.
 */
export function gelijkInConstanteTijd(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let verschil = x.length ^ y.length;
  const lengte = Math.max(x.length, y.length);
  for (let i = 0; i < lengte; i++) verschil |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return verschil === 0;
}

export type Aanroeper = 'service_role' | 'cron';

interface Kopteksten {
  get(naam: string): string | null;
}

/** Wie er aanroept, of `null` als niemand van de twee. */
export function aanroeperVan(headers: Kopteksten, cronGeheim: string | undefined): Aanroeper | null {
  if (rolUit(headers.get('Authorization') ?? '') === 'service_role') return 'service_role';
  const gegeven = headers.get(CRON_HEADER);
  // In bytes, net als de vergelijking hieronder (security-review QS8-835, punt 8).
  if (!gegeven || !cronGeheim || new TextEncoder().encode(cronGeheim).length < MINIMALE_GEHEIMLENGTE) return null;
  return gelijkInConstanteTijd(gegeven, cronGeheim) ? 'cron' : null;
}

export interface Omgeving {
  /** `Deno.env.get('CRON_SECRET')` */
  readonly cronGeheim: string | undefined;
  /** `Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')` */
  readonly serviceRoleKey: string | undefined;
}

export type Toegang =
  | { readonly toegang: true; readonly aanroeper: Aanroeper; readonly sleutel: string }
  | { readonly toegang: false; readonly status: 403; readonly code: 'geen_toegang' }
  | { readonly toegang: false; readonly status: 500; readonly code: 'geen_systeemsleutel' };

/**
 * Mag dit verzoek de job starten, en met welke sleutel praat de job met de database?
 *
 * De sleutel uit de omgeving gaat altijd voor. Alleen een service-role-aanroep
 * mag terugvallen op zijn eigen Bearer: dat is de vorm van vóór QS8-835, en die
 * Bearer ís dan een service-role-JWT.
 */
export function toegangVan(headers: Kopteksten, omgeving: Omgeving): Toegang {
  const aanroeper = aanroeperVan(headers, omgeving.cronGeheim);
  if (aanroeper === null) return { toegang: false, status: 403, code: 'geen_toegang' };

  if (omgeving.serviceRoleKey) return { toegang: true, aanroeper, sleutel: omgeving.serviceRoleKey };
  if (aanroeper === 'service_role') {
    const bearer = (headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    return { toegang: true, aanroeper, sleutel: bearer };
  }
  return { toegang: false, status: 500, code: 'geen_systeemsleutel' };
}

/**
 * Wat een run doet met het antwoord van `neem_uurjob_slot()` — QS8-842.
 *
 * ⚠️⚠️ **Dicht bij een fout, open alleen als de RPC er niet is.** Tot QS8-842
 *    gaf elke fout `true`: "de migratie staat er nog niet". Dat was nodig tussen
 *    de deploy en 0345, maar er stond geen einddatum bij. Na de uitrol vuren
 *    `pg_cron` en het reservenet los van elkaar, soms op dezelfde minuut. Bij een
 *    databasehapering faalde het slot dan open, en draaiden er twee tegelijk:
 *    precies het geval waar het slot voor bestaat. Systeemberichten, weekplanstappen
 *    en seizoensrecaps zijn niet nagelopen op dubbel draaien (kop van 0345, §5b).
 *
 *    De overgang hangt nu aan de fout zelf en niet aan een datum of een
 *    instelling. PostgREST zegt `PGRST202` als een functie niet in zijn
 *    schemacache staat. Dat is de toestand vóór de uitrol, of na een rollback van 0345: dan draait de job
 *    zonder slot, zoals vóór QS8-835. Elke andere fout betekent dat de RPC er is
 *    en hapert. Dan geen run.
 *
 * - `vrij`: deze run heeft het slot.
 * - `bezet`: een andere run heeft het; deze doet niets.
 * - `zonder_slot`: de RPC bestaat niet; draaien en melden.
 * - `fout`: de RPC bestaat en faalde; niet draaien, een 503 en melden.
 */
export type Slot = 'vrij' | 'bezet' | 'zonder_slot' | 'fout';

/**
 * "Deze functie staat niet in de schemacache": de code van PostgREST.
 *
 * ⚠️ **Alleen `PGRST202`, en alleen als de melding het slot noemt** (security-review
 *    QS8-842, M2). Postgres' `42883` is breder dan een ontbrekende functie: het
 *    geldt ook voor een operator die niet bestaat of een functie die binnen het
 *    lichaam of een trigger ontbreekt. Dan faalde het slot stil open na een
 *    tikfout in een latere migratie. Vóór 0345 antwoordt PostgREST altijd
 *    `PGRST202`, want de functie staat dan niet in zijn cache.
 */
export const FUNCTIE_BESTAAT_NIET = 'PGRST202';
export const SLOTFUNCTIE = 'neem_uurjob_slot';

interface SlotAntwoord {
  readonly data: unknown;
  readonly error: { readonly code?: string | undefined; readonly message?: string | undefined } | null;
}

export function slotUit(antwoord: SlotAntwoord): Slot {
  const fout = antwoord.error;
  if (fout) {
    const ontbreekt = fout.code === FUNCTIE_BESTAAT_NIET && (fout.message ?? '').includes(SLOTFUNCTIE);
    return ontbreekt ? 'zonder_slot' : 'fout';
  }
  return antwoord.data === true ? 'vrij' : 'bezet';
}

/** Hoe lang een run op het slot wacht (onwrikbare regel 14: elke externe call een timeout). */
export const SLOT_TERMIJN_MS = 10_000;

/**
 * Wacht op het antwoord van de slot-RPC, maar niet langer dan `ms`. Daarna een
 * fout, en dus `fout` in `slotUit()`: dicht (security-review QS8-842, L1). Zonder
 * termijn wachtte een hangend verzoek tot de wandklok, en die geeft geen melding.
 */
export function metTermijn(antwoord: PromiseLike<SlotAntwoord>, ms = SLOT_TERMIJN_MS): Promise<SlotAntwoord> {
  // ⚠️ Sinds QS8-871 de gedeelde termijn uit `src/shared/termijn`, en niet meer een
  //    eigen race: drie kopieën van dezelfde race liepen het risico dat een fix in
  //    de ene de andere twee miste.
  return binnenTermijn(antwoord, ms, {
    data: null,
    error: { code: 'slot_termijn', message: `geen antwoord binnen ${ms} ms` },
  } satisfies SlotAntwoord);
}

/** Het antwoord van een run die het slot niet kon nemen omdat de RPC faalde. */
export const SLOT_FOUT_STATUS = 503;

export type Pauzebesluit =
  | { readonly draai: true }
  | { readonly draai: false; readonly status: 200; readonly overgeslagen: 'te_vroeg' }
  | { readonly draai: false; readonly status: typeof SLOT_FOUT_STATUS; readonly code: 'slot_onbekend' };

/**
 * Het slot van een job waarvan de huur ook een minimumpauze is — QS8-839, `koppelen`.
 *
 * ⚠️⚠️ **Strenger dan `slotUit()` voor de cron-weg, op één plek.** Voor rollover en
 *    notificaties betekent `zonder_slot` (de RPC bestaat niet, `PGRST202`): draaien
 *    zoals vóór QS8-835. Bij `koppelen` is het slot ook de rem op de frequentie
 *    (0351, 50 minuten), en die rem bestaat juist voor wie alleen het cron-geheim
 *    heeft: die mag de groepen niet naar drie duwen door de pas vaak te starten
 *    (`vorm_buddygroepen()` vormt bij drie). Een cron-aanroep zonder slot draait
 *    daarom niet. Een service-role-aanroep kan toch al alles; die draait door, zoals
 *    bij de andere jobs.
 *
 * Een `fout` is voor iedereen dicht, zoals `slotUit()` zegt (QS8-842). Een bezet
 * slot heet hier `te_vroeg`: binnen 50 minuten na de vorige start, of in een uur
 * dat al volledig gedraaid heeft.
 */
export function pauzebesluit(aanroeper: Aanroeper, slot: Slot): Pauzebesluit {
  if (slot === 'vrij') return { draai: true };
  if (slot === 'bezet') return { draai: false, status: 200, overgeslagen: 'te_vroeg' };
  if (slot === 'zonder_slot' && aanroeper === 'service_role') return { draai: true };
  return { draai: false, status: SLOT_FOUT_STATUS, code: 'slot_onbekend' };
}

/** De jobs die een slot nemen (0345, 0351). */
export type SlotJob = 'rollover' | 'notificaties' | 'koppelen';

/** Wat een Edge Function nodig heeft om het slot te nemen; de Supabase-client voldoet. */
export interface SlotKlant {
  rpc(naam: 'neem_uurjob_slot', args: { p_job: SlotJob }): PromiseLike<SlotAntwoord>;
}

/**
 * Neemt het slot van een uurjob, met de termijn van `metTermijn()` en de indeling
 * van `slotUit()`, en meldt wat de aanroeper moet weten — QS8-871.
 *
 * ⚠️⚠️ **Eén keer, voor alle drie de jobs.** Tot QS8-871 stond dit woordelijk in
 *    `rollover/index.ts` en `notificaties/index.ts`, en in een derde vorm in
 *    `koppelen/index.ts`. Een fix in de ene (QS8-842 maakte het slot dicht bij
 *    een fout) moest in alle drie, en de derde uurjob kwam er juist bij.
 *
 * ⚠️ De naam van de RPC staat hier letterlijk: `keten:controle` zoekt een
 *    letterlijke `.rpc('…')` om te weten dat de functie een aanroeper heeft.
 *
 * `melden` krijgt de fout en `<job>_slot_onbekend` (de RPC bestaat niet) of
 * `<job>_slot_fout` (hij bestaat en faalde), en wordt afgewacht.
 */
export async function neemUurjobSlot(
  klant: SlotKlant,
  job: SlotJob,
  melden: (fout: unknown, code: string) => Promise<unknown>,
  ms = SLOT_TERMIJN_MS,
): Promise<Slot> {
  const antwoord = await metTermijn(klant.rpc('neem_uurjob_slot', { p_job: job }), ms);
  const slot = slotUit(antwoord);
  if (slot === 'zonder_slot') await melden(antwoord.error, `${job}_slot_onbekend`);
  if (slot === 'fout') await melden(antwoord.error, `${job}_slot_fout`);
  return slot;
}

/**
 * Het antwoord van een rollover- of notificatierun die het slot niet kreeg — QS8-871.
 *
 * - `bezet`: een andere run heeft het; `200` met `ok: true`, want die doet het werk.
 * - `fout`: de RPC faalde; `503`, en de run doet niets (QS8-842).
 *
 * ⚠️ Koppelen heeft zijn eigen antwoorden (`pauzebesluit()`): daar betekent een bezet
 *    slot `te_vroeg`, en is ook een ontbrekende RPC dicht voor de cron-weg.
 */
export function slotAntwoord(slot: 'bezet' | 'fout'): { readonly status: number; readonly body: Readonly<Record<string, unknown>> } {
  return slot === 'bezet'
    ? { status: 200, body: { ok: true, overgeslagen: 'loopt_al' } }
    : { status: SLOT_FOUT_STATUS, body: { ok: false, error: 'slot_fout' } };
}

