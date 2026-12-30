import { z } from 'zod';

import { reportError } from '../../lib/observability';
import type { Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';
import { toonNaam } from '../../shared/naam';
import { schoneVrijeTekst } from '../../shared/tekst';

import { uitdagingInvoerSchema, type UitdagingInvoer } from './schemas';
import type { Uitdagingstand } from './uitdaging-vorm';
import { supabase } from '../../lib/supabase';
import { meldingBijReden } from './veiligheid';
import type { Meldreden } from './veiligheid-schemas';

/**
 * De uitdaging van een groep — QS8-935, migratie 0397.
 *
 * ⚠️ **De grens zit in de database.** `start_groepsuitdaging()` en `stop_groepsuitdaging()` toetsen de beheerder, de
 *    soort groep, de bevestiging en de datums; deze module vertaalt alleen de reden naar een zin.
 *
 * ⚠️ **Er komt hier nooit een tussenstand binnen**, en de enige naam is die van de schrijver van de afspraak (0398).
 */
const actiefSchema = z.object({
  id: z.string(),
  starts_on: z.string(),
  ends_on: z.string(),
  regels: z.string().nullable(),
  /**
   * Alleen gevuld bij een afspraak (0398). `null` als de schrijver geen account meer heeft, (0447) nog geen naam,
   * of (0449) geen lid meer is van deze groep.
   */
  schrijver: z.string().nullable(),
  /**
   * QS8-1074 (0447): bestaat de schrijver nog? Scheidt "geen account" van "nog geen naam". Zonder deze sleutel las de
   * client een schrijver zonder naam als oud-lid en verborg hij de meldknop. Ontbreekt hij (oudere server), dan `false`.
   */
  schrijver_bestaat: z.boolean().optional().default(false),
  /**
   * QS8-1082 (0449): het account bestaat nog, maar de starter is geen lid meer van deze groep. De database geeft dan
   * geen naam; hier wordt het "Een oud-lid", en omdat `schrijver` dan gevuld is blijft de meldknop staan (besluit
   * Quinten 30-12: de tekst blijft voor de groep zichtbaar, dus melden moet kunnen). Ontbreekt hij, dan `false`.
   */
  schrijver_vertrokken: z.boolean().optional().default(false),
  van_mij: z.boolean(),
}).transform(({ schrijver_bestaat, schrijver_vertrokken, ...rest }) => ({
  ...rest,
  schrijver: schrijverNaam(rest.schrijver, schrijver_bestaat, schrijver_vertrokken),
}));

/**
 * De naam boven een afspraak. Vier toestanden: een naam; vertrokken ("Een oud-lid", te melden); lid zonder naam
 * ("Nog geen naam", te melden); geen account (`null`: het scherm toont "Een oud-lid" zonder meldknop, 0398).
 */
function schrijverNaam(naam: string | null, bestaat: boolean, vertrokken: boolean): string | null {
  if (naam !== null) return naam;
  if (vertrokken) return t('algemeen.oud_lid');
  return bestaat ? toonNaam(null) : null;
}
const standSchema = z.object({
  actief: actiefSchema.nullable(),
  laatste: z
    .object({
      starts_on: z.string(),
      ends_on: z.string(),
      stand: z.enum(['wordt_geteld', 'afgerond']),
      weken: z.number().int().positive().nullable(),
    })
    .nullable(),
});

/** Werpt bij een storing: de banner en de beheerkaart tekenen dan hun eigen foutstand. */
export async function fetchUitdaging(groupId: string): Promise<Uitdagingstand> {
  const { data, error } = await supabase().rpc('groepsuitdaging', { p_group_id: groupId });
  if (error) {
    reportError(error, 'groups.challenge_read', { group_id: groupId });
    throw new Error('De uitdaging kon niet gelezen worden');
  }
  const uit = standSchema.safeParse(data);
  if (!uit.success) {
    reportError(new Error('Onbekende vorm van groepsuitdaging()'), 'groups.challenge_shape', { group_id: groupId });
    throw new Error('De uitdaging kon niet gelezen worden');
  }
  return uit.data;
}

/**
 * Elke weigerreden van de twee schrijvers. `tests/beloftes/uitdaging-redenen.test.ts` legt deze sleutels naast de SQL.
 */
export function uitdagingMeldingen(): Readonly<Record<string, string>> {
  return {
    not_admin: t('groep.geen_beheerder'),
    team_group: t('uitdaging.teamgroep'),
    automatic_group: t('uitdaging.automatisch'),
    archived: t('klassement.gearchiveerd'),
    invalid_length: t('uitdaging.duur_ongeldig'),
    invalid_rules: t('uitdaging.regels_ongeldig'),
    not_confirmed: t('klassement.niet_bevestigd'),
    unknown_group: t('klassement.onbekend'),
    invalid_start: t('uitdaging.start_ongeldig'),
    already_running: t('uitdaging.loopt_al'),
    none_running: t('uitdaging.loopt_niet'),
    already_ended: t('uitdaging.al_voorbij'),
  };
}

function uitslag(data: unknown): Resultaat<true> {
  const uit = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uit.ok === true) return { ok: true, waarde: true };
  return { ok: false, melding: uitdagingMeldingen()[uit.reason ?? ''] ?? t('groep.actie_mislukt_kort') };
}

