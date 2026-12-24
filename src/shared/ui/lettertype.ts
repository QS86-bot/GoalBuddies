import { Platform, type TextStyle } from 'react-native';

import { fontSans, LETTERFAMILIE, type Lettergewicht } from '../theme/tokens';

/**
 * Het lettertype als stijl (QS8-1064, K49): Inter in het gevraagde gewicht, met tabulaire cijfers.
 *
 * ⚠️ **Geen `fontWeight` erbij.** Elk gewicht is een eigen familie (`LETTERFAMILIE`); een `fontWeight` erbovenop
 *    laat de browser een al vette letter nóg eens vet maken, en Android kiest dan soms de systeemletter.
 * ⚠️ **Op het web met de terugvalstack erachter**: laadt Inter niet, dan valt de browser terug op de systeemletter en
 *    niet op een schreefletter. Native kent geen stack; daar is het alleen de familienaam.
 * ⚠️ Elke `Text` en `TextInput` uit `react-native` in `app/` en `src/` leest deze functie, of is een van de
 *    tekstcomponenten in `Text.tsx`; `tests/beloftes/een-typeschaal.test.ts` houdt dat zo.
 */
export function lettertype(gewicht: Lettergewicht = '400'): TextStyle {
  const familie = LETTERFAMILIE[gewicht];
  return {
    fontFamily: Platform.OS === 'web' ? `${familie}, ${fontSans}` : familie,
    fontVariant: ['tabular-nums'],
  };
}
