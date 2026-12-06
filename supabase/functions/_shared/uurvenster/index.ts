// ⚠️ GEGENEREERD BESTAND — niet met de hand bewerken.
//
// Kopie van src/shared/uurvenster, gemaakt door `npm run edge:sync`.
// Bewerk het origineel en draai het script opnieuw; een wijziging hier gaat
// verloren en, erger, laat de app en de jobs met verschillende regels werken.

/**
 * Het uurvenster van de uurjobs sluiten na een volledige run — QS8-846, migratie 0349.
 *
 * ⚠️⚠️ **Het slot van 0345 was een huur van 300 s en geen uurvenster.** Het hield
 *    runs tegen die tegelijk liepen, niet een run die ná de eerste kwam in
 *    hetzelfde uur: het reservenet van GitHub na `pg_cron`, of wie het cron-geheim
 *    heeft, elke 301 s. Sinds 0349 laat `neem_uurjob_slot()` geen run meer toe in
 *    een UTC-uur waarvan het venster dicht is, en dit sluit het.
 *
 * ⚠️ **Alleen na een volledige run.** Een afgekapte run (`volledig: false`) of een
 *    run die op een fout stukliep, laat het uur open: na de huur mag een volgende
 *    aanroep in hetzelfde uur het werk alsnog doen. Sloot het venster al bij het
 *    nemen van het slot, dan miste dat uur zijn werk.
 *
 * ⚠️ **Een fout bij het sluiten breekt de run niet.** Het werk is dan al gedaan; het
 *    gevolg is dat een tweede run in dit uur niet tegengehouden wordt, en dat is de
 *    toestand van vóór 0349. De functie meldt het en antwoordt zoals ze zou doen.
 *
 * Puur en zonder Deno-API's, zodat vitest hem hier toetst; `npm run edge:sync`
 * zet een kopie in `supabase/functions/_shared/uurvenster/`.
 */

/** De RPC uit 0349. */
export const VENSTERFUNCTIE = 'sluit_uurjob_venster';

/** Hoe lang een run op het sluiten wacht (onwrikbare regel 14: elke externe call een timeout). */
export const VENSTER_TERMIJN_MS = 10_000;

export type Uurjob = 'rollover' | 'notificaties' | 'koppelen';

/**
 * - `gesloten`: het venster van deze run is nu dicht.
 * - `was_dicht`: er veranderde niets (al dicht, of nooit een slot genomen).
 * - `niet_volledig`: de run was niet volledig; het venster blijft open.
 * - `zonder_venster`: de RPC bestaat niet (vóór 0349, of na een rollback).
 * - `fout`: de RPC bestaat en faalde, of antwoordde niet op tijd.
 */
export type Venster = 'gesloten' | 'was_dicht' | 'niet_volledig' | 'zonder_venster' | 'fout';

interface RpcAntwoord {
  readonly data: unknown;
  readonly error: { readonly code?: string | undefined; readonly message?: string | undefined } | null;
}

/** Wat een Edge Function nodig heeft om de RPC aan te roepen; de Supabase-client voldoet. */
export interface VensterKlant {
  rpc(naam: typeof VENSTERFUNCTIE, args: { p_job: Uurjob }): PromiseLike<RpcAntwoord>;
}

/** Wat het antwoord van `sluit_uurjob_venster()` betekent. */
export function vensterUit(antwoord: RpcAntwoord): Exclude<Venster, 'niet_volledig'> {
  const fout = antwoord.error;
  if (fout) {
    // Zelfde toets als `slotUit()` (QS8-842): alleen `PGRST202` mét de functienaam
    // betekent dat de RPC er niet is; elke andere fout is een hapering.
    const ontbreekt = fout.code === 'PGRST202' && (fout.message ?? '').includes(VENSTERFUNCTIE);
    return ontbreekt ? 'zonder_venster' : 'fout';
  }
  return antwoord.data === true ? 'gesloten' : 'was_dicht';
}

async function binnenTermijn(antwoord: PromiseLike<RpcAntwoord>, ms: number): Promise<RpcAntwoord> {
  let klok: ReturnType<typeof setTimeout> | undefined;
  const verlopen = new Promise<RpcAntwoord>((klaar) => {
    klok = setTimeout(() => klaar({ data: null, error: { code: 'venster_termijn', message: `geen antwoord binnen ${ms} ms` } }), ms);
  });
  try {
    return await Promise.race([antwoord, verlopen]);
  } finally {
    clearTimeout(klok);
  }
}

/**
 * Sluit het venster als de run volledig was. Roept de RPC níet aan bij een
 * onvolledige run: dan blijft het uur open voor een herkansing.
 *
 * `melden` krijgt de fout en een code (`<job>_venster_fout` of
 * `<job>_venster_onbekend`); hij wordt afgewacht vóór deze functie terugkeert.
 */
export async function sluitVenster(
  klant: VensterKlant,
  job: Uurjob,
  volledig: boolean,
  melden: (fout: unknown, code: string) => Promise<void>,
  ms = VENSTER_TERMIJN_MS,
): Promise<Venster> {
  if (volledig !== true) return 'niet_volledig';
  // ⚠️ De naam letterlijk en niet via `VENSTERFUNCTIE`: `keten:controle` zoekt een
  //    letterlijke `.rpc('…')` om te weten dat de functie een aanroeper heeft.
  const antwoord = await binnenTermijn(klant.rpc('sluit_uurjob_venster', { p_job: job }), ms);
  const venster = vensterUit(antwoord);
  if (venster === 'fout') await melden(antwoord.error, `${job}_venster_fout`);
  if (venster === 'zonder_venster') await melden(antwoord.error, `${job}_venster_onbekend`);
  return venster;
}
