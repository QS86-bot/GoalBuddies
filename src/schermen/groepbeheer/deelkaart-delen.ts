import type { RefObject } from 'react';
import type { View } from 'react-native';

export type DeelUitkomst = 'gedeeld' | 'mislukt';

/**
 * De deelkaart als bestand delen, alleen op de telefoon — QS8-953. Metro kiest daar `deelkaart-delen.native.ts`.
 *
 * ⚠️ Het web heeft zijn eigen weg (`deelkaart-web.ts`) en hoort hier nooit te komen. Deze helft bestaat voor de
 *    types en houdt `react-native-view-shot` en `html2canvas` uit de webbundel.
 */
export function deelKaart(_kaart: RefObject<View | null>): Promise<DeelUitkomst> {
  return Promise.resolve('mislukt');
}
