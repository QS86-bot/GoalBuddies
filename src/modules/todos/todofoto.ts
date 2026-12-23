import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { type Resultaat } from '../../shared/api';
import { t } from '../../shared/i18n';
import { now } from '../../shared/time';

import { maakTaak } from './api';
import {
  leesFotos,
  leesSpelden,
  schrijfFoto,
  schrijfSpeld,
  wisFoto,
  wisSpeld,
  type Plek,
} from './fotovelden';
import type { Schrijfuitkomst, TaakveldenDb } from './taakvelden';

/**
 * Foto's in To-do met actiepunten als spelden erop — QS8-901, migratie 0368.
 *
 * ⚠️ **De foto en de plek zijn altijd alleen van de eigenaar**, ook als de taak gedeeld is (besluit van Quinten,
 *    14-12-2026). De database is de grens: geen enkele policy op `todofotos`, `todo_fotos` of `todo_details` noemt een
 *    groep.
 */

/** ⚠️ Letterlijk, want `storage:controle` vindt alleen letterlijke namen. */
export const TODOFOTO_BUCKET = 'todofotos';

/** Een ondertekende URL werkt voor wie hem heeft. Een kwartier is genoeg om te prikken; daarna laadt het scherm opnieuw. */
export const TODOFOTO_GELDIGHEID_S = 900;

/** Een kopie van de emmer in 0368; `tests/beloftes/todofoto.test.ts` legt ze naast elkaar. */
export const TODOFOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const TODOFOTO_MAX_BYTES = 1_048_576;

/** Een kopie van `todo_fotos_plafond()` in 0368, alleen voor de melding. */
export const TODOFOTO_PLAFOND = 10;

const EXTENSIE: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface Todofoto {
  readonly id: string;
  readonly pad: string;
  /** Ondertekend, of `null` als dat niet lukte. Nooit het kale pad. */
  readonly url: string | null;
}

export interface Speld extends Plek {
  readonly taakId: string;
  readonly tekst: string;
  readonly af: boolean;
}

function db(): TaakveldenDb {
  return supabase() as unknown as TaakveldenDb;
}

export function todofotoPad(userId: string, mime: string): string {
  const uniek = `${now().getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${userId}/${uniek}.${EXTENSIE[mime] ?? 'jpg'}`;
}

/** Wat er mis is met dit bestand, of `null` als het door mag. */
export function keurTodofoto(bytes: number, mime: string): string | null {
  if (!(TODOFOTO_TYPES as readonly string[]).includes(mime)) return t('todofoto.type_niet_toegestaan');
  if (bytes > TODOFOTO_MAX_BYTES) return t('todofoto.te_groot');
  return null;
}

export async function fetchTodofotos(userId: string): Promise<readonly Todofoto[]> {
  const { data, error } = await leesFotos(db(), userId);
  if (error) {
    reportError(error, 'todofoto.list');
    throw new Error(t('todofoto.laden_mislukt'));
  }
  const rijen = data ?? [];
  const getekend = await teken(rijen.map((rij) => rij.pad));
  return rijen.map((rij) => ({ ...rij, url: getekend.get(rij.pad) ?? null }));
}

async function teken(paden: readonly string[]): Promise<ReadonlyMap<string, string>> {
  if (paden.length === 0) return new Map();
  const { data, error } = await supabase()
    .storage.from('todofotos')
    .createSignedUrls([...paden], TODOFOTO_GELDIGHEID_S);
  if (error) {
    reportError(error, 'todofoto.tekenen', { aantal: paden.length });
    return new Map();
  }
  const uit = new Map<string, string>();
  for (const rij of data ?? []) {
    if (rij.error === null && typeof rij.path === 'string' && typeof rij.signedUrl === 'string') {
      uit.set(rij.path, rij.signedUrl);
    }
  }
  return uit;
}

/**
 * Bewaart een foto: eerst het bestand, dan de rij.
 *
 * ⚠️ Lukt de rij niet, dan gaat het bestand meteen weer weg. Lukt dat ook niet, dan wist de opruimpas het na een dag
 *    (`verlopen_todofotos()`).
 */
