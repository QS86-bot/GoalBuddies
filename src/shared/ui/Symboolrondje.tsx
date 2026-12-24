import { StyleSheet, View } from 'react-native';

import { inspringing, radius, rondjekleuren, useTheme, type Symbooltoon } from '../theme';

import { KAARTSYMBOLEN, type Kaartsymbool } from './kaartsymbolen';
import { Lijnpictogram } from './Lijnpictogram';
import type { Lijnnaam } from './lijnset';
import { Subheading } from './Text';

/**
 * Een gekleurd rondje met een symbool, links van een kaarttitel — QS8-996, naar `ToneIcon` van InfluCoach (V132).
 *
 * ⚠️ **Alleen versiering.** De titel ernaast zegt al wat de kaart is, dus het rondje is weg voor een schermlezer en
 *    neemt geen tik aan. Zeg nooit iets met alleen een rondje.
 *
 * ⚠️ **Geen cirkel meer sinds QS8-1064 (K53, besluit Quinten 24-12-2026): een cirkel staat alleen om een actie.** Het
 *    symbool staat los in de toonkleur, in een vak van dezelfde maat, zodat de titel ernaast niet verspringt. De naam
 *    `Symboolrondje` is gebleven omdat hij in tientallen schermen staat; het vak is geen rondje meer.
 *
 * ⚠️ De maat is die van het vak waar de kop op een aanraakscherm al naast stond (36): 30 plus 6 ruimte. De titel
 *    verspringt op een telefoon dus niet.
 */
export type Symboolglyph = Lijnnaam;

const RONDJE = 30;
const GLYPH = 18;
/** De grote maat, boven een lege staat (QS8-998). */
const GROOT = 44;
const GLYPH_GROOT = 24;
const TUSSENRUIMTE = inspringing.grof - RONDJE;

interface RondjeProps {
  readonly glyph: Symboolglyph;
  readonly toon: Symbooltoon;
  readonly groot?: boolean;
}

export function Symboolrondje({ glyph, toon, groot = false }: RondjeProps) {
  const theme = useTheme();
  const kleur = rondjekleuren(toon, theme.colors);
  return (
    <View
      testID="symboolrondje"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.rondje, groot ? styles.groot : null]}
    >
      <Lijnpictogram naam={glyph} size={groot ? GLYPH_GROOT : GLYPH} color={kleur.symbool} />
    </View>
  );
}

/** Het rondje van een kaart met zijn titel ernaast. */
export function MetSymbool({ symbool, children }: { readonly symbool: Kaartsymbool; readonly children: React.ReactNode }) {
  return (
    <View style={styles.rij}>
      <Symboolrondje {...KAARTSYMBOLEN[symbool]} />
      <View style={styles.titel}>{children}</View>
    </View>
  );
}

/** De titel van een kaart die geen `Sectie` is (Je stand, Te beoordelen, een groep in de lijst). */
export function Kaartkop({ symbool, children }: { readonly symbool: Kaartsymbool; readonly children: React.ReactNode }) {
  return (
    <MetSymbool symbool={symbool}>
      <Subheading>{children}</Subheading>
    </MetSymbool>
  );
}

const styles = StyleSheet.create({
  rondje: { width: RONDJE, height: RONDJE, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  groot: { width: GROOT, height: GROOT },
  rij: { flexDirection: 'row', alignItems: 'center', gap: TUSSENRUIMTE },
  titel: { flexShrink: 1 },
});