/** Start een uitdaging. `bevestigd` is een parameter: de database weigert zonder (domeinregel 5). */
export async function startUitdaging(
  groupId: string,
  invoer: UitdagingInvoer,
  bevestigd: boolean,
): Promise<Resultaat<true>> {
  const schoon = uitdagingInvoerSchema.safeParse(invoer);
  if (!schoon.success) {
    return { ok: false, melding: schoon.error.issues[0]?.message ?? t('groep.actie_mislukt_kort') };
  }
  const { data, error } = await supabase().rpc('start_groepsuitdaging', {
    p_group_id: groupId,
    p_start: schoon.data.start,
    p_weken: schoon.data.weken,
    ...(schoon.data.regels === null ? {} : { p_regels: schoon.data.regels }),
    p_bevestigd: bevestigd,
  });
  if (error) {
    reportError(error, 'groups.challenge_start', { group_id: groupId });
    return { ok: false, melding: t('groep.actie_mislukt') };
  }
  return uitslag(data);
}

/** Stopt de lopende of geplande uitdaging. Er komt dan geen uitslag. */
export async function stopUitdaging(groupId: string, bevestigd: boolean): Promise<Resultaat<true>> {
  const { data, error } = await supabase().rpc('stop_groepsuitdaging', {
    p_group_id: groupId,
    p_bevestigd: bevestigd,
  });
  if (error) {
    reportError(error, 'groups.challenge_stop', { group_id: groupId });
    return { ok: false, melding: t('groep.actie_mislukt') };
  }
  return uitslag(data);
}

/**
 * Meld de afspraak van een uitdaging — QS8-948, migratie 0398.
 *
 * ⚠️ **De client zegt niet wie er gemeld wordt of wat er stond.** De database leest schrijver en tekst uit de rij
 *    bij `uitdagingId`, de uitdaging die de gebruiker op het scherm zag.
 */
export async function meldUitdaging(
  groupId: string,
  uitdagingId: string,
  reden: Meldreden,
  toelichting: string,
): Promise<Resultaat<true>> {
  const schoon = schoneVrijeTekst(toelichting);
  const { data, error } = await supabase().rpc('meld_uitdaging', {
    p_group_id: groupId,
    p_uitdaging_id: uitdagingId,
    p_reden: reden,
    ...(schoon === '' ? {} : { p_toelichting: schoon }),
  });

  if (error) {
    reportError(error, 'safety.report', { group_id: groupId });
    return { ok: false, melding: t('melden.mislukt') };
  }

  const uit = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uit.ok !== true) return { ok: false, melding: meldingBijReden(uit.reason) };

  return { ok: true, waarde: true };
}
