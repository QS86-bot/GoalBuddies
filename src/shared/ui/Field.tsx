import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { t } from '../i18n';
import { space, useTheme, voorbeeldtekstKleur, vorm } from '../theme';

import { focusRing } from './a11y';
import { lettertype } from './lettertype';
import { useTypeschaal } from './useTypeschaal';
import { Microfoon } from './Microfoon';
import { heeftGrofteWijzer, raakminimum, VELD_EEN_REGEL, VELD_REGELHOOGTE } from './raakmaat';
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
 *    weet hoe een wachtwoordveld eruitziet. De knop staat ín het veld (QS8-1063).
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
   * Verbergt de invoer en tekent rechts in het veld een knop om hem tijdelijk te tonen.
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
          <Veldinvoer label={label} error={error} wachtwoord={wachtwoord} opgegeven={rest} />
        }
        onder={
          <>
            {onderschrift === undefined ? null : <Caption>{onderschrift}</Caption>}
            {/* ⚠️ De fout staat bij het veld en vóór de knoppen (QS8-1024): wie op opslaan drukt, leest hem erboven. */}
            {error === undefined ? null : <Caption danger>{error}</Caption>}
          </>
        }
      />
    </View>
  );
}

type Inhoudsmaat = NonNullable<TextInputProps['onContentSizeChange']>;

/**
 * Een veld van meerdere regels groeit mee met zijn tekst — QS8-1042.
 *
 * ⚠️ **Op web groeit een `textarea` niet vanzelf.** react-native-web tekent hem met een vaste hoogte van twee regels,
 *    en de rest valt eronder weg. Dat was al zo; sinds de microfoon naast het veld staat is het veld smaller, en dan
 *    valt het vaker op. `onContentSizeChange` geeft de hoogte van de inhoud (de `scrollHeight`, met de padding); de
 *    rand van 1 boven en onder komt erbij. Op native groeit een veld van meerdere regels zelf.
 *
 * ⚠️ Een `onContentSizeChange` van de aanroeper gaat gewoon door.
 */
function useMeegroeien(meerdereRegels: boolean, doorgeven: Inhoudsmaat | undefined) {
  const [inhoud, setInhoud] = useState<number | null>(null);
  const onContentSizeChange: Inhoudsmaat = (e) => {
    if (meerdereRegels && Platform.OS === 'web') setInhoud(e.nativeEvent.contentSize.height);
    doorgeven?.(e);
  };
  return { stijl: inhoud === null ? null : { minHeight: inhoud + 2 }, onContentSizeChange };
}

/** Het invoerveld zelf, met focusrand en meegroeien; apart van `Field` voor regel 15. */
function Veldinvoer({ label, error, wachtwoord, opgegeven }: {
  readonly label: string;
  readonly error: string | undefined;
  readonly wachtwoord: boolean;
  readonly opgegeven: Omit<TextInputProps, 'style' | 'placeholderTextColor'>;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const schaal = useTypeschaal();
  const [heeftFocus, setFocus] = useState(false);
  // ⚠️ Begint altijd verborgen. Tonen is een handeling, geen stand die je erft.
  const [zichtbaar, setZichtbaar] = useState(false);
  const groei = useMeegroeien(opgegeven.multiline === true, opgegeven.onContentSizeChange);
  const invoer = (
    <TextInput
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      placeholderTextColor={voorbeeldtekstKleur(c)}
      accessibilityLabel={label}
      {...(error === undefined ? {} : { accessibilityHint: error })}
      {...invoerProps({ wachtwoord, zichtbaar, opgegeven })}
      style={[styles.veld, { fontSize: schaal.tekst.fontSize }, veldKleur(c, error !== undefined), wachtwoord && ruimteVoorOog(), groei.stijl, focusRing(theme, heeftFocus)]}
      onContentSizeChange={groei.onContentSizeChange}
    />
  );
  if (!wachtwoord) return invoer;
  return (
    <View style={styles.omhulsel}>
      {invoer}
      {/*
        ⚠️ **Niet automatisch weer verbergen na een paar seconden.** Dat is precies het moment waarop je nog aan het
           lezen bent. De knop blijft staan tot je hem zelf omzet.
      */}
      <View style={styles.oog}>
        <Pictogramknop
          glyph={zichtbaar ? 'eye-off-outline' : 'eye-outline'}
          onPress={() => setZichtbaar((z) => !z)}
          accessibilityLabel={t(knopSleutel(zichtbaar))}
          gekozen={zichtbaar}
          naastVeld
        />
      </View>
    </View>
  );
}

/** Ruimte rechts in het veld, zodat de tekst niet onder het oog loopt. Even breed als de knop (`naastVeld`). */
function ruimteVoorOog() {
  return { paddingRight: Math.max(raakminimum(Platform.OS, heeftGrofteWijzer()) ?? 0, VELD_EEN_REGEL) };
}

/**
 * Vulling, rand en tekst van het veld, met de raakmaat van een aanraakscherm (QS8-897). Een fout kleurt de rand.
 * ⚠️ De rand is `veldRand` en niet `border` (QS8-1064, K56): `border` haalt 1,15 tot 1,55, `veldRand` 3:1 in elk palet.
 */
function veldKleur(c: ReturnType<typeof useTheme>['colors'], fout: boolean) {
  return {
    backgroundColor: c.panelDark,
    borderColor: fout ? c.red : c.veldRand,
    color: c.text,
    minHeight: raakminimum(Platform.OS, heeftGrofteWijzer()),
  };
}

const styles = StyleSheet.create({
  blok: { gap: 5 },
  // Het oog ligt rechts in het veld, verticaal gecentreerd (QS8-1063).
  omhulsel: { position: 'relative' },
  oog: { position: 'absolute', top: 0, bottom: 0, right: 0, justifyContent: 'center' },
  // Het veld van de tracker (QS8-897, `index.css:1681-1700`), padding 6/10; de letter sinds QS8-1064 17 op 24; de hoek is die van het blok (QS8-1026).
  // Bij focus wordt de rand accentkleurig (`focusRing`). Geen 44 meer; op een aanraakscherm 32 (`raakmaat.ts`).
  veld: {
    borderWidth: 1,
    borderRadius: vorm.hoek,
    paddingVertical: space.veld.paddingVertical,
    paddingHorizontal: space.veld.paddingHorizontal,
    // QS8-1064 (K50): de maat `tekst` van de schaal, uit `useTypeschaal()` (QS8-921): 17, en 15 op de computer met een
    // muis. Onder 16 zoomt Safari op iOS in bij elke tik; de desktopschaal komt op een aanraakscherm nooit.
    lineHeight: VELD_REGELHOOGTE,
    ...lettertype('400'),
  },
});
