import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { type Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';

import { supabase } from '../../lib/supabase';

/**
 * Een beheerder zet goedkeuring door een buddy aan of uit voor zijn groep — QS8-926 (B66), migratie 0387.
 *
 * ⚠️ **De database is de grens en deze module is wat de beheerder leest.** `zet_groepsgoedkeuring()` toetst de
 *    beheerder, de bevestiging, het soort groep (nooit een teamgroep, een automatisch gevormde of een gearchiveerde
 *    groep) en dat een vindbare groep goedkeuring houdt. Een scherm hoeft dat niet te weten: het biedt de schakelaar aan
 *    en toont wat de database antwoordt.
 *
 * ⚠️ **`bevestigd` is een parameter om dezelfde reden als bij `zetGroepsklassement()`:** uitzetten verandert wat voor
 *    álle leden geldt (een week telt dan zonder dat een buddy ernaar keek), en domeinregel 5 zegt dat zoiets expliciet
 *    bevestigd is. De database weigert zonder.
 *
 * ⚠️ **Een reden die deze module niet kent is een fout en geen terugval.** De redenen staan in `REDENEN`, de tekst per
 *    reden in `goedkeuringMeldingen()` (een functie, want `t()` leest de taal bij het aanroepen: QS8-115), en
 *    `tests/beloftes/goedkeuring-zet-redenen.test.ts` legt beide naast de laatste definitie van de RPC. Komt er toch een
 *    onbekende reden binnen, dan gaat dat naar `reportError` en leest de gebruiker de algemene mislukt-tekst.
 */

/** Alle weigerredenen van `zet_groepsgoedkeuring()`. */
export const GOEDKEURING_REDENEN = [
  'not_confirmed',
  'not_admin',
  'teamgroep',
  'automatisch',
  'archived',
  'unchanged',
  'unknown_group',
  'unknown_state',
  'vindbaar',
  'met_onbekenden',
  'straf_loopt',
] as const;

export type GoedkeuringReden = (typeof GOEDKEURING_REDENEN)[number];

/** De zin per reden. Geen terugval: een reden zonder zin kan hier niet bestaan (de type-eis hieronder). */
export function goedkeuringMeldingen(): Readonly<Record<GoedkeuringReden, string>> {
  return {
    not_confirmed: t('goedkeuring.niet_bevestigd'),
    not_admin: t('groep.geen_beheerder'),
    teamgroep: t('goedkeuring.teamgroep'),
    automatisch: t('goedkeuring.automatisch'),
    archived: t('goedkeuring.gearchiveerd'),
    unchanged: t('goedkeuring.ongewijzigd'),
    unknown_group: t('goedkeuring.onbekend'),
    unknown_state: t('groep.actie_mislukt_kort'),
    vindbaar: t('goedkeuring.vindbaar'),
    met_onbekenden: t('goedkeuring.met_onbekenden'),
    straf_loopt: t('goedkeuring.straf_loopt'),
  };
}

const redenSchema = z.enum(GOEDKEURING_REDENEN);

/** Het antwoord van de RPC: geslaagd met de stand die de database nu heeft, of geweigerd met een reden. */
const antwoordSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), goedkeuring: z.boolean() }),
  z.object({ ok: z.literal(false), reason: z.string() }),
]);

const aanroepSchema = z.object({
  groupId: z.string().min(1),
  aan: z.boolean(),
  bevestigd: z.boolean(),
});

/**
 * Zet goedkeuring door een buddy aan (`aan = true`) of uit voor een groep.
 *
 * Geeft de stand terug die de database nu heeft, en niet de gevraagde.
 */
export async function zetGroepsgoedkeuring(
  groupId: string,
  aan: boolean,
  bevestigd: boolean,
): Promise<Resultaat<boolean>> {
  const invoer = aanroepSchema.safeParse({ groupId, aan, bevestigd });
  if (!invoer.success) {
    reportError(new Error('Ongeldige invoer voor zet_groepsgoedkeuring'), 'groups.approval_set_input', {
      group_id: groupId,
    });
    return { ok: false, melding: t('groep.actie_mislukt_kort') };
  }

  const { data, error } = await supabase().rpc('zet_groepsgoedkeuring', {
    p_group_id: invoer.data.groupId,
    p_aan: invoer.data.aan,
    p_bevestigd: invoer.data.bevestigd,
  });

  if (error) {
    reportError(error, 'groups.approval_set', { group_id: groupId });
    return { ok: false, melding: t('groep.actie_mislukt') };
  }

  const antwoord = antwoordSchema.safeParse(data);
  if (!antwoord.success) {
    reportError(new Error('Onverwacht antwoord van zet_groepsgoedkeuring'), 'groups.approval_set_parse', {
      group_id: groupId,
    });
    return { ok: false, melding: t('groep.actie_mislukt') };
  }

  if (antwoord.data.ok) return { ok: true, waarde: antwoord.data.goedkeuring };

  const reden = redenSchema.safeParse(antwoord.data.reason);
  if (!reden.success) {
    reportError(new Error(`Onbekende reden van zet_groepsgoedkeuring: ${antwoord.data.reason}`), 'groups.approval_set_reason', {
      group_id: groupId,
    });
    return { ok: false, melding: t('groep.actie_mislukt_kort') };
  }

  return { ok: false, melding: goedkeuringMeldingen()[reden.data] };
}
