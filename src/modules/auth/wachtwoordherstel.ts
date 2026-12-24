import { isAuthApiError, isAuthRetryableFetchError, isAuthSessionMissingError } from '@supabase/supabase-js';

import { clientEnv } from '../../lib/env';
import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { invoerfout } from '../../shared/api';
import { t } from '../../shared/i18n';
import { now } from '../../shared/time';

import type { Uitkomst } from './api';
import { emailSchema, wachtwoordSchema } from './schemas';

/**
 * Wachtwoord vergeten — QS8-1059.
 *
 * Twee stappen: een herstelmail aanvragen (`vraagHerstelAan`) en, na de link uit
 * die mail, een nieuw wachtwoord instellen (`stelNieuwWachtwoordIn`).
 *
 * ⚠️⚠️ **Het aanvragen verraadt nooit of een adres een account heeft.** Dat is de
 *    belofte van dit bestand, en hij is scherper dan "toon dezelfde tekst". GoTrue
 *    antwoordt voor een onbekend adres met een 200 en stuurt niets; voor een
 *    bekend adres kán hij falen op manieren die een onbekend adres nooit raakt:
 *    de rem van zestig seconden per adres (`over_email_send_rate_limit`, een 429)
 *    en een mislukte verzending (een 500). Wie die fouten doorgeeft, maakt van
 *    twee klikken een adrestoets. Daarom krijgt **elk antwoord van de server** de
 *    neutrale bevestiging, en is het enige dat de gebruiker als fout ziet wat
 *    nooit van het adres afhangt: een ongeldig adres (dat toetst de client zelf)
 *    en geen verbinding (er kwam geen antwoord). De serverfout gaat naar Sentry,
 *    niet naar het scherm. De toets staat in `wachtwoordherstel.test.ts`.
 *
 * ⚠️ **De prijs daarvan staat in de bevestiging zelf.** De ingebouwde mailer van
 *    Supabase (gratis tier) verstuurt maar een paar mails per uur voor het hele
 *    project. Loopt die vol, dan zegt het scherm toch "je krijgt een mail". De
 *    tweede zin van de bevestiging (`auth.herstel.geen_mail`) zegt daarom wat je
 *    dan doet, zonder iets over het adres te zeggen.
 */

/** De route waar de link uit de herstelmail op uitkomt. */
export const HERSTEL_PAD = '/wachtwoord-nieuw' as const;

/** Het aanvraagscherm, voor de link op het inlogscherm. */
export const VERGETEN_PAD = '/wachtwoord-vergeten' as const;

/**
 * De client-rem tegen herhaald klikken (onwrikbare regel 5). Zestig seconden,
 * gelijk aan de rem die GoTrue per adres houdt: sneller opnieuw aanvragen levert
 * daar toch niets op.
 *
 * ⚠️ Dit is gebruiksgemak en geen grens: wie de bundel omzeilt praat rechtstreeks
 *    met `/auth/v1/recover`. De grens is de rate limit van Supabase Auth zelf.
 */
export const HERSTEL_WACHTTIJD_MS = 60_000;

/**
 * Waar `redirectTo` naar wijst: het publieke adres van de app plus `HERSTEL_PAD`.
 *
 * ⚠️ Supabase volgt dit adres alleen als het in de Redirect-URL-allowlist van het
 *    dashboard staat (QS8-141, Quinten); anders valt hij terug op de Site URL.
 */
export function herstelRedirect(appUrl: string): string {
  return `${appUrl.replace(/\/+$/, '')}${HERSTEL_PAD}`;
}

/** Hoeveel milliseconden de knop nog op slot zit, of 0. */
export function wachttijdOver(laatste: number | null, nu: number): number {
  if (laatste === null) return 0;
  return Math.max(0, laatste + HERSTEL_WACHTTIJD_MS - nu);
}

/**
 * Het moment van de laatste aanvraag, op moduleniveau en niet in het scherm: wie
 * terug navigeert en het scherm opnieuw opent, houdt dezelfde rem.
 */
let laatsteAanvraag: number | null = null;

/** Alleen voor tests. */
export function vergeetLaatsteAanvraag(): void {
  laatsteAanvraag = null;
}

/** De resterende wachttijd voor de knop. */
export function herstelWachttijd(nu: number = now().getTime()): number {
  return wachttijdOver(laatsteAanvraag, nu);
}

/**
 * Vraagt een herstelmail aan.
 *
 * `ok: true` betekent "het verzoek is afgehandeld", niet "er is een mail
 * verstuurd" — zie de kop van dit bestand.
 */
