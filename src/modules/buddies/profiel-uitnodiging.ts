import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { t } from '../../shared/i18n';
import { toonNaam } from '../../shared/naam';

/**
 * Iemand vanaf zijn profiel uitnodigen voor een groep — QS8-1065 (K39), migratie 0442.
 *
 * ⚠️ **Deze module is niet de grens.** Wie wie mag uitnodigen, de vijf per dag en de vraag of een uitnodiging nog
 *    geldt beslist de database.
 *
 * ⚠️ **`ok` betekent alleen "verstuurd".** De uitnodiger hoort nooit of er nee gezegd is; bouw geen status.
 */

/** ⚠️ Typebrug: 0442 staat nog niet op productie, dus deze functies staan nog niet in `database.types.ts`. */
const rpcDb = (): SupabaseClient => supabase() as unknown as SupabaseClient;

/** `mislukt` is de client: het verzoek of het antwoord deugde niet. De rest komt uit de database. */
export type UitnodigReden =
  | 'self'
  | 'group_not_eligible'
  | 'not_available'
  | 'already_member'
  | 'removed'
  | 'group_full'
  | 'needs_confirmation'
  | 'goedkeuring_uit'
  | 'rate_limited'
  | 'mislukt';

export type AntwoordReden =
  | 'not_found'
  | 'rate_limited'
  | 'invalid'
  | 'archived'
  | 'removed'
  | 'group_full'
  | 'too_many_groups'
  | 'unknown_decision'
  | 'naam_ontbreekt'
  | 'mislukt';

export type UitnodigUitkomst = { readonly ok: true } | { readonly ok: false; readonly reden: UitnodigReden };
export type AntwoordUitkomst =
  | { readonly ok: true; readonly groupId: string | null }
  | { readonly ok: false; readonly reden: AntwoordReden };

export interface UitnodigbareGroep {
  readonly groupId: string;
  readonly naam: string;
  /** Waar: deze uitnodiging zet de groep voorgoed vast. Toon dat vóór het verzenden. */
  readonly legtVast: boolean;
}

export interface Groepsuitnodiging {
  readonly id: string;
  readonly groepsnaam: string;
  readonly uitnodigerVoornaam: string;
  readonly verstuurdOp: string;
}

const groepenSchema = z.array(z.object({ group_id: z.string(), naam: z.string(), legt_vast: z.boolean() }));
const uitnodigingenSchema = z.array(
  z.object({ id: z.string(), groepsnaam: z.string(), uitnodiger_voornaam: z.string().nullable(), created_at: z.string() }),
);
const uitnodigSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({
    ok: z.literal(false),
    reason: z.enum([
      'self',
      'group_not_eligible',
      'not_available',
      'already_member',
      'removed',
      'group_full',
      'needs_confirmation',
      'goedkeuring_uit',
      'rate_limited',
    ]),
  }),
]);
const antwoordSchema = z.union([
  z.object({ ok: z.literal(true), group_id: z.string().optional() }),
  z.object({
    ok: z.literal(false),
    reason: z.enum([
      'not_found',
      'rate_limited',
      'invalid',
      'archived',
      'removed',
      'group_full',
      'too_many_groups',
      'unknown_decision',
    ]),
  }),
]);

/** Leest een antwoord; een fout of een onbekende vorm gaat naar `reportError()` en geeft `null`. */
function lees<T>(
  plek: string,
  schema: z.ZodType<T>,
  antwoord: { readonly data: unknown; readonly error: unknown },
): T | null {
  if (antwoord.error) {
    reportError(antwoord.error, plek);
    return null;
  }
  const uit = schema.safeParse(antwoord.data);
  if (!uit.success) {
    reportError(uit.error, `${plek}.parse`);
    return null;
  }
  return uit.data;
}

/** Voor welke van jouw groepen je deze persoon mag uitnodigen. Werpt bij een fout. */
export async function fetchUitnodigbareGroepen(userId: string): Promise<readonly UitnodigbareGroep[]> {
  const antwoord = await rpcDb().rpc('uitnodigbare_groepen_voor', { p_ontvanger: userId });
  const rijen = lees('buddies.uitnodigbareGroepen', groepenSchema, antwoord);
  if (rijen === null) throw new Error(t('laden.mislukt'));
  return rijen.map((r) => ({ groupId: r.group_id, naam: r.naam, legtVast: r.legt_vast }));
}

export async function nodigUitVoorGroep(
  userId: string,
  groupId: string,
  bevestigd: boolean,
): Promise<UitnodigUitkomst> {
  const antwoord = await rpcDb().rpc('nodig_uit_voor_groep', {
    p_ontvanger: userId,
    p_group_id: groupId,
    p_bevestigd: bevestigd,
  });
  const uit = lees('buddies.nodigUitVoorGroep', uitnodigSchema, antwoord);
  if (uit === null) return { ok: false, reden: 'mislukt' };
  return uit.ok ? { ok: true } : { ok: false, reden: uit.reason };
}

/** De openstaande uitnodigingen aan jou, nieuwste eerst, hoogstens vijftig. Werpt bij een fout. */
export async function fetchMijnGroepsuitnodigingen(): Promise<readonly Groepsuitnodiging[]> {
  const antwoord = await rpcDb().rpc('mijn_groepsuitnodigingen');
  const rijen = lees('buddies.mijnGroepsuitnodigingen', uitnodigingenSchema, antwoord);
  if (rijen === null) throw new Error(t('laden.mislukt'));
  return rijen.map((r) => ({
    id: r.id,
    groepsnaam: r.groepsnaam,
    // QS8-1074 (0447): een uitnodiger die al lid was, kan zijn naam kwijt zijn (stap 3).
    uitnodigerVoornaam: toonNaam(r.uitnodiger_voornaam),
    verstuurdOp: r.created_at,
  }));
}

export async function beantwoordGroepsuitnodiging(id: string, ja: boolean): Promise<AntwoordUitkomst> {
  const antwoord = await rpcDb().rpc('beantwoord_groepsuitnodiging', { p_id: id, p_ja: ja });
  // ⚠️ QS8-1074 (0447): zonder naam weigert de trigger op `group_members` het lidmaatschap met een uitzondering en
  //    niet met een `reason`. Dat is een stap die ontbreekt en geen storing (security-review batch R4b, B2).
  if (antwoord.error?.message === 'naam_ontbreekt') return { ok: false, reden: 'naam_ontbreekt' };
  const uit = lees('buddies.beantwoordGroepsuitnodiging', antwoordSchema, antwoord);
  if (uit === null) return { ok: false, reden: 'mislukt' };
  return uit.ok ? { ok: true, groupId: uit.group_id ?? null } : { ok: false, reden: uit.reason };
}
