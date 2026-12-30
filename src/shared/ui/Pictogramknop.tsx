import { useEffect, useRef, useState, type RefObject } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { knopkleuren, knopmaat, knopmaatVoor, uitgeschakeldeDekking, vorm, useTheme } from '../theme';

import { focusRing } from './a11y';
import { keuzeEigenschappen, standEigenschappen } from './keuze-aria';
import { Knopvulling } from './Knopvulling';
import { Lijnpictogram } from './Lijnpictogram';
import type { Lijnnaam } from './lijnset';
import { lettertype } from './lettertype';
import { useTypeschaal } from './useTypeschaal';
import { heeftGrofteWijzer, raakminimum, VELD_EEN_REGEL } from './raakmaat';

/**
 * De knop met één symbool in plaats van een tekst — QS8-911.
 *
 * Dezelfde vorm als `Button` (QS8-897): omlijnd, pictogramkleur `knop` (`gevaar` is rood omlijnd), de hoek uit
 * `vorm.hoek` en de raakmaat uit `raakminimum()`. Geen scherm verzint een eigen icoonknop.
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

/**
 * De glyphs uit de lijnset (`lijnset.ts`, QS8-1064) die een pictogramknop mag dragen (QS8-912: de keuze van Quinten per knop).
 * De lijst volgt de keuze van Quinten voor alle drie de PR's van QS8-912; een glyph die na de laatste PR nog geen
 * aanroeper heeft, gaat eruit. Een nieuwe glyph komt erbij met zijn eerste aanroeper.
 */
export const PICTOGRAMKNOP_GLYPHS = [
  'arrow-up',
  'arrow-down',
  'arrow-left',
  'pencil-outline',
  'trash-can-outline',
  'close',
  'close-circle-outline',
  'plus',
  'play',
  'send',
  'image-plus',
  'paperclip',
  'flag-outline',
  'microphone',
  'stop-circle-outline',
  'bell-outline',
  'eye-outline',
  'eye-off-outline',
  'chevron-left',
  'chevron-right',
  'chevron-up',
  'chevron-down',
  'refresh',
  'camera-outline',
  'map-marker-outline',
  'map-marker-off-outline',
  'share-variant-outline',
  'magnify',
  // QS8-1064 (K53): sjablonen kregen een eigen pictogram; het vergrootglas is alleen nog zoeken.
  'file-document-multiple-outline',
  'trophy-outline',
  'chart-line',
  'chat-outline',
  'account-multiple-outline',
  'cog-outline',
  'information-outline',
  // QS8-1000: de knoppen die van tekst een symbool werden.
  'check',
  'undo',
  'arrow-right',
  'content-save-outline',
  'calendar-edit',
  'calendar-week',
  'calendar-check',
  'pause',
  'bullseye-arrow',
  'account-outline',
  'account-group-outline',
  'archive-arrow-up-outline',
  'view-dashboard-outline',
  'checkbox-marked-circle-outline',
  'hand-clap',
  'thumb-up-outline',
  'arm-flex-outline',
  // QS8-1064 (K54): de hoofdknoppen die alleen tekst hadden, een voorstel per knop dat Quinten in de afdrukken beoordeelt.
  'lifebuoy',
  'format-list-checks',
  'account-multiple-plus-outline',
  'office-building-outline',
  'flag-checkered',
  'comment-question-outline',
] as const satisfies readonly Lijnnaam[];

export type PictogramknopGlyph = (typeof PICTOGRAMKNOP_GLYPHS)[number];

