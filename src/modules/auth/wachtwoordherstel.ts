import { useSyncExternalStore } from 'react';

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

import { HERSTEL_PAD } from './herstelpaden';

export { HERSTEL_PAD, VERGETEN_PAD } from './herstelpaden';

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
  /** De link is in déze browser ingewisseld als herstel: auth-js meldde `PASSWORD_RECOVERY`. */
  readonly herstel: boolean;
  /** De link was verlopen of ongeldig (`error`, `error_code`). */
  readonly fout: boolean;
  /** Er kwam een code op het herstelpad binnen. Zonder sessie is hij elders aangevraagd. */
  readonly code: boolean;
}

/** Wat de adresbalk bij het laden van de bundel droeg. */
export interface Adresbalk {
  readonly hash: string;
  readonly zoek: string;
  readonly pad: string;
}

/**
 * Leest de adresbalk en of auth-js een herstel meldde. Puur, zodat de vormen te toetsen zijn.
 *
 * ⚠️⚠️ **Onder PKCE (QS8-1099) is `type=recovery` in de link geen bewijs meer, en dat was hij ook nooit.** De link
 *    eindigt nu op `?code=…`, zonder type. Het bewijs is de gebeurtenis `PASSWORD_RECOVERY`: die geeft auth-js alleen
 *    als de verifier in déze opslag met `/recovery` is opgeslagen, dus als déze browser het herstel aanvroeg
 *    (`getCodeChallengeAndMethod(…, isPasswordRecovery)` en `_exchangeCodeForSession` in auth-js 2.112.3). Een
 *    ingelogde gebruiker die `/wachtwoord-nieuw?code=x` met de hand opent, krijgt dus geen formulier, en een
 *    herstellink met andermans code (login-CSRF, QS8-1059) levert geen sessie op.
 *
 * ⚠️ De URL ná de inwisseling lezen (is de code weg?) is met opzet níét de toets: auth-js meldt de sessie vóór hij
 *    de code uit de adresbalk haalt, en dan hangt de uitkomst af van wanneer React rendert.
 */
export function herstelsignaalUit(adres: Adresbalk, herstelGemeld: boolean): Herstelsignaal {
  const delen = [adres.hash, adres.zoek].map((deel) => new URLSearchParams(deel.replace(/^[#?]/, '')));
  const fout = delen.some((p) => p.has('error') || p.has('error_code') || p.has('error_description'));
  const opHerstelpad = adres.pad.replace(/\/+$/, '') === HERSTEL_PAD;
  // ⚠️ Een `#access_token` uit een mail van vóór de overstap telt ook: auth-js neemt hem niet meer over, en dan is
  //    "vraag een nieuwe aan" het eerlijke antwoord (security-review QS8-1099, L4).
  const code = opHerstelpad && ((delen[1]?.get('code') ?? '') !== '' || delen[0]?.has('access_token') === true);
  return { herstel: code && herstelGemeld && !fout, fout, code: code && !fout };
}

function adresdeel(deel: 'hash' | 'search' | 'pathname'): string {
  if (typeof window === 'undefined') return '';
  const waarde: unknown = window.location?.[deel];
  return typeof waarde === 'string' ? waarde : '';
}

/**
 * Wat de link uit de mail in de adresbalk achterliet, gelezen bij het laden van de bundel.
 *
 * ⚠️ **Bij het laden en niet in het scherm.** `detectSessionInUrl` wisselt de code bij de eerste
 *    `supabase()`-aanroep in en haalt hem daarna uit de adresbalk. Het scherm komt pas na de routewacht.
 *
 * ⚠️ Alleen het afgeleide signaal, nooit de code zelf: een moduleconstante leeft zo lang als de app.
 */
const ADRES_BIJ_START = herstelsignaalUit(
  { hash: adresdeel('hash'), zoek: adresdeel('search'), pad: adresdeel('pathname') },
  true,
);

/**
 * Of auth-js in deze paginalading `PASSWORD_RECOVERY` meldde; gezet door `SessionProvider`.
 *
 * ⚠️ **Een kleine store en geen losse variabele (security-review QS8-1099, M3).** Het scherm moet opnieuw renderen
 *    als de melding binnenkomt, ook als die ná de sessie komt: dan verandert `session` niet meer, en zou een losse
 *    variabele die het scherm per render leest pas bij toeval gezien worden.
 */
let herstelGemeld = false;
const luisteraars = new Set<() => void>();

function zetHerstelmelding(waarde: boolean): void {
  if (herstelGemeld === waarde) return;
  herstelGemeld = waarde;
  for (const luisteraar of luisteraars) luisteraar();
}

/** `SessionProvider` roept dit aan bij de gebeurtenis `PASSWORD_RECOVERY`. */
export function meldHerstel(): void {
  zetHerstelmelding(true);
}

/**
 * Vergeet de melding: bij uitloggen, zodat wie daarna in hetzelfde tabblad inlogt geen formulier krijgt zonder herstel
 * (security-review QS8-1099, L1). Ook voor tests.
 */
export function vergeetHerstelmelding(): void {
  zetHerstelmelding(false);
}

/** Het signaal van deze paginalading. */
export function herstelsignaal(gemeld: boolean = herstelGemeld): Herstelsignaal {
  return { herstel: ADRES_BIJ_START.code && gemeld, fout: ADRES_BIJ_START.fout, code: ADRES_BIJ_START.code };
}

function abonneer(luisteraar: () => void): () => void {
  luisteraars.add(luisteraar);
  return () => luisteraars.delete(luisteraar);
}

/** Het signaal voor een scherm: rendert opnieuw zodra auth-js het herstel meldt of het vergeten wordt. */
export function useHerstelsignaal(): Herstelsignaal {
  return herstelsignaal(useSyncExternalStore(abonneer, () => herstelGemeld, () => herstelGemeld));
}

/** Wat het scherm voor een nieuw wachtwoord toont. */
export type Herstelstand = 'laden' | 'verlopen' | 'elders' | 'geen_link' | 'formulier';

/**
 * ⚠️ **Een sessie alleen is niet genoeg voor het formulier.** Zonder het
 *    herstelsignaal is dit een ingelogde gebruiker die de route met de hand
 *    opent, en dan is het geen herstel maar een wachtwoordwissel zonder het oude
 *    wachtwoord. Die staat de API toe, het scherm biedt hem niet aan.
 *
 * ⚠️ **`elders` is een code zonder sessie.** Onder PKCE is dat een link die in een andere browser of op een ander
 *    apparaat is aangevraagd (QS8-1099). De link is dan al verzilverd; een nieuwe aanvragen op dít apparaat werkt.
 */
export function herstelstand(stand: {
  readonly laadt: boolean;
  readonly heeftSessie: boolean;
  readonly signaal: Herstelsignaal;
}): Herstelstand {
  if (stand.signaal.fout) return 'verlopen';
  if (stand.laadt) return 'laden';
  if (stand.signaal.herstel) return stand.heeftSessie ? 'formulier' : 'verlopen';
  if (stand.signaal.code && !stand.heeftSessie) return 'elders';
  return 'geen_link';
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
