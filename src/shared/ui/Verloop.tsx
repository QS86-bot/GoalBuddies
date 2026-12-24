import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

/**
 * Het verloop van uiterlijk C (QS8-724): achtergrond, knop of voortgangsstreep.
 *
 * ⚠️ **Dit component krijgt de kleuren van het palet en kent er zelf geen.** Een hexwaarde hier is een
 *    fout: `uiterlijken.test.ts` toetst contrast en afstand van de tinten, en een kleur die het palet niet
 *    kent, ontsnapt aan die toetsen. Een uiterlijk zonder verloop (A en B, `null`) rendert een gewone `View`-kleur
 *    via de aanroeper; dit component wordt dan niet gebruikt.
 *
 * Sinds QS8-1064 (K59, besluit Quinten 24-12-2026) staat het verloop op drie plekken in de app: achter elk scherm
 *    (`Screen`, verticaal), op de hoofdknop (`Knopvulling`) en op de kopbalk (`Kopbalk`). Niet gemeten: hoe het op een
 *    echt toestel oogt; de afdrukken zijn van het web.
 */
interface Props {
  /** Uit `uiterlijk(...).verloop` (`achtergrond` of `accent`); nooit een eigen kleur. */
  readonly kleuren: readonly [string, string];
  readonly richting?: 'diagonaal' | 'horizontaal' | 'verticaal';
  readonly style?: StyleProp<ViewStyle>;
  readonly children?: ReactNode;
}

export function Verloop({ kleuren, richting = 'diagonaal', style, children }: Props) {
  const eind = { diagonaal: { x: 1, y: 1 }, horizontaal: { x: 1, y: 0 }, verticaal: { x: 0, y: 1 } }[richting];
  return (
    <LinearGradient
      colors={[kleuren[0], kleuren[1]]}
      start={{ x: 0, y: 0 }}
      end={eind}
      style={style}
    >
      {children}
    </LinearGradient>
  );
}