interface Props {
  readonly glyph: PictogramknopGlyph;
  readonly onPress: () => void;
  /** Verplicht, uit de catalogus. Ook de tooltip op web. */
  readonly accessibilityLabel: string;
  /** Waarom de knop uit staat of wat hij doet, voor wie het scherm niet ziet. */
  readonly accessibilityHint?: string | undefined;
  /**
   * `accent`: de hoofdactie naast gewone symboolknoppen (de verstuurknop in de chat). Dezelfde omlijnde vorm, maar de
   * rand is de accentkleur van het palet; er komt geen eigen kleur bij en geen vulling (er is geen gevulde knop, QS8-897).
   */
  readonly variant?: 'stil' | 'gevaar' | 'accent' | 'primair';
  readonly disabled?: boolean;
  /**
   * De variant met tekst: het symbool staat links van een korte tekst. Het `accessibilityLabel` blijft verplicht en
   * mag meer zeggen dan de tekst (bv. met de titel erbij).
   */
  readonly tekst?: string;
  /** Vult de beschikbare breedte (zoals `Button`). */
  readonly block?: boolean;
  /** Een knop met een stand (microfoon, oog): aan of uit. Op web `aria-pressed`, op native `selected`. */
  readonly gekozen?: boolean | undefined;
  /** Een knop die iets open- en dichtklapt (de i van `Toelichting`, QS8-920): op web `aria-expanded`, op native `expanded`. */
  readonly uitgeklapt?: boolean | undefined;
  /** Alleen native-schermlezerstand `busy` (de microfoon, QS8-803). Zet geen `aria-busy` op web: dat doet `gekozen` niet en dit ook niet. */
  readonly bezig?: boolean;
  /**
   * Staat naast een invoerveld (de microfoon, QS8-1042): even hoog en breed als een veld van één regel
   * (`VELD_EEN_REGEL`), en op een aanraakscherm nooit kleiner dan de raakmaat.
   */
  readonly naastVeld?: boolean;
  /** Een lopende handeling: de knop toont een spinner in plaats van het symbool en neemt geen tik meer aan. Zet `busy`. */
  readonly laden?: boolean;
}

const GLYPHGROOTTE = 18;

/** De kleuren per variant: `accent` is de stille knop met de accentkleur van het palet als rand. */
function kleurenVan(c: ReturnType<typeof useTheme>['colors'], variant: 'stil' | 'gevaar' | 'accent' | 'primair') {
  // ⚠️ `stil` is hier de omlijnde norm (`secundair`): een losse pictogramknop houdt zijn rand, ook nu de stille
  //    tekstknop er sinds K02 geen meer heeft. `primair` is de gevulde hoofdknop (K02, K54).
  if (variant === 'primair' || variant === 'gevaar') return knopkleuren(c, variant);
  const k = knopkleuren(c, 'secundair');
  return variant === 'accent' ? { ...k, rand: c.accent } : k;
}

/** De vorm van één stand van de knop; apart van het component zodat dat onder de vijftig regels blijft (regel 15). */
function knopStijl(o: {
  readonly theme: ReturnType<typeof useTheme>;
  readonly variant: 'stil' | 'gevaar' | 'accent' | 'primair';
  readonly disabled: boolean;
  readonly actief: boolean;
  readonly pressed: boolean;
  readonly heeftFocus: boolean;
  readonly metTekst: boolean;
  readonly block: boolean;
  readonly naastVeld: boolean;
}) {
  const kleur = kleurenVan(o.theme.colors, o.variant);
  const raak = raakminimum(Platform.OS, heeftGrofteWijzer());
  const minimum = o.naastVeld ? Math.max(raak ?? 0, VELD_EEN_REGEL) : raak;
  return [
    styles.knop,
    {
      borderRadius: vorm.hoek,
      borderWidth: knopmaat.norm.borderWidth,
      minHeight: minimum ?? GLYPHGROOTTE + 12,
      minWidth: minimum ?? GLYPHGROOTTE + 12,
      // Met tekst even hoog als een tekstknop: de opvulling van `knopmaat.norm`, niet alleen een ondergrens (QS8-1064).
      ...(o.metTekst
        ? { paddingVertical: knopmaat.norm.paddingVertical, paddingHorizontal: knopmaat.norm.paddingHorizontal, gap: 8, flexDirection: 'row' as const }
        : {}),
      ...(o.block ? { alignSelf: 'stretch' as const } : {}),
      backgroundColor: o.actief ? kleur.achtergrondActief : kleur.achtergrond,
      borderColor: o.actief || o.pressed ? kleur.randActief : kleur.rand,
      opacity: o.disabled ? uitgeschakeldeDekking(o.variant, o.theme.dark) : o.pressed ? 0.82 : 1,
    },
    focusRing(o.theme, o.heeftFocus),
  ];
}

