import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { knopkleuren, knopmaat, knopmaatVoor, uitgeschakeldeDekking, useTheme, vorm, type KnopVariant, type Typeschaal } from '../theme';

import { focusRing } from './a11y';
import { keuzeEigenschappen } from './keuze-aria';
import { Pictogramknop, type PictogramknopGlyph } from './Pictogramknop';
import { Knopvulling } from './Knopvulling';
import { lettertype } from './lettertype';
import { useTypeschaal } from './useTypeschaal';
import { heeftGrofteWijzer, raakminimum } from './raakmaat';

/**
 * De knop, exact zoals de Status Tracker (QS8-897).
 *
 * Eén vorm en twee uitzonderingen. Elke knop is omlijnd en klein: 12px tekst in de accentkleur op `panelDark`,
 * een rand van 1px en de hoek van het blok (`vorm.hoek`, QS8-1026). Bij hover, focus of gekozen wordt alleen de
 * rand accentkleurig. `gevaar` is
 * verwijderen (rood omlijnd), `link` een tekstactie (onderstreept, 13px). De kleuren per variant staan in
 * `shared/theme/knop.ts` en worden daar per uiterlijk getoetst; `primair`, `secundair` en `stil` tekenen
 * dezelfde knop (zie de kop van dat bestand).
 *
 * ⚠️ Een zesde variant is bijna altijd een teken dat het scherm te veel gelijkwaardige keuzes aanbiedt.
 */

export type ButtonVariant = KnopVariant;

interface Props {
  readonly children: string;
  readonly onPress: () => void;
  readonly variant?: ButtonVariant;
  readonly disabled?: boolean;
  /** Toont een spinner en blokkeert een tweede druk. */
  readonly busy?: boolean;
  /** Vult de beschikbare breedte. */
  readonly block?: boolean;
  /** Verplicht zodra het label alleen niet genoeg zegt buiten zijn context. */
  readonly accessibilityLabel?: string;
  /** Waarom de knop uit staat of wat hij doet, voor wie het scherm niet ziet. */
  readonly accessibilityHint?: string | undefined;
  /**
   * Voor een keuzeknop: is deze gekozen? Zonder dit leest een schermlezer elke keuze als ongekozen. Op web
   * komt dit als `aria-pressed` in de DOM, op native als `accessibilityState.selected`; zie `keuze-aria.ts`.
   */
  readonly gekozen?: boolean | undefined;
  /**
   * Teken alleen dit symbool in plaats van de tekst (QS8-1000). De tekst blijft verplicht: die is de naam voor de
   * schermlezer en de tooltip, dus een symboolknop zonder naam bestaat niet. Welke knoppen hun tekst houden, bewaakt
   * `tests/beloftes/symboolknoppen-qs8-1000.test.ts`.
   */
  readonly symbool?: PictogramknopGlyph | undefined;
  /** Het symbool met de tekst ernaast: verwijderen en delen (keuze 9 en 11 van Quinten). */
  readonly metTekst?: boolean;
}

export function Button(props: Props) {
  return props.symbool === undefined ? <Tekstknop {...props} /> : <Symboolknop {...props} symbool={props.symbool} />;
}

/** ⚠️ `block` telt alleen met tekst: een symbool alleen wordt nooit een brede balk. */
/**
 * ⚠️ **De hoofdknop is nooit alleen een symbool** (QS8-1064, K54 A): `variant="primair"` met een `symbool` krijgt
 *    altijd zijn tekst erbij, en is gevuld zoals elke hoofdknop (K02). Een losse knop in een rij mag een symbool
 *    blijven; dat is elke andere variant zonder `metTekst`.
 */
function Symboolknop({ symbool, metTekst = false, children, block = false, busy = false, variant, accessibilityLabel, ...rest }: Props & { readonly symbool: PictogramknopGlyph }) {
  const hoofd = variant === 'primair';
  const tekst = metTekst || hoofd;
  return (
    <Pictogramknop
      {...rest}
      glyph={symbool}
      variant={variant === 'gevaar' ? 'gevaar' : hoofd ? 'primair' : 'stil'}
      laden={busy}
      block={tekst && block}
      accessibilityLabel={accessibilityLabel ?? children}
      {...(tekst ? { tekst: children } : {})}
    />
  );
}

