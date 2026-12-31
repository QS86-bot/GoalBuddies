import { clientEnv } from '../../lib/env';
import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { invoerfout } from '../../shared/api';
import { t } from '../../shared/i18n';
import { now } from '../../shared/time';

import type { Uitkomst } from './api';
import { aanmeldRedirect } from './linksignaal';
import { emailSchema } from './schemas';
import { isZekerGeenVerbinding } from './wachtwoordherstel';

/**
 * De bevestigingsmail na "Account maken" opnieuw versturen — QS8-1063 (K13 A).
 *
 * ⚠️ **Zelfde belofte als `vraagHerstelAan()` (QS8-1059): het antwoord verraadt niet of een adres een account
 *    heeft.** Elk antwoord van de server, ook een 429 of een 500, krijgt de neutrale bevestiging; alleen een
 *    ongeldig adres en zeker geen verbinding zijn een fout. De serverfout gaat naar Sentry.
 */

/**
 * De client-rem tegen herhaald versturen (onwrikbare regel 5). Gelijk aan de rem die GoTrue per adres houdt.
 *
 * ⚠️ Gebruiksgemak en geen grens: de grens is de rate limit van Supabase Auth zelf.
 */
// TODO(paid-tier): de ingebouwde mailer van de gratis tier verstuurt maar een paar mails per uur voor het hele project.
export const BEVESTIG_WACHTTIJD_MS = 60_000;

/** Op moduleniveau, zodat terug en opnieuw openen de rem niet opheft. */
let laatsteMail: number | null = null;

/** Alleen voor tests. */
export function vergeetLaatsteBevestigmail(): void {
  laatsteMail = null;
}

/** Zet de rem. Ook de aanmelding zelf verstuurt een mail en telt dus mee. */
export function onthoudBevestigmail(nu: number = now().getTime()): void {
  laatsteMail = nu;
}

/** Hoeveel milliseconden de knop nog op slot zit, of 0. */
export function bevestigWachttijd(nu: number = now().getTime()): number {
  return laatsteMail === null ? 0 : Math.max(0, laatsteMail + BEVESTIG_WACHTTIJD_MS - nu);
}

/**
 * `ok: true` betekent "het verzoek is afgehandeld", niet "er is een mail verstuurd".
 */
export async function opnieuwVersturen(
  email: string,
  nu: number = now().getTime(),
  klok: () => number = () => now().getTime(),
): Promise<Uitkomst> {
  const gevalideerd = emailSchema.safeParse(email);
  if (!gevalideerd.success) {
    return { ok: false, melding: invoerfout(gevalideerd.error, t('auth.fout.invoer')), veld: 'email' };
  }

  if (bevestigWachttijd(nu) > 0) return { ok: false, melding: t('auth.inbox.wacht') };

  const begin = klok();
  const { error } = await supabase().auth.resend({
    type: 'signup',
    email: gevalideerd.data,
    options: { emailRedirectTo: aanmeldRedirect(clientEnv().appUrl) },
  });

  if (error) {
    reportError(error, 'auth.resendSignup');
    if (isZekerGeenVerbinding(error, klok() - begin)) {
      return { ok: false, melding: t('auth.fout.geen_verbinding') };
    }
  }

  onthoudBevestigmail(nu);
  return { ok: true };
}