/**
 * Hoe lang een verzoek mag duren voordat een mislukking geen "geen verbinding" meer
 * is maar een neutrale bevestiging — security-review QS8-1059.
 *
 * ⚠️ GoTrue verstuurt de mail binnen het verzoek, en alleen voor een bekend adres.
 *    Een trage mailer laat dus alleen een bekend adres tegen de timeout van
 *    `fetchMetTimeout` (15 s) lopen, en dat komt hier terug als status 0, precies
 *    als een verbroken verbinding. Echt offline faalt `fetch` vrijwel meteen; een
 *    mislukking na deze tijd behandelen we daarom als een antwoord.
 */
export const SNEL_MISLUKT_MS = 5_000;

/**
 * Of een mislukte aanvraag als "geen verbinding" getoond mag worden. Alleen als er
 * gegarandeerd geen antwoord van de server was: status 0, en snel.
 *
 * ⚠️⚠️ **Niet `isAuthRetryableFetchError()` alleen.** auth-js maakt van élke 500–504
 *    en 520–530 een `AuthRetryableFetchError` met die status (`lib/fetch.js`,
 *    `NETWORK_ERROR_CODES`). "Error sending recovery email" is een 500 die alleen
 *    een bekend adres raakt; met de kale toets werd dat "geen verbinding", en
 *    daarmee een adrestoets. Gevonden door de security-review van QS8-1059.
 */
export function isZekerGeenVerbinding(fout: unknown, duurMs: number): boolean {
  return isAuthRetryableFetchError(fout) && fout.status === 0 && duurMs < SNEL_MISLUKT_MS;
}

/**
 * Of een mislukte aanvraag de rem per IP is, en dus een eigen wachtzin mag krijgen — QS8-1071.
 *
 * ⚠️⚠️ **Alleen `over_request_rate_limit`, nooit elke 429.** 📏 Gemeten in de GoTrue-bron
 *    (`internal/api/recover.go` en `mail.go`): voor een onbekend adres geeft `/recover`
 *    meteen 200, vóór er een limiet getoetst wordt. Alleen een bekend adres loopt tegen
 *    de limiet per gebruiker (60 s) en het mailquotum van het project (2 per uur), en
 *    allebei heten ze `over_email_send_rate_limit`. Kreeg die een eigen zin, dan was het
 *    scherm een adrestoets: zet het quotum vol met je eigen adres, en elk adres dat de
 *    wachtzin geeft bestaat (supabase/auth#2398). De limiet per IP geldt vóór het
 *    opzoeken van het adres en zegt er dus niets over. Besluit van Quinten, 24-12-2026,
 *    als reactie op QS8-1071.
 */
export function isRemPerIp(fout: unknown): boolean {
  return isAuthApiError(fout) && fout.status === 429 && fout.code === 'over_request_rate_limit';
}

export async function vraagHerstelAan(
  email: string,
  nu: number = now().getTime(),
  klok: () => number = () => now().getTime(),
): Promise<Uitkomst> {
  const gevalideerd = emailSchema.safeParse(email);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('auth.fout.invoer')), veld: 'email' };
  }

  if (wachttijdOver(laatsteAanvraag, nu) > 0) {
    return { ok: false, melding: t('auth.herstel.wacht') };
  }

  const begin = klok();
  const { error } = await supabase().auth.resetPasswordForEmail(gevalideerd.data, {
    redirectTo: herstelRedirect(clientEnv().appUrl),
  });

  if (error) {
    reportError(error, 'auth.resetPassword');
    // ⚠️ Alleen "geen antwoord" en de rem per IP zijn een fout voor de gebruiker. Elk
    //    ander antwoord van de server, ook een 429 per adres of een 500, krijgt de
    //    neutrale bevestiging.
    if (isZekerGeenVerbinding(error, klok() - begin)) {
      return { ok: false, melding: t('auth.fout.geen_verbinding') };
    }
    if (isRemPerIp(error)) return { ok: false, melding: t('auth.herstel.te_vaak') };
  }

  laatsteAanvraag = nu;
  return { ok: true };
}

export interface Herstelsignaal {
  /** De link kwam als herstellink binnen (`type=recovery`). */
  readonly herstel: boolean;
  /** De link was verlopen of ongeldig (`error`, `error_code`). */
  readonly fout: boolean;
}

