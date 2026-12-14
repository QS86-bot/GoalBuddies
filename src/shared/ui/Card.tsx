import { StyleSheet, View, type ViewProps } from 'react-native';

import { space, useTheme, vorm } from '../theme';

/**
 * Het vlak waar inhoud op staat. De ondergrond van vrijwel elk scherm.
 *
 * Exact het paneel van de Status Tracker (QS8-897, `index.css:892-897`): een rand van 1px, padding 10/13, een
 * hoek van 4 en 11 ruimte tussen de blokken. Een kaart in een kaart (`nested`) is een kaart in de zin van de
 * tracker: dieper vlak, hoek 3, padding 9/12.
 *
 * ⚠️ De accentlijn van 2 bovenlangs het belangrijkste paneel (`.panel.breed`, `:7356`) zit er nog niet in: geen
 *    scherm heeft vandaag één paneel waar het om draait, en welk dat wordt is een keuze per scherm. Zie het
 *    beslisdocument `docs/decisions/2026-12-14-de-vormtaal-van-de-status-tracker.md`.
 */

interface Props extends ViewProps {
  readonly children: React.ReactNode;
  /** Een kaart binnen een kaart: iets dieper vlak, zodat nesting leesbaar blijft. */
  readonly nested?: boolean;
  /** Zonder schaduw en rand: voor een kaart die in een lijst staat. */
  readonly flat?: boolean;
}

export function Card({ children, nested = false, flat = false, style, ...rest }: Props) {
  const theme = useTheme();
  const c = theme.colors;

  return (
    <View
      style={[
        styles.card,
        nested ? styles.kaart : styles.paneel,
        {
          backgroundColor: nested ? c.panelDark : c.panel,
          borderColor: c.border,
        },
        flat ? styles.flat : theme.shadow,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    gap: space.blokGap,
  },
  paneel: {
    borderRadius: vorm.paneel,
    paddingVertical: space.paneel.paddingVertical,
    paddingHorizontal: space.paneel.paddingHorizontal,
  },
  kaart: {
    borderRadius: vorm.kaart,
    paddingVertical: space.kaart.paddingVertical,
    paddingHorizontal: space.kaart.paddingHorizontal,
  },
  flat: {
    shadowOpacity: 0,
    elevation: 0,
  },
});
