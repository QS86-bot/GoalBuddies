import { useEffect } from 'react';

import { now } from '@/shared/time';

import { markeerGezien } from './gezien';

/**
 * Zet de gezien-stand zolang de chat open is — QS8-1065 (K35).
 *
 * ⚠️ Voor de chat het tijdstip van het nieuwste bericht (van de server, dus geen klokverschil). Applaus staat onder de
 *    berichten in dit scherm en draagt geen tijdstip; daarvoor is de klok van het toestel, zodra het applaus geladen is.
 */
export function useChatGezien(groupId: string, nieuwsteBericht: string | null, applausGetoond: boolean): void {
  useEffect(() => {
    if (groupId === '' || nieuwsteBericht === null) return;
    markeerGezien('chat', groupId, nieuwsteBericht);
    if (applausGetoond) markeerGezien('applaus', groupId, now().toISOString());
  }, [groupId, nieuwsteBericht, applausGetoond]);
}