/** Leest een URL-hash of querystring. Puur, zodat de vormen te toetsen zijn. */
export function herstelsignaalUit(...delen: readonly string[]): Herstelsignaal {
  let herstel = false;
  let fout = false;
  for (const deel of delen) {
    const params = new URLSearchParams(deel.replace(/^[#?]/, ''));
    if (params.get('type') === 'recovery') herstel = true;
    if (params.has('error') || params.has('error_code') || params.has('error_description')) fout = true;
  }
  return { herstel, fout };
}

function adresdeel(deel: 'hash' | 'search'): string {
  if (typeof window === 'undefined') return '';
  const waarde: unknown = window.location?.[deel];
  return typeof waarde === 'string' ? waarde : '';
}

/**
 * Wat de link uit de mail in de adresbalk achterliet, gelezen bij het laden van
 * de bundel.
 *
 * ⚠️ **Bij het laden en niet in het scherm.** `detectSessionInUrl` leest de hash
 *    bij de eerste `supabase()`-aanroep en wist hem na een geslaagde link
 *    (`window.location.hash = ''`). Het scherm komt pas na de routewacht, en dan
 *    is `type=recovery` weg. Een foute link laat GoTrue wél staan.
 *
 * ⚠️ Alleen het afgeleide signaal, nooit de hash zelf: die draagt het access- en
 *    refresh-token, en een moduleconstante leeft zo lang als de app (security-review).
 */
const SIGNAAL_BIJ_START: Herstelsignaal = herstelsignaalUit(adresdeel('hash'));

/** Het signaal van deze paginalading. */
export function herstelsignaal(): Herstelsignaal {
  const nu = herstelsignaalUit(adresdeel('hash'), adresdeel('search'));
  return { herstel: SIGNAAL_BIJ_START.herstel || nu.herstel, fout: SIGNAAL_BIJ_START.fout || nu.fout };
}

/** Wat het scherm voor een nieuw wachtwoord toont. */
export type Herstelstand = 'laden' | 'verlopen' | 'geen_link' | 'formulier';

/**
 * ⚠️ **Een sessie alleen is niet genoeg voor het formulier.** Zonder het
 *    herstelsignaal is dit een ingelogde gebruiker die de route met de hand
 *    opent, en dan is het geen herstel maar een wachtwoordwissel zonder het oude
 *    wachtwoord. Die staat de API toe, het scherm biedt hem niet aan.
 */
export function herstelstand(stand: {
  readonly laadt: boolean;
  readonly heeftSessie: boolean;
  readonly signaal: Herstelsignaal;
}): Herstelstand {
  if (stand.signaal.fout) return 'verlopen';
  if (stand.laadt) return 'laden';
  if (!stand.signaal.herstel) return 'geen_link';
  return stand.heeftSessie ? 'formulier' : 'verlopen';
}

/** Vertaalt een fout van `updateUser`. Puur, net als `vertaal()` in `api.ts`. */
export function herstelfout(fout: unknown): Omit<Extract<Uitkomst, { ok: false }>, 'ok'> {
  if (isAuthSessionMissingError(fout)) return { melding: t('auth.herstel.verlopen_tekst') };
  if (isAuthRetryableFetchError(fout)) return { melding: t('auth.fout.geen_verbinding') };
  const m = fout instanceof Error ? fout.message.toLowerCase() : '';
  if (m.includes('different from the old')) return { melding: t('auth.herstel.zelfde'), veld: 'wachtwoord' };
  if (m.includes('longer than')) return { melding: t('validatie.wachtwoord_lang'), veld: 'wachtwoord' };
  if (m.includes('session') || m.includes('expired') || m.includes('jwt')) {
    return { melding: t('auth.herstel.verlopen_tekst') };
  }
  if (m.includes('password')) return { melding: t('auth.fout.zwak_wachtwoord'), veld: 'wachtwoord' };
  if (m.includes('rate limit') || m.includes('too many')) return { melding: t('auth.fout.te_vaak') };
  return { melding: t('auth.fout.algemeen') };
}

/** Stelt het nieuwe wachtwoord in, met dezelfde eisen als bij het aanmelden. */
export async function stelNieuwWachtwoordIn(wachtwoord: string): Promise<Uitkomst> {
  const gevalideerd = wachtwoordSchema.safeParse(wachtwoord);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('auth.fout.invoer')), veld: 'wachtwoord' };
  }

  const { error } = await supabase().auth.updateUser({ password: gevalideerd.data });
  if (error) {
    reportError(error, 'auth.updatePassword');
    return { ok: false, ...herstelfout(error) };
  }

  // ⚠️ Wie zijn wachtwoord herstelt, doet dat vaak omdat iemand anders erin zat, en
  //    `updateUser` trekt geen refresh tokens in. Dus de andere sessies eruit; deze
  //    blijft (security-review QS8-1059). Mislukt dat, dan staat het wachtwoord
  //    wél: dat melden we niet als mislukt, maar wel aan Sentry.
  const { error: uitlogfout } = await supabase().auth.signOut({ scope: 'others' });
  if (uitlogfout) reportError(uitlogfout, 'auth.signOutOthers');
  return { ok: true };
}