function Tekstknop({
  children,
  onPress,
  variant = 'secundair',
  disabled = false,
  busy = false,
  block = false,
  accessibilityLabel,
  accessibilityHint,
  gekozen,
}: Props) {
  const theme = useTheme();
  const schaal = useTypeschaal();
  const [heeftFocus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);

  const kleur = knopkleuren(theme.colors, variant);
  const minimum = raakminimum(Platform.OS, heeftGrofteWijzer());
  const uit = disabled || busy;
  const keuzeAria = gekozen === undefined ? undefined : keuzeEigenschappen(gekozen, Platform.OS === 'web');

  return (
    <Pressable
      onPress={onPress}
      disabled={uit}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityRole="button"
      accessibilityState={{ disabled: uit, busy, ...keuzeAria?.state }}
      {...keuzeAria?.aria}
      {...(accessibilityLabel === undefined ? {} : { accessibilityLabel })}
      {...(accessibilityHint === undefined ? {} : { accessibilityHint })}
      style={({ pressed }) => [
        ...knopStijl({ variant, block, uit, hover, pressed, gekozen: gekozen === true, minimum, theme }),
        focusRing(theme, heeftFocus),
      ]}
    >
      {/* Uitgeschakeld in licht zonder verloop: zie `uitgeschakeldeDekking` (QS8-1064). */}
      {variant === 'primair' && !(uit && !theme.dark) ? <Knopvulling /> : null}
      <View style={styles.inhoud}>
        {busy ? <ActivityIndicator size="small" color={kleur.tekst} /> : null}
        <Text style={labelStijl(variant, kleur.tekst, schaal)}>{children}</Text>
      </View>
    </Pressable>
  );
}

function maatVan(variant: ButtonVariant) {
  return variant === 'link' ? knopmaat.link : knopmaat.norm;
}

/** Het label: de lettergrootte volgt de typeschaal (QS8-921), regelhoogte en afstanden niet (`knopmaatVoor`). */
function labelStijl(variant: ButtonVariant, kleur: string, schaal: Typeschaal) {
  const m = knopmaatVoor(schaal);
  const { fontSize, lineHeight, letterSpacing, gewicht } = variant === 'link' ? m.link : m.norm;
  return [styles.label, lettertype(gewicht), { color: kleur, fontSize, lineHeight, letterSpacing }, variant === 'link' ? styles.onderstreept : null];
}

interface Stand {
  readonly variant: ButtonVariant;
  readonly block: boolean;
  readonly uit: boolean;
  readonly hover: boolean;
  readonly pressed: boolean;
  readonly gekozen: boolean;
  readonly minimum: number | undefined;
  readonly theme: ReturnType<typeof useTheme>;
}

/** De vorm en de kleur van de knop in één stand. Hover, gekozen en (op native, waar geen hover bestaat) ingedrukt: alleen de rand wordt accentkleurig. */
function knopStijl({ variant, block, uit, hover, pressed, gekozen, minimum, theme }: Stand) {
  const kleur = knopkleuren(theme.colors, variant);
  const maat = maatVan(variant);
  const actief = !uit && (hover || pressed || gekozen);
  return [
    styles.knop,
    {
      borderRadius: vorm.hoek,
      borderWidth: maat.borderWidth,
      paddingVertical: maat.paddingVertical,
      paddingHorizontal: maat.paddingHorizontal,
    },
    minimum === undefined ? null : { minHeight: minimum, minWidth: minimum },
    block ? styles.block : null,
    {
      backgroundColor: actief && hover ? kleur.achtergrondActief : kleur.achtergrond,
      borderColor: actief ? kleur.randActief : kleur.rand,
      // Uitgeschakeld zoals de tracker (0,55; een gevulde knop in licht 0,75, zie `uitgeschakeldeDekking`); ingedrukt
      // iets doorzichtig, zodat je voelt dat je hem raakt.
      opacity: uit ? uitgeschakeldeDekking(variant, theme.dark) : pressed ? 0.82 : 1,
    },
  ];
}

const styles = StyleSheet.create({
  knop: { justifyContent: 'center', alignSelf: 'flex-start' },
  block: { alignSelf: 'stretch' },
  inhoud: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  label: { textAlign: 'center' },
  onderstreept: { textDecorationLine: 'underline' },
});
