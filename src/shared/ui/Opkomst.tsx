import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing } from 'react-native';

import { useReducedMotionStand } from './a11y';
import { bewegingsDuur, OPKOMST } from './beweging';

/**
 * De zachte opkomst van de kaarten op Vandaag — QS8-1002.
 *
 * ⚠️ Alleen binnen `<Opkomst>`, en die staat alleen om Vandaag. Elke `Card` daarbinnen komt één keer op, bij het
 *    verschijnen; een kaart in een kaart komt niet apart op. Na het eerste bezoek aan Vandaag in deze sessie staat
 *    het uit: terugkomen is geen eerste verschijnen.
 *
 * ⚠️ Bij "minder beweging" van het toestel staan de kaarten er meteen. Er is geen eigen schakelaar (besluit
 *    QS8-995, vraag 13).
 */

/**
 * `null`: hier komt niets op. ⚠️ De voorkeur van het toestel wordt één keer gelezen, door `Opkomst`, en niet door
 * elke kaart: een kaart buiten Vandaag abonneert zich nergens op.
 */
const Stand = createContext<{ readonly reduced: boolean | null } | null>(null);

let alVerschenen = false;

/** Alleen voor tests: vergeet dat Vandaag al getoond is. */
export function vergeetOpkomst(): void {
  alVerschenen = false;
}

export function Opkomst({ children }: { readonly children: ReactNode }) {
  const [eerste] = useState(() => !alVerschenen);
  const reduced = useReducedMotionStand();
  useEffect(() => {
    alVerschenen = true;
  }, []);
  return <Stand.Provider value={eerste ? { reduced } : null}>{children}</Stand.Provider>;
}

export function GeenOpkomst({ children }: { readonly children: ReactNode }) {
  return <Stand.Provider value={null}>{children}</Stand.Provider>;
}

/** De stijl waarmee een kaart opkomt, of `null` als hij dat niet hoort te doen. */
export function useKaartOpkomst() {
  const stand = useContext(Stand);
  // ⚠️ Vastgezet bij het verschijnen: een kaart die al staat, begint niet alsnog.
  const [doet] = useState(stand !== null);
  const reduced = stand?.reduced ?? null;
  const [voortgang] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!doet || reduced === null) return;
    const duur = bewegingsDuur(reduced, OPKOMST.ms);
    if (duur === 0) {
      voortgang.setValue(1);
      return;
    }
    const animatie = Animated.timing(voortgang, {
      toValue: 1,
      duration: duur,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    animatie.start();
    return () => animatie.stop();
  }, [doet, reduced, voortgang]);

  if (!doet) return null;
  return {
    opacity: voortgang,
    transform: [{ translateY: voortgang.interpolate({ inputRange: [0, 1], outputRange: [OPKOMST.van, 0] }) }],
  };
}
