import { StyleSheet, Text as RNText, type TextProps } from 'react-native';

import { useTheme } from '../theme';

/**
 * De typografie van het Q-Projects navy-stelsel.
 *
 * ⚠️ Componenten gebruiken deze en niet de kale `Text` van React Native. Anders
 *    staat er over een half jaar op elk scherm een eigen `fontSize: 15`, en dan
 *    is er geen stelsel meer maar een verzameling meningen.
 */

type Props = Omit<TextProps, 'style'> & {
  readonly children: React.ReactNode;
  /** Zet de kleur naar de zachtere secundaire tekstkleur. */
  readonly muted?: boolean;
  /** Alleen voor een invoerfout. Zie de opmerking bij `Caption`. */
  readonly danger?: boolean;
  /** Een deadline die dichtbij is (QS8-908, het datumlabel van een to-do). Alleen eigen gegevens. */
  readonly waarschuwing?: boolean;
  readonly numberOfLines?: number;
  /**
   * Streept de tekst door — voor iets dat af is (QS8-380).
   *
   * ⚠️ **Hier en niet in het scherm**, om dezelfde reden als de rest van dit
   *    bestand: anders staat er over een half jaar op drie schermen een eigen
   *    `textDecorationLine`. En omdat een doorgestreepte regel voor een
   *    schermlezer níets is, hoort er altijd tekst naast te staan die hetzelfde
   *    zegt — een streep is decoratie en geen mededeling.
   */
  readonly doorgestreept?: boolean;
};

/** Midden uitgelijnd, alleen onder het grote rondje van een lege staat (QS8-998). Hier en niet in het scherm, zoals de rest. */
type Centreerbaar = Props & { readonly gecentreerd?: boolean };

/** Schermtitel. Eén per scherm. */
export function Heading({ children, muted, ...rest }: Props) {
  const c = useTheme().colors;
  return (
    <RNText
      accessibilityRole="header"
      style={[styles.heading, { color: muted ? c.textSecondary : c.text }]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/** Kop boven een blok of kaart. */
export function Subheading({ children, muted, gecentreerd = false, ...rest }: Centreerbaar) {
  const c = useTheme().colors;
  return (
    <RNText
      style={[styles.subheading, { color: muted ? c.textSecondary : c.text }, gecentreerd ? styles.gecentreerd : null]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/** Gewone lopende tekst. */
export function Body({ children, muted, doorgestreept = false, gecentreerd = false, ...rest }: Centreerbaar) {
  const c = useTheme().colors;
  return (
    <RNText
      style={[
        styles.body,
        { color: muted ? c.textSecondary : c.text },
        doorgestreept ? styles.doorgestreept : null,
        gecentreerd ? styles.gecentreerd : null,
      ]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/**
 * Kleine bijtekst: datums, aantallen, toelichting.
 *
 * ⚠️ `danger` is bedoeld voor een invoerfout — "dit veld klopt niet" — en staat vandaag ook op een
 *    waarschuwing of stand (QS8-743 telde ze na; zie het beslisdocument). Niet
 *    voor een gemiste week, niet voor een achterstand, niet voor iets van een
 *    ander. Rood is in dit stelsel deadline-risico en formulierfout, meer niet
 *    (domeinregel 7).
 */
export function Caption({ children, muted = true, danger = false, waarschuwing = false, ...rest }: Props) {
  const c = useTheme().colors;
  const kleur = danger ? c.red : waarschuwing ? c.orange : muted ? c.textSecondary : c.text;

  return (
    <RNText style={[styles.caption, { color: kleur }]} {...rest}>
      {children}
    </RNText>
  );
}

/**
 * Het kleine kapitaal boven een blok.
 *
 * ⚠️ Dit is de enige plek waar goud tekst mag dragen, en alleen omdat het geen
 *    lopende tekst is. `shared/theme/contrast.test.ts` legt die grens vast.
 */
export function Eyebrow({ children, ...rest }: Omit<Props, 'muted'>) {
  const c = useTheme().colors;
  return (
    <RNText style={[styles.eyebrow, { color: c.accent }]} {...rest}>
      {children}
    </RNText>
  );
}

/**
 * De kop boven een groep in het menu — QS8-899, de groepskop van de zijbalk van de Status Tracker.
 *
 * ⚠️ 11 punten, hoofdletters en `textSecondary`. De hoofdletters komen uit `textTransform` en niet uit de
 *    catalogus: de tekst blijft gewone tekst voor een schermlezer en voor de vertaler. De letterafstand
 *    (0.9, de .08em van de Status Tracker op 11 punten) heeft geen token en is hier gemeten overgenomen.
 */
export function Groepskop({ children, ...rest }: Omit<Props, 'muted'>) {
  const c = useTheme().colors;
  return (
    <RNText accessibilityRole="header" style={[styles.groepskop, { color: c.textSecondary }]} {...rest}>
      {children}
    </RNText>
  );
}

/**
 * De sectiekop, exact zoals de Status Tracker (QS8-897, `.sectie-titel`, `index.css:2882-2908`): 12px in
 * hoofdletters, letter-spacing ,1em, in de secundaire kleur.
 */
export function Sectiekop({ children, ...rest }: Omit<Props, 'muted'>) {
  const c = useTheme().colors;
  return (
    <RNText accessibilityRole="header" style={[styles.sectiekop, { color: c.textSecondary }]} {...rest}>
      {children}
    </RNText>
  );
}

/**
 * Het label boven een veld, exact zoals de tracker (`.field-label`, `index.css:1668-1677`): 10,5px in
 * hoofdletters, letter-spacing ,07em.
 *
 * ⚠️ De tracker kleurt het `--bp-accent-dim`. Hier is dat `knop`, dezelfde accenttint als de tekst van een knop:
 *    `accentDim` haalt in C-avondgloed, C-pruim en C-koraal (donker) op het paneel geen 4,5 (laagste 3,98, gemeten
 *    14-12-2026), en de kleuren van de uiterlijken blijven. `vormtaal.test.ts` toetst `knop` op het paneel.
 */
export function Veldlabel({ children, ...rest }: Omit<Props, 'muted'>) {
  const c = useTheme().colors;
  return (
    <RNText style={[styles.veldlabel, { color: c.knop }]} {...rest}>
      {children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  gecentreerd: { textAlign: 'center' },
  doorgestreept: { textDecorationLine: 'line-through' },
  heading: { fontSize: 26, fontWeight: '700', lineHeight: 32 },
  subheading: { fontSize: 17, fontWeight: '600', lineHeight: 23 },
  body: { fontSize: 15, lineHeight: 22 },
  caption: { fontSize: 13, lineHeight: 18 },
  // De paneeltitel van de tracker (QS8-897, `.paneel-titel`, `index.css:4031-4041`): 11px, hoofdletters, ,1em.
  eyebrow: { fontSize: 11, lineHeight: 14, letterSpacing: 1.1, textTransform: 'uppercase' },
  sectiekop: { fontSize: 12, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  veldlabel: { fontSize: 10.5, lineHeight: 14, letterSpacing: 0.74, textTransform: 'uppercase' },
  groepskop: { fontSize: 11, letterSpacing: 0.9, textTransform: 'uppercase' },
});
