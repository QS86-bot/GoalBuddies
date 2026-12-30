import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { knopkleuren, knopmaat, knopmaatVoor, useTheme, vorm } from '../theme';

import { lettertype } from './lettertype';
import { useTypeschaal } from './useTypeschaal';
import { Lijnpictogram } from './Lijnpictogram';

import { focusRing } from './a11y';
import { Keuzelijst } from './Keuzelijst';
import { wordtKeuzelijst } from './keuzelijst-vorm';
import { spatieActiveert, standEigenschappen } from './keuze-aria';
import { heeftGrofteWijzer, raakminimum } from './raakmaat';
import { Caption, Subheading } from './Text';

/**
 * Een keuze uit een handjevol vaste opties.
 *
 * ⚠️ **Tot en met drie opties knoppen, daarboven een uitklaplijst** (QS8-1018, besluit Quinten 23-12-2026: meer
 *    overzicht weegt zwaarder dan de extra tik). De grens staat in `keuzelijst-vorm.ts` en geldt dus ook voor een lijst
 *    die groeit, zoals je groepen. Een scherm kiest niet zelf; `altijdKnoppen` is de benoemde uitzondering.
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
   * ⚠️ Voor een keuze die onder een andere kop hangt. Twee `Subheading`s onder
   *    elkaar zeggen dat er twee even belangrijke koppen staan, en dat is dan
   *    niet waar. De rol blijft `radiogroup` met hetzelfde label — dit is een
   *    kwestie van gewicht, niet van toegankelijkheid.
   */
  readonly subtiel?: boolean;
  /**
   * Blijft knoppen, ook boven drie opties. Alleen voor een rij waarmee je van inhoud wisselt en niets invult: de tabs op
   * een profiel (QS8-1018).
   */
  readonly altijdKnoppen?: boolean;
  /** Alleen voor de uitklaplijst; zie `Keuzelijst`. */
  readonly veldtekst?: string | undefined;
  /** Alleen voor de uitklaplijst; zie `Keuzelijst`. */
  readonly onder?: ReactNode;
}

export function Choice<T extends string | number>({
  label,
  hint,
  opties,
  waarde,
  onKies,
  disabled = false,
  subtiel = false,
  altijdKnoppen = false,
  veldtekst,
  onder,
}: Props<T>) {
  if (wordtKeuzelijst(opties.length, altijdKnoppen)) {
    const groepen = [{ sleutel: 'alle', opties }];
    return <Keuzelijst label={label} hint={hint} groepen={groepen} waarde={waarde} onKies={onKies} disabled={disabled} subtiel={subtiel} veldtekst={veldtekst} onder={onder} />;
  }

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
  const schaal = useTypeschaal();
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
      {/* QS8-1064 (K57): de keuze is meer dan een kleur. Een vinkje vóór de tekst, zodat wie geen kleur ziet hem ook ziet. */}
      {gekozen ? <Lijnpictogram naam="check" size={VINKJE} color={k.randActief} /> : null}
      <Text style={[styles.label, { fontSize: knopmaatVoor(schaal).norm.fontSize, color: k.tekst }]}>
        {optie.label}
      </Text>
    </Pressable>
  );
}

/** Even hoog als de regel van het label (`knopmaat.norm`), zodat een gekozen knop niet hoger wordt. */
const VINKJE = 16;

const styles = StyleSheet.create({
  blok: { gap: 5 },
  rij: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  knop: {
    borderRadius: vorm.hoek,
    borderWidth: knopmaat.norm.borderWidth,
    paddingVertical: knopmaat.norm.paddingVertical,
    paddingHorizontal: knopmaat.norm.paddingHorizontal,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    justifyContent: 'center',
  },
  // De lettergrootte komt uit `useTypeschaal()` (QS8-921); regelhoogte en afstanden blijven die van `knopmaat.norm`.
  label: { ...lettertype(knopmaat.norm.gewicht), lineHeight: knopmaat.norm.lineHeight, letterSpacing: knopmaat.norm.letterSpacing },
});
