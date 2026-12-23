import { z } from 'zod';

import { reportError } from '../../lib/observability';
import type { Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';

import { proefplanInvoerSchema, type ProefplanInvoer } from './proefplan';
import { proefplanDb } from './proefplan-mee.tijdelijk';

/**
 * Het proefplan meenemen naar het account — QS8-952, besluit Quinten 22-12-2026 (optie b).
 *
 * ⚠️ **De sleutel leeft tot het aanmelden alleen in het geheugen van deze pagina.** Wij schrijven hem niet in localStorage,
 *    een cookie of een adres. Bij het aanmelden gaat hij mee in de aanmelding zelf, zodat een bevestigingsmail op een
 *    ander toestel het plan niet kwijtraakt. ⚠️ Vanaf dan staat hij in de metadata van de gebruiker, en dus ook in de
 *    sessie die supabase-js opslaat. Hij opent niets meer zodra het plan aan het account hangt. Herlaadt de bezoeker vóór het aanmelden, dan is de sleutel weg en wist de server het plan
 *    na de termijn. Het aanmeldscherm zegt dat.
 *
 * ⚠️ **Wat een bezoeker typte komt nooit in een foutmelding**: `reportError()` krijgt hier geen context mee.
 */

let sleutelInGeheugen: string | null = null;

/** De sleutel van het plan dat deze pagina bewaarde, voor de aanmelding. */
export function proefplanSleutel(): string | null {
  return sleutelInGeheugen;
}

const bewaardAntwoord = z.union([
  z.object({ ok: z.literal(true), sleutel: z.string().min(1) }),
  z.object({ ok: z.literal(false), reason: z.string() }),
]);

/**
 * Trekt het plan in dat deze pagina bewaarde: de bezoeker bedenkt zich, of bewaart een ander plan.
 *
 * ⚠️ De sleutel gaat hoe dan ook weg, ook als het wissen mislukt: dan gaat het plan niet mee, en wist de server het na de
 *    termijn.
 */
export async function trekProefplanIn(): Promise<void> {
  const sleutel = sleutelInGeheugen;
  if (sleutel === null) return;
  sleutelInGeheugen = null;
  const { error } = await proefplanDb().rpc('wis_proefplan', { p_sleutel: sleutel });
  if (error) reportError(error, 'proefplan.intrekken');
}

/** Zet het plan tijdelijk op de server. Alleen aanroepen na een tik op de bewaarknop. */
export async function bewaarProefplan(invoer: ProefplanInvoer): Promise<Resultaat<null>> {
  await trekProefplanIn();
  const { data, error } = await proefplanDb().rpc('bewaar_proefplan', {
    p_doel: invoer.doel,
    p_dagen: invoer.dagenPerWeek,
    p_drukte: invoer.drukte,
    p_ervaring: invoer.ervaring,
  });
  const antwoord = bewaardAntwoord.safeParse(data);
  if (error || !antwoord.success) {
    reportError(error ?? new Error('Onleesbaar antwoord'), 'proefplan.bewaar');
    return { ok: false, melding: t('proefplan.mee_mislukt') };
  }
  if (!antwoord.data.ok) {
    // ⚠️ De rem is van alle bezoekers samen, dus een volle rem raakt iedereen. Zonder deze melding ziet niemand dat.
    if (antwoord.data.reason === 'vol') reportError(new Error('De rem op proefplannen is vol'), 'proefplan.rem');
    return { ok: false, melding: antwoord.data.reason === 'vol' ? t('proefplan.mee_vol') : t('proefplan.mee_mislukt') };
  }
  sleutelInGeheugen = antwoord.data.sleutel;
  return { ok: true, waarde: null };
}

const wachtendAntwoord = z.object({
  id: z.uuid(),
  doel: z.string(),
  dagen: z.number(),
  drukte: z.string(),
  ervaring: z.string(),
  verloopt_op: z.string(),
});

export interface WachtendProefplan {
  readonly id: string;
  readonly invoer: ProefplanInvoer;
  readonly verlooptOp: string;
}

/** Het plan dat op dit account wacht, of `null`. */
export async function fetchMijnProefplan(): Promise<WachtendProefplan | null> {
  const { data, error } = await proefplanDb().rpc('mijn_proefplan', sleutelInGeheugen === null ? {} : { p_sleutel: sleutelInGeheugen });
  if (error) {
    reportError(error, 'proefplan.ophalen');
    throw new Error(t('proefplan.wacht_laden'));
  }
  // Vanaf hier hangt het plan aan dit account, of bestaat het niet meer. Een volgende gebruiker van deze pagina
  // hoort de sleutel niet te erven.
  sleutelInGeheugen = null;
  if (data === null) return null;
  const rij = wachtendAntwoord.safeParse(data);
  if (!rij.success) return null;
  const { id, doel, dagen, drukte, ervaring, verloopt_op } = rij.data;
  const invoer = proefplanInvoerSchema.safeParse({ doel, dagenPerWeek: dagen, drukte, ervaring });
  return invoer.success ? { id, invoer: invoer.data, verlooptOp: verloopt_op } : null;
}

/** Wist het plan van de server: na het aanmaken van het doel, of als de gebruiker het weggooit. */
export async function wisMijnProefplan(): Promise<Resultaat<null>> {
  const { error } = await proefplanDb().rpc('wis_mijn_proefplan');
  if (error) {
    reportError(error, 'proefplan.wissen');
    return { ok: false, melding: t('proefplan.wacht_wissen_mislukt') };
  }
  sleutelInGeheugen = null;
  return { ok: true, waarde: null };
}
