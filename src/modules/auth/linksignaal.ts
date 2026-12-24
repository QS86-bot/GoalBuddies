import { useEffect, useState } from 'react';

import { HERSTEL_PAD } from './herstelpaden';

/**
 * Wat een link uit een mail van Supabase in de adresbalk achterliet — QS8-1070.
 *
 * GoTrue stuurt na `/verify` door naar de Site URL, met de uitkomst in de hash:
 *
 *   - gelukt:  `#access_token=…&refresh_token=…&type=signup`
 *   - mislukt: `#error=access_denied&error_code=otp_expired&error_description=…`
 *
 * 📏 Gemeten op 24-12-2026 in de auth-logs van productie: dezelfde link werd binnen
 *    achttien seconden twee keer geopend. De eerste klik bevestigde het adres, de
 *    tweede kreeg "One-time token not found". Een mailscanner (Microsoft Safe Links)
 *    kan de eerste klik ook zijn. Zonder dit signaal kwam de tweede klik stil op
 *    `/aanmelden` terecht, en de eerste zonder enige bevestiging in de onboarding.
 *
 * ⚠️ **Een foute link op het herstelpad is niet van ons.** Die toont
 *    `/wachtwoord-nieuw` zelf (`herstelstand()`); hier telt hij niet mee, anders
 *    staat dezelfde fout twee keer in beeld.
 *
 * ⚠️ Alleen booleans, nooit de hash: die draagt het access- en het refresh-token,
 *    en deze constante leeft zo lang als de app. Zelfde vorm als
 *    `SIGNAAL_BIJ_START` in `wachtwoordherstel.ts`.
 */
export interface Linksignaal {
  /** Een aanmelding is net bevestigd (`type=signup` met een token). */
  readonly bevestigd: boolean;
  /** Een link uit een mail werkte niet: al gebruikt, verlopen of ongeldig. */
  readonly mislukt: boolean;
}

/** Leest een hash en het pad. Puur, zodat elke vorm los te toetsen is. */
export function linksignaalUit(hash: string, pad: string): Linksignaal {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const fout = params.has('error') || params.has('error_code') || params.has('error_description');
  const bevestigd = !fout && params.get('type') === 'signup' && params.has('access_token');
  const opHerstelpad = pad.replace(/\/+$/, '') === HERSTEL_PAD;
  return { bevestigd, mislukt: fout && !opHerstelpad };
}

function adres(): { hash: string; pad: string } {
  if (typeof window === 'undefined') return { hash: '', pad: '' };
  const hash: unknown = window.location?.hash;
  const pad: unknown = window.location?.pathname;
  return { hash: typeof hash === 'string' ? hash : '', pad: typeof pad === 'string' ? pad : '' };
}

/**
 * ⚠️ **Bij het laden van de bundel en niet in een scherm.** `detectSessionInUrl`
 *    wist de hash na een geslaagde link, en de routewacht stuurt door met
 *    `router.replace`, die de hash niet meeneemt. Tegen de tijd dat de onboarding of
 *    `/aanmelden` in beeld is, staat er niets meer in de adresbalk.
 */
let signaal: Linksignaal = (() => {
  const { hash, pad } = adres();
  return linksignaalUit(hash, pad);
})();

/**
 * Het signaal is gezien. Een scherm houdt zijn eigen kopie in `useState`; dit zorgt
 * dat het na uitloggen in dezelfde paginalading niet opnieuw verschijnt.
 */
export function vergeetLinksignaal(deel: keyof Linksignaal): void {
  signaal = { ...signaal, [deel]: false };
}

/**
 * Of dit scherm het signaal moet tonen. Leest het één keer en vergeet het daarna.
 *
 * ⚠️ **Elk scherm vergeet alleen zijn eigen deel.** `/aanmelden` toont `mislukt`, de
 *    onboarding `bevestigd`. Vergat een scherm dat heel even in beeld was beide, dan
 *    was de melding weg voordat het scherm dat hem toont er was.
 */
export function useLinksignaal(deel: keyof Linksignaal): boolean {
  const [aan] = useState(() => signaal[deel]);
  useEffect(() => {
    if (aan) vergeetLinksignaal(deel);
  }, [aan, deel]);
  return aan;
}
