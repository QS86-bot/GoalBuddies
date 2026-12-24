import { Animated, StyleSheet, View, type ViewProps } from 'react-native';

import { kaartscheiding, RAND_HOOFDPANEEL, space, useTheme, vorm } from '../theme';

import { GeenOpkomst, useKaartOpkomst } from './Opkomst';

/**
 * Het vlak waar inhoud op staat. De ondergrond van vrijwel elk scherm.
 *
 * Exact het paneel van de Status Tracker (QS8-897, `index.css:892-897`): een rand van 1px, padding 10/13, een
 * hoek van 4 en 11 ruimte tussen de blokken. Een kaart in een kaart (`nested`) is een kaart in de zin van de
 * tracker: dieper vlak, padding 9/12, en sinds QS8-1026 dezelfde hoek als het paneel.
 *
 * **Het hoofdpaneel (QS8-898, `.panel.breed`, `index.css:7356-7358`):** `hoofd` zet een lijn van 2 in de accentkleur
 * bovenlangs. ⚠️ **Ten hoogste één per scherm**, het paneel waar het scherm om draait; `tests/beloftes/geen-eigen-inspringing.test.ts`
 * toetst dat per bestand in `app/`. De kleur is `accent` en geen eigen waarde: een lijn is geen tekst, dus
 * het contrast van 4,5 geldt niet (het niet-tekstcontrast van 3 wel, en dat haalt `accent` op het paneel).
 */

interface Props extends ViewProps {
  readonly children: React.ReactNode;
  /** Een kaart binnen een kaart: iets dieper vlak, zodat nesting leesbaar blijft. */
  readonly nested?: boolean;
  /** Zonder schaduw en rand: voor een kaart die in een lijst staat. */
  readonly flat?: boolean;
  /** Het hoofdpaneel van het scherm: een lijn van 2 in de accentkleur bovenlangs. Ten hoogste één per scherm. */
  readonly hoofd?: boolean;
}

export function Card({ children, nested = false, flat = false, hoofd = false, style, ...rest }: Props) {
  const theme = useTheme();
  const c = theme.colors;
  const scheiding = kaartscheiding(theme);
  const opkomst = useKaartOpkomst();
  // ⚠️ Vast per kaart: het type verandert niet na de eerste render, dus de inhoud wordt niet opnieuw opgebouwd.
  const Vlak = opkomst === null ? View : Animated.View;

  return (
    <Vlak
      style={[
        styles.card,
        nested ? styles.kaart : styles.paneel,
        {
          backgroundColor: nested ? c.panelDark : c.panel,
          borderColor: scheiding.randKleur,
        },
        // K52 (QS8-1064): in donker een rand, in licht een schaduw. Zie `kaartscheiding()`.
        flat || scheiding.schaduw === null ? styles.flat : scheiding.schaduw,
        hoofd && !nested ? { borderTopWidth: RAND_HOOFDPANEEL, borderTopColor: c.accent } : null,
        style,
        opkomst,
      ]}
      {...rest}
    >
      {opkomst === null ? children : <GeenOpkomst>{children}</GeenOpkomst>}
    </Vlak>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    gap: space.blokGap,
  },
  paneel: {
    borderRadius: vorm.hoek,
    paddingVertical: space.paneel.paddingVertical,
    paddingHorizontal: space.paneel.paddingHorizontal,
  },
  kaart: {
    borderRadius: vorm.hoek,
    paddingVertical: space.kaart.paddingVertical,
    paddingHorizontal: space.kaart.paddingHorizontal,
  },
  flat: {
    shadowOpacity: 0,
    elevation: 0,
  },
});
