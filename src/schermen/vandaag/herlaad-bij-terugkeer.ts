import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/**
 * Opnieuw laden als het tabblad weer focus krijgt — QS8-850.
 *
 * ⚠️ Wie vanaf Vandaag iets regelt op een ander scherm (een adempauze achteraf op het doel, een goedkeuring), zag bij
 *    terugkomst de oude stand: het aanbod en de oude reeks bleven staan. Niet bij de eerste focus, want dan laadt het
 *    scherm al. `focusRonde` telt de terugkeer; `VandaagStandBlok` gebruikt hem als `key`, zodat een weigering van
 *    vóór het vertrek niet blijft hangen.
 *
 * ⚠️ De prijs: elke terugkeer naar dit tabblad is een volle herlaadronde. Dat is bewust; dit is het scherm waar de
 *    stand klopt of niet.
 */
export function useHerlaadBijTerugkeer(herlaad: () => void) {
  const eerste = useRef(true);
  const [focusRonde, setFocusRonde] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (eerste.current) {
        eerste.current = false;
        return;
      }
      setFocusRonde((n) => n + 1);
      herlaad();
    }, [herlaad]),
  );

  return focusRonde;
}
