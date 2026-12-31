import { useEffect, useState } from 'react';

import { HERSTEL_PAD } from './herstelpaden';

/**
 * Wat een link uit een mail van Supabase in de adresbalk achterliet — QS8-1070, en
 * sinds QS8-1099 onder PKCE.
 *
 * GoTrue verzilvert de link bij `/verify` en stuurt daarna door naar het terugkeeradres:
 *
 *   - gelukt:  `?code=…` (en het label `link=aanmelding` dat `aanmeldRedirect()` meegaf)
 *   - mislukt: `#error=access_denied&error_code=otp_expired&error_description=…`
 *     (de fout staat óók in de query, maar de hash blijft; `prepErrorRedirectURL`)
 *
 * ⚠️⚠️ **Een code is pas een sessie in de browser die hem aanvroeg.** De code-verifier
 *    staat in de opslag van die browser. Opent iemand de link ergens anders, dan doet
 *    auth-js stil niets: `_isPKCECallback()` ziet geen verifier en laat de code staan.
 *    Bij een aanmelding is het adres dan wél bevestigd: GoTrue bevestigt vóór hij de
 *    code uitgeeft (`verifyGet` in `verify.go`). Dat is `elders`, en het scherm zegt het.
 *    Een link met andermans code (login-CSRF) komt precies zo binnen en doet dus ook
 *    niets; dat is waar PKCE voor is.
 *
 * 📏 Gemeten op 24-12-2026 in de auth-logs van productie: dezelfde link werd binnen
 *    achttien seconden twee keer geopend. De eerste klik bevestigde het adres, de
 *    tweede kreeg "One-time token not found". Een mailscanner (Microsoft Safe Links)
 *    kan de eerste klik ook zijn.
 *
 * ⚠️ **Een link op het herstelpad is niet van ons.** Die toont `/wachtwoord-nieuw`
 *    zelf (`herstelstand()`); hier telt hij niet mee, anders staat hij twee keer in beeld.
 *
 * ⚠️ Alleen booleans, nooit de code of de hash: deze constante leeft zo lang als de
 *    app. Zelfde vorm als `SIGNAAL_BIJ_START` in `wachtwoordherstel.ts`.
 */
export interface Linksignaal {
  /** Een aanmelding is bevestigd en de code kwam terug met het label van `aanmeldRedirect()`. */
  readonly bevestigd: boolean;
  /** Een link uit een mail werkte niet: al gebruikt, verlopen of ongeldig. */
  readonly mislukt: boolean;
  /**
   * Er kwam een code binnen. Levert hij geen sessie op, dan is hij in een andere browser
   * aangevraagd. `SessionProvider` vergeet dit deel zodra er een sessie is.
   */
  readonly elders: boolean;
}

/** Het label dat een aanmeldlink terugbrengt; `aanmeldRedirect()` zet het. */
export const AANMELDLABEL = 'aanmelding' as const;

/**
 * Waar de bevestigingsmail naar terugkeert: de app, met een label. Zelfde host als de
 * Site URL, dus altijd toegestaan (`IsRedirectURLValid` in GoTrue), los van de lijst.
 */
export function aanmeldRedirect(appUrl: string): string {
  return `${appUrl.replace(/\/+$/, '')}/?link=${AANMELDLABEL}`;
}

/** Leest de hash, de query en het pad. Puur, zodat elke vorm los te toetsen is. */
export function linksignaalUit(hash: string, pad: string, zoek = ''): Linksignaal {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const query = new URLSearchParams(zoek.replace(/^\?/, ''));
  const fout = [params, query].some((p) => p.has('error') || p.has('error_code') || p.has('error_description'));
  const opHerstelpad = pad.replace(/\/+$/, '') === HERSTEL_PAD;
  // ⚠️ Een `#access_token` uit een mail van vóór de overstap op PKCE telt als een code die hier niets opleverde: auth-js
  //    neemt hem niet meer over, en het adres is wel bevestigd (security-review QS8-1099, L4).
  const code = !fout && !opHerstelpad && ((query.get('code') ?? '') !== '' || params.has('access_token'));
  return {
    bevestigd: code && query.get('link') === AANMELDLABEL,
    mislukt: fout && !opHerstelpad,
    elders: code,
  };
}

function adres(): { hash: string; pad: string; zoek: string } {
  if (typeof window === 'undefined') return { hash: '', pad: '', zoek: '' };
  const tekst = (waarde: unknown): string => (typeof waarde === 'string' ? waarde : '');
  return { hash: tekst(window.location?.hash), pad: tekst(window.location?.pathname), zoek: tekst(window.location?.search) };
}

/**
 * ⚠️ **Bij het laden van de bundel en niet in een scherm.** `detectSessionInUrl`
 *    haalt de code na een geslaagde inwisseling uit de query, en de routewacht stuurt door met
 *    `router.replace`, die de hash niet meeneemt. Tegen de tijd dat de onboarding of
 *    `/aanmelden` in beeld is, staat er niets meer in de adresbalk.
 */
let signaal: Linksignaal = (() => {
  const { hash, pad, zoek } = adres();
  return linksignaalUit(hash, pad, zoek);
})();

/**
 * Het signaal is gezien. Een scherm houdt zijn eigen kopie in `useState`; dit zorgt
 * dat het na uitloggen in dezelfde paginalading niet opnieuw verschijnt.
 */
export function vergeetLinksignaal(deel: keyof Linksignaal): void {
  signaal = { ...signaal, [deel]: false };
}

/** Het signaal van deze paginalading, zoals het nu staat. */
export function leesLinksignaal(deel: keyof Linksignaal): boolean {
  return signaal[deel];
}

/**
 * Of dit scherm het signaal moet tonen. Leest het één keer en vergeet het daarna.
 *
 * ⚠️ **Elk scherm vergeet alleen zijn eigen deel.** `/aanmelden` toont `mislukt`, de
 *    onboarding `bevestigd`. Vergat een scherm dat heel even in beeld was beide, dan
 *    was de melding weg voordat het scherm dat hem toont er was.
 */
export function useLinksignaal(deel: keyof Linksignaal): boolean {
  const [aan] = useState(() => leesLinksignaal(deel));
  useEffect(() => {
    if (aan) vergeetLinksignaal(deel);
  }, [aan, deel]);
  return aan;
}
