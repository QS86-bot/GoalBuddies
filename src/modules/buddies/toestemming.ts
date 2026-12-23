import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { supabase } from '../../lib/supabase';
import { reportError } from '../../lib/observability';
import { t } from '../../shared/i18n';

import type { Resultaat } from './api';
import { iedereenInKlassement } from './klassement-poort';

/**
 * De toestemming per lid: mag de groep meer van je zien — QS8-925, migratie 0367.
 *
 * ⚠️ **De database beslist alles.** Alleen je eigen antwoord is leesbaar, alleen `zet_groepstoestemming()` schrijft het,
 *    en of een ja ergens mag (geen teamgroep, niet vindbaar, niet automatisch) toetst die functie. Dit is de knop.
 *
 * ⚠️ **De tekstversie hoort bij de tekst op het scherm** (`ToestemmingUitleg`). Komt er een oppervlak bij dat die
 *    tekst niet noemt, dan is dat een nieuwe versie en een nieuwe vraag, geen stilzwijgende uitbreiding van een oud ja.
 *
 * TODO(types): de twee RPC's komen pas na de uitrol van 0367 in `database.types.ts`; tot dan loopt de aanroep via
 *    een ongetypeerde rand en controleert Zod het antwoord.
 */
export const TOESTEMMING_TEKSTVERSIE = 1;

export type Toestemmingsantwoord = 'ja' | 'nee';
export type Herkomst = 'vraag' | 'standaard' | 'instellingen';

const rijSchema = z.object({
  group_id: z.string(),
  group_name: z.string(),
  antwoord: z.enum(['ja', 'nee']).nullable(),
  beantwoord_op: z.string().nullable(),
  kan_vragen: z.boolean(),
});

export interface Groepstoestemming {
  readonly groupId: string;
  readonly groepsnaam: string;
  readonly antwoord: Toestemmingsantwoord | null;
  readonly beantwoordOp: string | null;
  /** Zou een ja in deze groep mogen? `false` voor een teamgroep en een groep met onbekenden. */
  readonly kanVragen: boolean;
  /** Sta je hier in het klassement, ook als je nee zegt (MC7, QS8-959)? */
  readonly altijdInKlassement: boolean;
}

const rpcDb = (): SupabaseClient => supabase() as unknown as SupabaseClient;

/** Je eigen antwoord per groep; met `groupId` alleen die ene. Werpt bij een fout, zodat het scherm die toont. */
export async function fetchGroepstoestemmingen(groupId?: string): Promise<readonly Groepstoestemming[]> {
  const { data, error } = await rpcDb().rpc('mijn_groepstoestemmingen', {
    ...(groupId === undefined ? {} : { p_group_id: groupId }),
  });
  if (error) {
    reportError(error, 'groups.consent_read');
    throw new Error(t('toestemming.laden_mislukt'));
  }
  const rijen = z.array(rijSchema).parse(data ?? []);
  const altijd = await groepenMetOudKlassement(rijen.map((r) => r.group_id));
  return rijen.map((r) => ({
    groupId: r.group_id,
    groepsnaam: r.group_name,
    antwoord: r.antwoord,
    beantwoordOp: r.beantwoord_op,
    kanVragen: r.kan_vragen,
    altijdInKlassement: altijd.has(r.group_id),
  }));
}

/**
 * De groepen waar elk lid in het klassement staat, los van zijn antwoord.
 *
 * ⚠️ Mislukt dit, dan werpt het. De vraag tonen zonder die zin laat iemand nee zeggen in de mening dat hij er dan uit is.
 * ⚠️ `select('*')` en geen kolomnaam: een server van vóór 0368 kent `klassement_vanaf_ja` niet, en ontbreken is de oude regel.
 */
async function groepenMetOudKlassement(ids: readonly string[]): Promise<ReadonlySet<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await rpcDb().from('groups').select('*').in('id', [...ids]).eq('klassement_aan', true).limit(ids.length);
  if (error) {
    reportError(error, 'groups.consent_read');
    throw new Error(t('toestemming.laden_mislukt'));
  }
  const rijen = z
    .array(z.object({ id: z.string(), klassement_aan: z.boolean(), klassement_vanaf_ja: z.boolean().optional() }))
    .parse(data ?? []);
  return new Set(rijen.filter(iedereenInKlassement).map((r) => r.id));
}

/** Leg je antwoord vast. `unchanged` telt als gelukt: de gewenste stand staat er al. */
export async function zetGroepstoestemming(
  groupId: string,
  antwoord: Toestemmingsantwoord,
  herkomst: Herkomst,
): Promise<Resultaat<true>> {
  const { data, error } = await rpcDb().rpc('zet_groepstoestemming', {
    p_group_id: groupId,
    p_antwoord: antwoord,
    p_tekstversie: TOESTEMMING_TEKSTVERSIE,
    p_herkomst: herkomst,
  });
  const uitkomst = z.object({ ok: z.boolean(), reason: z.string().optional() }).safeParse(data);
  if (!error && uitkomst.success && (uitkomst.data.ok || uitkomst.data.reason === 'unchanged')) {
    return { ok: true, waarde: true };
  }
  const reden = uitkomst.success ? uitkomst.data.reason : undefined;
  reportError(error ?? new Error('Het antwoord kon niet worden vastgelegd'), 'groups.consent_write', {
    code: reden,
    group_id: groupId,
  });
  if (reden === 'rate_limited') return { ok: false, melding: t('toestemming.te_vaak') };
  if (reden === 'not_eligible') return { ok: false, melding: t('toestemming.niet_hier') };
  return { ok: false, melding: t('toestemming.opslaan_mislukt') };
}

/**
 * Leg het ja van de nieuwe-groepstandaard vast, na aanmaken of aansluiten onder de uitleg.
 *
 * ⚠️ Met opzet zonder uitkomst: de gebruiker is al lid en op weg naar de groep. Mislukt het, dan is er geen ja, is de
 *    fout gemeld (`reportError`) en vraagt de kaart op het groepsscherm het alsnog. Zwijgen is geen ja.
 */
export async function legStandaardVast(groupId: string): Promise<void> {
  await zetGroepstoestemming(groupId, 'ja', 'standaard');
}
