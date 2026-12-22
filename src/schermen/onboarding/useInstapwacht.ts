import { useEffect, useRef } from 'react';

import { isOnboarded, useProfiel, useSession } from '@/modules/auth';
import {
  isVanAnder,
  padVoorUitnodiging,
  vergeetOpenstaandeUitnodiging,
  vergeetToegetredenGroep,
  type OpenstaandeUitnodiging,
} from '@/modules/buddies';

import { leesInstap } from './instap';

/** Navigeren, met `router.replace` als echte invulling. Meegegeven zodat een test het kan vastleggen. */
export type Naar = (pad: string) => void;

/**
 * Stuurt na de onboarding naar de groep, de uitnodiging of het lid-worden-scherm —
 * QS8-805.
 *
 * ⚠️ **Dit stond als `Uitnodigingswacht` en `Werkcodewacht` in `app/_layout.tsx`**, en
 *    dat bestand laadt niet onder jsdom. Twee wachten die op dezelfde overgang startten
 *    en elk hun eigen opslag lazen, zijn nu één hook die `leesInstap()` volgt — dezelfde
 *    functie die het profielscherm bij Klaar leest. De naadtest staat in
 *    `src/schermen/onboarding/instap-naad.test.ts`.
 *
 * ⚠️ Pas ná de onboarding. Eerder zou de routewacht de navigatie meteen weer
 *    wegduwen.
 *
 * ⚠️ Eén keer per app-start, bewaakt met een ref: anders stuurt elke render de
 *    gebruiker terug naar het uitnodigingsscherm dat hij net verliet.
 */
export function useInstapwacht(naar: Naar): void {
  const { session, loading: sessieLaadt } = useSession();
  const { profiel, loading: profielLaadt } = useProfiel();
  const geprobeerd = useRef(false);

  const userId = session?.user.id ?? null;
  const klaar = !sessieLaadt && !profielLaadt && userId !== null && isOnboarded(profiel);

  useEffect(() => {
    if (!klaar || userId === null || geprobeerd.current) return;
    geprobeerd.current = true;

    let levend = true;
    void volgInstap(userId, naar, () => levend);
    return () => {
      levend = false;
    };
  }, [klaar, userId, naar]);
}

/** Eén instap volgen. Geëxporteerd voor de naadtest; de hook hierboven is de enige aanroeper in de app. */
export async function volgInstap(userId: string, naar: Naar, levend: () => boolean): Promise<void> {
  const instap = await leesInstap(userId);
  if (!levend() || instap === null) return;

  switch (instap.soort) {
    case 'groep':
      // Eerst vergeten: wie de groep verlaat en de app herstart, hoort hier niet terug te komen.
      await vergeetToegetredenGroep(userId);
      if (levend()) naar(`/groep/${instap.groupId}`);
      return;
    case 'werkcode':
      // ⚠️ Alleen openen en invullen (QS8-663). Lid worden blijft een druk op de knop
      //    en de code blijft staan tot dat gelukt is of 24 uur om zijn.
      naar(`/organisatie/deelnemen?code=${instap.code}`);
      return;
    case 'uitnodiging':
      await toonUitnodiging(instap.wachtend, userId, naar, levend);
  }
}

/**
 * Een bewaarde uitnodiging tonen — en alleen tonen (QS8-964).
 *
 * ⚠️ **Hier staat met opzet geen `neemDeel`.** Lid worden vraagt een tik van het account
 *    dat lid wordt, op het uitnodigingsscherm. Tot 22-12-2026 trad deze wacht vanzelf toe
 *    tot een beschermde groep (A49), en dan werd B lid met de link die A geopend had.
 *
 * ⚠️ Een link van een ander account wordt één keer getoond en daarna vergeten. Anders
 *    krijgt B bij elke start de uitnodiging van A.
 */
async function toonUitnodiging(
  wachtend: OpenstaandeUitnodiging,
  userId: string,
  naar: Naar,
  levend: () => boolean,
): Promise<void> {
  if (isVanAnder(wachtend, userId)) await vergeetOpenstaandeUitnodiging();
  if (levend()) naar(padVoorUitnodiging(wachtend, userId));
}