export async function bewaarTodofoto(
  userId: string,
  bestand: { readonly data: Uint8Array; readonly mime: string },
): Promise<Resultaat<string>> {
  const bezwaar = keurTodofoto(bestand.data.byteLength, bestand.mime);
  if (bezwaar !== null) return { ok: false, melding: bezwaar };

  const pad = todofotoPad(userId, bestand.mime);
  const gezet = await supabase()
    .storage.from('todofotos')
    .upload(pad, bestand.data, { contentType: bestand.mime, upsert: false });
  if (gezet.error) {
    reportError(gezet.error, 'todofoto.upload');
    const rem = /Te veel foto/.test(gezet.error.message ?? '');
    return { ok: false, melding: t(rem ? 'todofoto.rem_bereikt' : 'todofoto.bewaren_mislukt') };
  }

  const { data, error } = await schrijfFoto(db(), userId, pad);
  if (error || data === null) {
    // ⚠️ Alleen als de database echt weigerde. Viel het antwoord weg, dan kan de rij er staan; `rollover` ruimt een
    //    bestand zonder rij na een dag op.
    if (error?.code) await verwijderBestand(pad);
    const vol = /Te veel foto/.test(error?.message ?? '');
    if (!vol) reportError(error, 'todofoto.rij');
    return { ok: false, melding: vol ? t('todofoto.vol', { max: TODOFOTO_PLAFOND }) : t('todofoto.bewaren_mislukt') };
  }
  return { ok: true, waarde: data.id };
}

/** Verwijdert de foto. De taken blijven; alleen hun speld verdwijnt. */
export async function verwijderTodofoto(foto: Pick<Todofoto, 'id' | 'pad'>): Promise<Resultaat<true>> {
  const uit = await wisFoto(db(), foto.id);
  if (!uit.ok) return mislukt(uit, 'todofoto.delete', 'todofoto.verwijderen_mislukt');
  await verwijderBestand(foto.pad);
  return { ok: true, waarde: true };
}

/** Faalt stil voor de gebruiker: de rij is al weg, en de opruimpas haalt het bestand op. */
async function verwijderBestand(pad: string): Promise<void> {
  const { error } = await supabase().storage.from('todofotos').remove([pad]);
  if (error) reportError(error, 'todofoto.bestand');
}

export async function fetchSpelden(fotoId: string): Promise<readonly Speld[]> {
  const { data, error } = await leesSpelden(db(), fotoId);
  if (error) {
    reportError(error, 'todofoto.spelden');
    throw new Error(t('todofoto.laden_mislukt'));
  }
  return (data ?? []).map((rij) => ({
    taakId: rij.todo_id,
    x: Number(rij.speld_x),
    y: Number(rij.speld_y),
    tekst: rij.todo_items.body,
    af: rij.todo_items.done_at !== null,
  }));
}

/** Zet een bestaande taak op de foto, of verzet zijn speld. */
export async function prikTaak(
  sleutel: { readonly taakId: string; readonly userId: string },
  fotoId: string,
  plek: Plek,
): Promise<Resultaat<true>> {
  const uit = await schrijfSpeld(db(), sleutel, { fotoId, x: plek.x, y: plek.y });
  return uit.ok ? { ok: true, waarde: true } : mislukt(uit, 'todofoto.prik', 'todofoto.prikken_mislukt');
}

/**
 * Een nieuw actiepunt met een speld.
 *
 * ⚠️ Twee verzoeken. Lukt alleen het eerste, dan staat de taak in To-do zonder speld, en dat zegt de melding.
 */
export async function prikNieuw(
  userId: string,
  tekst: string,
  fotoId: string,
  plek: Plek,
): Promise<Resultaat<true>> {
  const taak = await maakTaak(userId, { body: tekst });
  if (!taak.ok) return taak;
  const speld = await prikTaak({ taakId: taak.waarde.id, userId }, fotoId, plek);
  return speld.ok ? speld : { ok: false, melding: t('todofoto.alleen_taak') };
}

export async function haalVanFoto(taakId: string): Promise<Resultaat<true>> {
  const uit = await wisSpeld(db(), taakId);
  return uit.ok ? { ok: true, waarde: true } : mislukt(uit, 'todofoto.los', 'todofoto.losmaken_mislukt');
}

function mislukt(
  uit: Extract<Schrijfuitkomst, { ok: false }>,
  waar: string,
  sleutel: 'todofoto.verwijderen_mislukt' | 'todofoto.prikken_mislukt' | 'todofoto.losmaken_mislukt',
): Resultaat<never> {
  reportError(uit.fout ?? new Error('geen rij geraakt'), waar);
  return { ok: false, melding: t(sleutel) };
}
