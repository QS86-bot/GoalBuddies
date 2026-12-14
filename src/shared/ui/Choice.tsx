import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { knopkleuren, knopmaat, useTheme, vorm } from '../theme';

import { focusRing } from './a11y';
import { spatieActiveert, standEigenschappen } from './keuze-aria';
import { heeftGrofteWijzer, raakminimum } from './raakmaat';
import { Caption, Subheading } from './Text';

/**
 * Een keuze uit een handjevol vaste opties.
 *
 * ⚠️ Alle opties tegelijk zichtbaar, geen uitklapmenu. Bij zeven weekdagen of
 *    twee tonen is een dropdown een extra tik en een extra scherm om te lezen.
 *    Bovendien werkt een echte `<select>` op web anders dan een picker op
 *    native, en dan heb je twee dingen om te onderhouden in plaats van één.
 */

export interface Optie<T extends string | number> {
  readonly waarde: T;
  readonly label: string;
}

interface Props<T extends string | number> {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly opties: readonly Optie<T>[];
  readonly waarde: T;
  readonly onKies: (waarde: T) => void;
  readonly disabled?: boolean;
  /**
   * Toont het label als bijschrift in plaats van als kop.
   *
   * ⚠️ Bestaat voor `GegroepeerdeKeuze`, waar deze `Choice` één groep ín een
   *    grotere keuze is. Twee `Subheading`s onder elkaar zeggen dat er twee
   *    even belangrijke koppen staan, en dat is dan niet waar. De rol blijft
   *    `radiogroup` met hetzelfde label — dit is een kwestie van gewicht, niet
   *    van toegankelijkheid.
   */
  readonly subtiel?: boolean;
}

export function Choice<T extends string | number>({
  label,
  hint,
  opties,
  waarde,
  onKies,
  disabled = false,
  subtiel = false,
}: Props<T>) {
  return (
    <View style={styles.blok} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {subtiel ? <Caption>{label}</Caption> : <Subheading>{label}</Subheading>}
      {hint === undefined ? null : <Caption>{hint}</Caption>}

      <View style={styles.rij}>
        {opties.map((optie) => (
          <Knop
            key={String(optie.waarde)}
            optie={optie}
            gekozen={optie.waarde === waarde}
            disabled={disabled}
            onKies={onKies}
          />
        ))}
      </View>
    </View>
  );
}

function Knop<T extends string | number>({
  optie,
  gekozen,
  disabled,
  onKies,
}: {
  readonly optie: Optie<T>;
  readonly gekozen: boolean;
  readonly disabled: boolean;
  readonly onKies: (waarde: T) => void;
}) {
  const theme = useTheme();
  const [heeftFocus, setFocus] = useState(false);
  const k = knopkleuren(theme.colors, 'secundair');
  const minimum = raakminimum(Platform.OS, heeftGrofteWijzer());

  return (
    <Pressable
      onPress={() => onKies(optie.waarde)}
      disabled={disabled}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      accessibilityRole="radio"
      accessibilityState={{ selected: gekozen, disabled }}
      {...standEigenschappen({ checked: gekozen }, Platform.OS === 'web').aria}
      {...spatieActiveert(() => onKies(optie.waarde), disabled, Platform.OS === 'web')}
      style={({ pressed }) => [
        styles.knop,
        minimum === undefined ? null : { minHeight: minimum },
        {
          // Een chip is een knop (QS8-897, de tracker: `.chip` volgt `.btn`). De keuze is alleen een accentrand,
          // zoals `aria-pressed` daar; dezelfde kleuren als `Button` uit `knopkleuren()`.
          backgroundColor: k.achtergrond,
          borderColor: gekozen ? k.randActief : k.rand,
          opacity: disabled ? 0.55 : pressed ? 0.82 : 1,
        },
        focusRing(theme, heeftFocus),
      ]}
    >
      <Text style={[styles.label, { color: k.tekst }]}>
        {optie.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  blok: { gap: 5 },
  rij: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  knop: {
    borderRadius: vorm.chip,
    borderWidth: knopmaat.norm.borderWidth,
    paddingVertical: knopmaat.norm.paddingVertical,
    paddingHorizontal: knopmaat.norm.paddingHorizontal,
    justifyContent: 'center',
  },
  label: { fontSize: knopmaat.norm.fontSize, lineHeight: knopmaat.norm.lineHeight, letterSpacing: knopmaat.norm.letterSpacing },
});