/** De tooltip op web: `Pressable` geeft `title` niet door, dus hij gaat op de DOM-knoop. */
function useTooltip(ref: RefObject<View | null>, label: string) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    (ref.current as unknown as HTMLElement | null)?.setAttribute('title', label);
  }, [ref, label]);
}

/**
 * Het symbool (of de spinner) met de tekst eronder of ernaast; apart voor regel 15.
 *
 * ⚠️ **Het symbool staat in een `View`, en dat is geen opvulling (QS8-1088).** De vulling van de gevulde hoofdknop
 *    (`Knopvulling`, uiterlijk C) is `position: absolute` met `z-index: 0`. Een kale `<svg>` is `position: static`, en
 *    op het web tekent een gepositioneerde laag over alles wat niet gepositioneerd is. 📏 Het plusteken van "Nieuwe
 *    groep" was zo in alle vijf de C-uiterlijken weg, in donker en licht, terwijl de tekst ernaast (een `div` met
 *    `position: relative`) wel zichtbaar was. Een `View` is op het web `relative` en komt in boomvolgorde ná de
 *    vulling. `tests/browser/hoofdknop-symbool.test.ts` meet het op de echte export.
 */
function Inhoud({ glyph, tekst, laden, kleur }: { readonly glyph: PictogramknopGlyph; readonly tekst: string | undefined; readonly laden: boolean; readonly kleur: string }) {
  const schaal = useTypeschaal();
  return (
    <>
      {laden ? (
        <ActivityIndicator size="small" color={kleur} />
      ) : (
        <View>
          <Lijnpictogram naam={glyph} size={GLYPHGROOTTE} color={kleur} />
        </View>
      )}
      {tekst === undefined ? null : (
        <Text style={[lettertype(knopmaat.norm.gewicht), { color: kleur, fontSize: knopmaatVoor(schaal).norm.fontSize, lineHeight: knopmaat.norm.lineHeight, letterSpacing: knopmaat.norm.letterSpacing }]}>
          {tekst}
        </Text>
      )}
    </>
  );
}

export function Pictogramknop({
  glyph,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  variant = 'stil',
  disabled = false,
  tekst,
  block = false,
  gekozen,
  uitgeklapt,
  bezig,
  laden = false,
  naastVeld = false,
}: Props) {
  const theme = useTheme();
  const [heeftFocus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);
  const ref = useRef<View>(null);
  const kleur = kleurenVan(theme.colors, variant);
  const keuzeAria = gekozen === undefined ? undefined : keuzeEigenschappen(gekozen, Platform.OS === 'web');
  const klapAria = uitgeklapt === undefined ? undefined : standEigenschappen({ expanded: uitgeklapt }, Platform.OS === 'web');

  useTooltip(ref, accessibilityLabel);

  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={disabled || laden}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      {...(accessibilityHint === undefined ? {} : { accessibilityHint })}
      accessibilityState={{ disabled: disabled || laden, ...(bezig === undefined && !laden ? {} : { busy: laden || bezig === true }), ...keuzeAria?.state, ...klapAria?.state }}
      {...keuzeAria?.aria}
      {...klapAria?.aria}
      style={({ pressed }) =>
        knopStijl({ theme, variant, disabled: disabled || laden, actief: !(disabled || laden) && hover, pressed, heeftFocus, metTekst: tekst !== undefined, block, naastVeld })
      }
    >
      {/* Uitgeschakeld in licht zonder verloop: zie `uitgeschakeldeDekking` (QS8-1064). */}
      {variant === 'primair' && !((disabled || laden) && !theme.dark) ? <Knopvulling /> : null}
      <Inhoud glyph={glyph} tekst={tekst} laden={laden} kleur={kleur.tekst} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  knop: { alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
});
