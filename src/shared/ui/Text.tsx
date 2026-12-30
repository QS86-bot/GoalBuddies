import { StyleSheet, Text as RNText, type TextProps } from 'react-native';

import { accentTekstKleur, kapitaal, useTheme } from '../theme';

import { lettertype } from './lettertype';
import { useTypeschaal } from './useTypeschaal';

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
  const schaal = useTypeschaal();
  return (
    <RNText
      accessibilityRole="header"
      style={[styles.heading, schaal.kop, { color: muted ? c.textSecondary : c.text }]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/** Een getal dat meetelt in de kop (het reekschip, QS8-1062): 17/700, cijfers op gelijke breedte. */
export function Reeksgetal({ children, ...rest }: Omit<Props, 'muted'>) {
  const c = useTheme().colors;
  const schaal = useTypeschaal();
  return (
    <RNText style={[styles.reeksgetal, { fontSize: schaal.tekst.fontSize, color: c.text }]} {...rest}>
      {children}
    </RNText>
  );
}

/** Kop boven een blok of kaart. */
export function Subheading({ children, muted, gecentreerd = false, ...rest }: Centreerbaar) {
  const c = useTheme().colors;
  const schaal = useTypeschaal();
  return (
    <RNText
      style={[styles.subheading, schaal.sectie, { color: muted ? c.textSecondary : c.text }, gecentreerd ? styles.gecentreerd : null]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/** Gewone lopende tekst. */
export function Body({ children, muted, doorgestreept = false, gecentreerd = false, ...rest }: Centreerbaar) {
  const c = useTheme().colors;
  const schaal = useTypeschaal();
  return (
    <RNText
      style={[
        styles.body,
        schaal.tekst,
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
  const schaal = useTypeschaal();
  const kleur = danger ? c.red : waarschuwing ? c.orange : muted ? c.textSecondary : c.text;

  return (
    <RNText style={[styles.caption, schaal.label, { color: kleur }]} {...rest}>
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
    <RNText style={[styles.eyebrow, { color: accentTekstKleur(c) }]} {...rest}>
      {children}
    </RNText>
  );
}

/**
 * De sectiekop (QS8-897), in de secundaire kleur. Sinds QS8-1064 (K50) in de ene kapitaalstijl: 12px in
 * hoofdletters, letter-spacing ,08em, halfvet.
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
 * Het label boven een veld. Tot QS8-1064 10,5px zoals de tracker; sinds K50 de ene kapitaalstijl van 12px, want
 * op een aanraakscherm staat er nooit kleinere tekst.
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
  // QS8-1064 (K49, K50): de maat van lopende tekst, vet Inter; `lettertype()` geeft de tabulaire cijfers mee.
  reeksgetal: { ...lettertype('700') },
  gecentreerd: { textAlign: 'center' },
  doorgestreept: { textDecorationLine: 'line-through' },
  // QS8-1064 (K50): één schaal, 34/26/20/17/15/13, en één kapitaalstijl van 12. Sinds QS8-921 (optie K) komt de maat
  // uit `useTypeschaal()` in het component, zodat de computer met een muis 30/23/18/15/13/13 krijgt; hier staat alleen
  // het gewicht. De kapitaalstijl is op beide schalen gelijk en blijft hier.
  heading: { ...lettertype('700') },
  subheading: { ...lettertype('600') },
  body: { ...lettertype('400') },
  caption: { ...lettertype('400') },
  eyebrow: { ...kapitaal, ...lettertype('600') },
  sectiekop: { ...kapitaal, ...lettertype('600') },
  veldlabel: { ...kapitaal, ...lettertype('600') },
});
