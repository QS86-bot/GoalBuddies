import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/**
 * Opnieuw laden na een vertrek via het weekpasaanbod — QS8-850, besluit Quinten 08-12-2026 (±09:10 UTC).
 *
 * ⚠️ **Alleen na een vertrek via het aanbod, niet bij elke focus.** Wie vanaf het aanbod een adempauze achteraf gaat
 *    instellen, zag bij terugkomst de oude stand: het aanbod en de oude reeks bleven staan. Bij elke terugkeer
 *    herladen kostte ongeveer twaalf lezingen per keer op het starttabblad; Quinten herzag daarom het criterium.
 *    Zelfde vorm als `KlassementUitnodiging` (src/schermen/groep): een ref onthoudt dat het aanbod de reden van
 *    het vertrek was.
 *
 * ⚠️ `focusRonde` telt die terugkeer; `VandaagStandBlok` gebruikt hem als `key`, zodat een weigering van vóór het
 *    vertrek niet blijft hangen.
 */
export function useHerlaadNaVertrek(herlaad: () => void) {
  const weg = useRef(false);
  const [focusRonde, setFocusRonde] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!weg.current) return;
      weg.current = false;
      setFocusRonde((n) => n + 1);
      herlaad();
    }, [herlaad]),
  );

  const markeerVertrek = useCallback(() => {
    weg.current = true;
  }, []);

  return { focusRonde, markeerVertrek };
}
