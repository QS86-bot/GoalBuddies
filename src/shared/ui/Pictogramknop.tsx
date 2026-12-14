import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, type View } from 'react-native';

import { knopkleuren, knopmaat, vorm, useTheme } from '../theme';

import { focusRing } from './a11y';
import { heeftGrofteWijzer, raakminimum } from './raakmaat';

/**
 * De knop met één symbool in plaats van een tekst — QS8-911.
 *
 * Dezelfde vorm als `Button` (QS8-897): omlijnd, pictogramkleur `knop` (`gevaar` is rood omlijnd), de hoek uit
 * `vorm.knop` en de raakmaat uit `raakminimum()`. Geen scherm verzint een eigen icoonknop.
 *
 * ⚠️ **Het label is verplicht en komt uit de catalogus.** Een symbool zegt een schermlezer niets; de aanroeper
 *    geeft `t(...)` mee, en waar een `*_label`-sleutel met `{titel}` bestaat gaat die voor. Dezelfde tekst is op
 *    web de tooltip.
 *
 * ⚠️ **`title` komt niet door `Pressable` heen.** Gemeten in react-native-web 0.21: `forwardedProps` kent geen
 *    `title`, dus hij valt weg. De tooltip wordt daarom op de DOM-knoop gezet (alleen op web).
 *
 * ⚠️ **`close` en `trash-can-outline` blijven gescheiden.** `close` is "uit dit plan of dit voorbeeld halen",
 *    `trash-can-outline` is "echt weg" en hoort bij de gevaarvariant.
 *
 * Breidt `Pictogram.tsx` niet uit: dat is de meerkleurige catalogus met de toets `betekenis` (domeinregel 7).
 */

/** De glyphs uit MaterialCommunityIcons die een pictogramknop mag dragen. `close` komt erbij met zijn eerste aanroeper. */
type PictogramknopGlyph = 'arrow-up' | 'arrow-down' | 'pencil-outline' | 'trash-can-outline';

interface Props {
  readonly glyph: PictogramknopGlyph;
  readonly onPress: () => void;
  /** Verplicht, uit de catalogus. Ook de tooltip op web. */
  readonly accessibilityLabel: string;
  readonly variant?: 'stil' | 'gevaar';
  readonly disabled?: boolean;
}

const GLYPHGROOTTE = 18;

export function Pictogramknop({ glyph, onPress, accessibilityLabel, variant = 'stil', disabled = false }: Props) {
  const theme = useTheme();
  const [heeftFocus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);
  const ref = useRef<View>(null);
  const kleur = knopkleuren(theme.colors, variant);
  const minimum = raakminimum(Platform.OS, heeftGrofteWijzer());
  const actief = !disabled && hover;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    (ref.current as unknown as HTMLElement | null)?.setAttribute('title', accessibilityLabel);
  }, [accessibilityLabel]);

  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={disabled}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.knop,
        {
          borderRadius: vorm.knop,
          borderWidth: knopmaat.norm.borderWidth,
          minHeight: minimum ?? GLYPHGROOTTE + 12,
          minWidth: minimum ?? GLYPHGROOTTE + 12,
          backgroundColor: actief ? kleur.achtergrondActief : kleur.achtergrond,
          borderColor: actief || pressed ? kleur.randActief : kleur.rand,
          opacity: disabled ? 0.55 : pressed ? 0.82 : 1,
        },
        focusRing(theme, heeftFocus),
      ]}
    >
      <MaterialCommunityIcons
        name={glyph}
        size={GLYPHGROOTTE}
        color={kleur.tekst}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  knop: { alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
});
