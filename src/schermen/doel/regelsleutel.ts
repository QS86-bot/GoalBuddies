import { isVerlopen, type Buddyzoekstand } from '@/modules/buddies';
import type { Sleutel } from '@/shared/i18n';

/**
 * Welke zin de buddyzoekregel op het doeldetail draagt — QS8-233.
 *
 * ⚠️ **`gekoppeld` geeft `null`, en dat is geen lege staat maar een keuze.** Het
 *    blok "Gedeeld met" eronder toont de groep al; een tweede regel die hetzelfde
 *    zegt, is een regel die uit de pas kan lopen met de eerste.
 *
 * ⚠️ **`verlopen` volgt `isVerlopen()` en niet alleen `stand.status`.** Een rij
 *    die `wachtend` bleef na zijn `expires_at` is verlopen, ook als de koppelpas
 *    nooit draaide (0306). Twee definities van "verlopen" op twee schermen is
 *    precies wat 0306 wegnam.
 */
export function buddyzoekregelSleutel(stand: Buddyzoekstand | null): Sleutel | null {
  if (stand === null) return 'doelscherm.buddyzoek_geen';
  if (isVerlopen(stand)) return 'doelscherm.buddyzoek_verlopen';
  if (stand.status === 'gekoppeld') return null;
  return 'doelscherm.buddyzoek_wachtend';
}
