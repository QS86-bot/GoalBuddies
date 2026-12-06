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

/** Wat `neem_uurjob_slot()` teruggaf: het slot, of een fout van de rpc. */
export type Slotuitkomst = { readonly genomen: boolean } | { readonly fout: true };

export type Slotbesluit =
  | { readonly draai: true; readonly meldFout: boolean }
  | { readonly draai: false; readonly status: 200; readonly overgeslagen: 'te_vroeg' | 'loopt_al' }
  | { readonly draai: false; readonly status: 503; readonly code: 'slot_onbekend' };

/**
 * Mag deze run doorgaan, gegeven het slot? — QS8-839.
 *
 * ⚠️⚠️ **Een slot dat niet te nemen is, sluit de cron-weg en niet de GitHub-weg.**
 *    Bij rollover en notificaties draait een run zonder slot gewoon door
 *    (`slotVrij()` geeft dan `true`): het slot beschermt daar alleen tegen
 *    gelijktijdigheid. Bij `koppelen` is het slot óók de minimumpauze (0346, 50
 *    minuten), en die is er juist voor de cron-weg: wie het cron-geheim uit Vault
 *    haalt, mag de groepen niet naar drie duwen door de pas elke minuut te
 *    starten. Een fout van het slot (de migratie staat er nog niet, een
 *    hapering) mag die rem niet stil weghalen. Een service-role-aanroep kan alles
 *    al; die draait door en meldt het.
 *
 * `metPauze` is waar voor een job waarvan het slot ook een pauze is; dan heet een
 * bezet slot `te_vroeg`, anders `loopt_al`.
 */
export function naSlot(aanroeper: Aanroeper, slot: Slotuitkomst, metPauze: boolean): Slotbesluit {
  if ('fout' in slot) {
    if (metPauze && aanroeper === 'cron') return { draai: false, status: 503, code: 'slot_onbekend' };
    return { draai: true, meldFout: true };
  }
  if (slot.genomen) return { draai: true, meldFout: false };
  return { draai: false, status: 200, overgeslagen: metPauze ? 'te_vroeg' : 'loopt_al' };
}
