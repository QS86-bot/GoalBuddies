import type { ViewStyle } from 'react-native';

/**
 * Hoe een kaart zich van zijn ondergrond scheidt (QS8-1064, K52 A, besluit Quinten 24-12-2026): **één middel per
 * modus.** In donker een rand en geen schaduw (een schaduw is op navy nauwelijks te zien), in licht een schaduw en
 * geen rand. Tot K52 kreeg een kaart allebei, en dat is twee keer scheiden.
 *
 * ⚠️ De rand blijft 1px breed en wordt in licht transparant, zodat een kaart niet verspringt als je van modus wisselt.
 * ⚠️ `import type` en verder niets uit `react-native`, zodat `kaart.test.ts` zonder renderer draait.
 */
export interface Kaartscheiding {
  readonly randKleur: string;
  readonly schaduw: ViewStyle | null;
}

export function kaartscheiding(theme: {
  readonly dark: boolean;
  readonly colors: { readonly border: string };
  readonly shadow: ViewStyle;
}): Kaartscheiding {
  return theme.dark
    ? { randKleur: theme.colors.border, schaduw: null }
    : { randKleur: 'transparent', schaduw: theme.shadow };
}
