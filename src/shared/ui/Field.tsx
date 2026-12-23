import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { t } from '../i18n';
import { space, useTheme, vorm } from '../theme';

import { focusRing } from './a11y';
import { Microfoon } from './Microfoon';
import { heeftGrofteWijzer, raakminimum, VELD_REGELHOOGTE } from './raakmaat';
import { Pictogramknop } from './Pictogramknop';
import { Caption, Veldlabel } from './Text';
import { invoerProps, knopSleutel } from './wachtwoordveld';

/**
 * Eén invoerveld met label en foutmelding.
 *
 * ⚠️ De foutmelding staat onder het veld en is óók aan de rand te zien, want
 *    kleur alleen is geen mededeling voor wie kleurenblind is. En de melding
 *    blijft staan: hem laten verdwijnen zodra iemand begint te typen betekent
 *    dat je hem kwijt bent op het moment dat je hem wilt nalezen.
 *
 * ⚠️ **Een wachtwoordveld hoort hier en niet in het scherm** (QS8-249). Zet
 *    `wachtwoord` in plaats van `secureTextEntry`, dan krijgt élk wachtwoordveld
 *    de spiekknop — nu en bij elk formulier dat er later bij komt. Eén plek die
 *    weet hoe een wachtwoordveld eruitziet.
 *
 * ⚠️ **De microfoon hoort hier om precies dezelfde reden** (QS8-250). Eén plek
 *    die weet wanneer een veld ingesproken kan worden, in plaats van een knop
 *    die per scherm wordt nagebouwd — en dan bij het volgende formulier
 *    ontbreekt. Welke velden hem krijgen staat in `magSpraak()`; op een browser
 *    zonder herkenner en op native staat er niets.
 */

interface Props extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  readonly label: string;
  /** Korte uitleg onder het label. Voor wat niet in het label past. */
  readonly hint?: string | undefined;
  readonly error?: string | undefined;
  /**
   * Verbergt de invoer en tekent een knop om hem tijdelijk te tonen.
   *
   * ⚠️ Gebruik dit in plaats van `secureTextEntry`. Wie die laatste zelf zet,
   *    krijgt een veld zonder knop — en `tests/beloftes/wachtwoordveld.test.ts`
   *    wordt daar rood van.
   */
  readonly wachtwoord?: boolean | undefined;
  /** Geen microfoon bij dit veld: voor een scherm dat belooft dat er niets wordt verstuurd (QS8-937). */
  readonly zonderSpraak?: boolean | undefined;
  /**
   * De knoppen van dit veld, zoals opslaan en annuleren (QS8-1024). Ze staan in één rij onder het veld; zie
   * `Knoppenrij`. De microfoon staat daar niet in maar rechts naast het veld (QS8-1042).
   */
  readonly knoppen?: React.ReactNode;
  /** Een korte regel direct onder het veld, zoals een tekenteller. Staat boven de knoppen. */
  readonly onderschrift?: string | undefined;
}

export function Field({ label, hint, error, wachtwoord = false, zonderSpraak = false, knoppen, onderschrift, ...rest }: Props) {
  const theme = useTheme();
  const [heeftFocus, setFocus] = useState(false);

  // ⚠️ Begint altijd verborgen. Tonen is een handeling, geen stand die je erft.
  const [zichtbaar, setZichtbaar] = useState(false);
  const c = theme.colors;

  return (
    <View style={styles.blok}>
      <Veldlabel>{label}</Veldlabel>
      {hint === undefined ? null : <Caption>{hint}</Caption>}

      {/*
        ⚠️ **De microfoon beslist zelf of hij past** (QS8-250) — zie `magSpraak()`
           in `spraakveld.ts`. Bij een wachtwoord-, e-mail- of getalveld, op een
           browser zonder herkenner en op native tekent hij niets. Past hij, dan staat
           hij rechts naast het veld (QS8-1042); de knoppen staan eronder.
      */}
      <Microfoon
        veldlabel={label}
        veld={{ wachtwoord, zonderSpraak, ...rest }}
        knoppen={knoppen}
        invoer={
          <TextInput
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            placeholderTextColor={c.grey}
            accessibilityLabel={label}
            {...(error === undefined ? {} : { accessibilityHint: error })}
            style={[styles.veld, veldKleur(c, error !== undefined), focusRing(theme, heeftFocus)]}
            {...invoerProps({ wachtwoord, zichtbaar, opgegeven: rest })}
          />
        }
        onder={
          <>
            {onderschrift === undefined ? null : <Caption>{onderschrift}</Caption>}
            {/* ⚠️ De fout staat bij het veld en vóór de knoppen (QS8-1024): wie op opslaan drukt, leest hem erboven. */}
            {error === undefined ? null : <Caption danger>{error}</Caption>}
          </>
        }
      />

      {/*
        ⚠️ **Niet automatisch weer verbergen na een paar seconden.** Dat is
           precies het moment waarop je nog aan het lezen bent. De knop blijft
           staan tot je hem zelf omzet.
      */}
      {!wachtwoord ? null : (
        <View style={styles.spiek}>
          <Pictogramknop
            glyph={zichtbaar ? 'eye-off-outline' : 'eye-outline'}
            onPress={() => setZichtbaar((z) => !z)}
            accessibilityLabel={t(knopSleutel(zichtbaar))}
            gekozen={zichtbaar}
          />
        </View>
      )}

    </View>
  );
}

/** Vulling, rand en tekst van het veld, met de raakmaat van een aanraakscherm (QS8-897). Een fout kleurt de rand. */
function veldKleur(c: ReturnType<typeof useTheme>['colors'], fout: boolean) {
  return {
    backgroundColor: c.panelDark,
    borderColor: fout ? c.red : c.border,
    color: c.text,
    minHeight: raakminimum(Platform.OS, heeftGrofteWijzer()),
  };
}

const styles = StyleSheet.create({
  blok: { gap: 5 },
  // Rechts uitgelijnd onder het veld: dicht bij wat hij bedient, en hij duwt
  // de foutmelding niet opzij.
  spiek: { alignSelf: 'flex-end', paddingVertical: 2 },
  // Exact het veld van de tracker (QS8-897, `index.css:1681-1700`): 14px, regelhoogte 1,3, padding 6/10; de hoek is die van het blok (QS8-1026).
  // Bij focus wordt de rand accentkleurig (`focusRing`). Geen 44 meer; op een aanraakscherm 32 (`raakmaat.ts`).
  veld: {
    borderWidth: 1,
    borderRadius: vorm.hoek,
    paddingVertical: space.veld.paddingVertical,
    paddingHorizontal: space.veld.paddingHorizontal,
    fontSize: 14,
    lineHeight: VELD_REGELHOOGTE,
  },
});
