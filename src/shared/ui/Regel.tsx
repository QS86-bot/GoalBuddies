import { Children, isValidElement } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Polyline } from 'react-native-svg';

import { regel, useTheme } from '../theme';

import { heeftGrofteWijzer, isAanraak, raakDagelijks, vakBreedte } from './raakmaat';
import { spatieActiveert, standEigenschappen } from './keuze-aria';
import { Body, Caption } from './Text';

/**
 * Eén lijstregel, zoals in de Status Tracker (QS8-898, `.todo-regel`, `index.css:4764-4806`): links een vast vak
 * voor het vinkje, de statusstip of een markering, daarachter in één kolom de titel, de omschrijving en de meta,
 * allemaal op dezelfde x, met 8 ertussen.
 *
 * ⚠️ **Geen scherm verzint zijn eigen inspringing.** Dit bestand en `Sectie.tsx` zijn de enige plekken waar een
 *    linkermarge of -padding mag staan; `tests/beloftes/geen-eigen-inspringing.test.ts` bewaakt dat, en toetst
 *    bovendien dat Lijst en Meldingen echte regels renderen.
 *
 * ⚠️ **De stip draagt nooit de betekenis alleen.** Hij is voor hulpmiddelen verborgen; wat hij zegt staat in
 *    tekst in `meta`. Vorm onderscheidt, kleur versterkt (zoals `Afvinkcirkel`).
 */

export type StipToon = 'progress' | 'pending' | 'atRisk' | 'neutral';
export type StipVorm = 'cirkel' | 'ring' | 'driehoek' | 'ruit';

export type Markering =
  | {
      readonly soort: 'vinkje';
      readonly aan: boolean;
      readonly onWissel: () => void;
      readonly bezig?: boolean;
      readonly uitgeschakeld?: boolean;
    }
  | { readonly soort: 'stip'; readonly toon: StipToon; readonly vorm: StipVorm }
  | { readonly soort: 'leeg' };

interface RegelProps {
  readonly markering: Markering;
  readonly titel: string;
  readonly omschrijving?: string | null | undefined;
  /** Gedempte regels onder de titel; elk kind is een eigen regel. */
  readonly meta?: React.ReactNode;
  /** Knoppen, in de tekstkolom onder de meta. */
  readonly acties?: React.ReactNode;
  /**
   * Eén kleine bediening rechts van de tekstkolom, op de eerste regel (de meer-knop, QS8-1062). Niet samen met
   * `onPress`: een knop in een link is een geneste interactieve rol.
   */
  readonly rechts?: React.ReactNode;
  /** Extra inhoud in de tekstkolom (een deelblok, een aanleiding). */
  readonly children?: React.ReactNode;
  /** Maakt de hele regel tikbaar (een link naar het detail). */
  readonly onPress?: () => void;
  /**
   * De meta en de stand als tekst, voor het label van een tikbare regel (QS8-1061 punt 26). `meta` is opmaak en
   * geen tekst, en de stip is voor hulpmiddelen verborgen: wat ze zeggen moet hier staan, anders hoort een
   * schermlezer alleen de titel.
   */
  readonly metaLabel?: string | undefined;
}

/**
 * Het label van een tikbare regel: titel, omschrijving, meta en stand, in de volgorde van het scherm (QS8-1061
 * punt 26). Een `accessibilityLabel` vervangt de inhoud voor een schermlezer; met alleen de titel ging de rest verloren.
 */
export function regelLabel(titel: string, omschrijving: string | null | undefined, metaLabel: string | undefined): string {
  return [titel, omschrijving, metaLabel]
    .map((deel) => (deel ?? '').trim())
    .filter((deel) => deel !== '')
    .join(', ');
}

/** De maten van een regel, los van de layout zodat een test ze kan toetsen. */
export function regelMaten(
  soort: Markering['soort'],
  platform: string,
  grof: boolean,
): { vak: number; gap: number; tekstX: number } {
  const vak = vakBreedte(soort, platform, grof);
  return { vak, gap: regel.gap, tekstX: vak + regel.gap };
}

export function Regel({ markering, titel, omschrijving, meta, metaLabel, acties, rechts, children, onPress }: RegelProps) {
  const af = markering.soort === 'vinkje' && markering.aan;
  const tekst = (omschrijving ?? '').trim();
  const maten = regelMaten(markering.soort, Platform.OS, heeftGrofteWijzer());

  const kolom = (
    <View testID="regel-tekst" style={styles.kolom}>
      <Body muted={af} doorgestreept={af}>
        {titel}
      </Body>
      {tekst === '' ? null : <Caption>{tekst}</Caption>}
      {meta === undefined || meta === null ? null : <View style={styles.meta}>{meta}</View>}
      {acties === undefined || acties === null ? null : <View style={styles.acties}>{acties}</View>}
      {children}
    </View>
  );

  const rij = (
    <View testID="regel-rij" style={[styles.rij, { columnGap: regel.gap }]}>
      <View
        testID="regel-vak"
        style={[styles.vak, { width: maten.vak }]}
        {...(markering.soort === 'vinkje'
          ? {}
          : { 'aria-hidden': true, importantForAccessibility: 'no-hide-descendants' as const })}
      >
        <Markeringsvak markering={markering} titel={titel} />
      </View>
      {kolom}
      {rechts === undefined || rechts === null ? null : <View style={styles.rechts}>{rechts}</View>}
    </View>
  );

  // Een checkbox in een link is een geneste interactieve rol: bij een vinkje is de regel zelf niet tikbaar.
  if (onPress === undefined || markering.soort === 'vinkje') return rij;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={regelLabel(titel, tekst, metaLabel)} onPress={onPress}>
      {rij}
    </Pressable>
  );
}

/**
 * Een lijst regels in één vlak, met een rand tussen de regels en niet na de laatste. De rand zit hier en niet
 * in `Regel`: een scherm wikkelt zijn regel in een eigen component, en die kan geen `laatste` doorgeven.
 */
export function Regellijst({ children }: { readonly children: React.ReactNode }) {
  const c = useTheme().colors;
  const kinderen = Children.toArray(children).filter(isValidElement);
  return (
    <View>
      {kinderen.map((kind, i) => (
        <View
          key={kind.key ?? i}
          style={i === kinderen.length - 1 ? undefined : { borderBottomWidth: 1, borderBottomColor: c.border }}
        >
          {kind}
        </View>
      ))}
    </View>
  );
}

function Markeringsvak({ markering, titel }: { readonly markering: Markering; readonly titel: string }) {
  if (markering.soort === 'vinkje') return <Vinkje markering={markering} titel={titel} />;
  if (markering.soort === 'stip') return <Stip toon={markering.toon} vorm={markering.vorm} />;
  return null;
}

function Vinkje({ markering, titel }: { readonly markering: Extract<Markering, { soort: 'vinkje' }>; readonly titel: string }) {
  const theme = useTheme();
  const uit = markering.bezig === true || markering.uitgeschakeld === true;
  const kleur = markering.aan ? theme.roles.progress : theme.colors.textSecondary;
  const maat = regel.vak;
  // ⚠️ Het raakvlak is de Pressable zelf en niet `hitSlop`: react-native-web kent `hitSlop` niet (gemeten in 0.21.2,
  //    het staat niet in `_excluded` van Pressable), en op web draait de app. Op aanraak is hij 44 hoog (K55), met een muis 24, en groeit hij met
  //    een negatieve marge buiten het vak, zodat de x en de hoogte van de regel niet verspringen.
  const grof = isAanraak(Platform.OS, heeftGrofteWijzer());
  // QS8-1064 (K55): het vinkje is een dagelijkse handeling, dus 44 op aanraak en 24 met een muis.
  const hoogte = raakDagelijks(Platform.OS, grof);
  const vak = vakBreedte('vinkje', Platform.OS, grof);
  const breedte = Math.max(vak, hoogte);
  const raak = {
    width: breedte,
    minHeight: hoogte,
    marginVertical: -(hoogte - maat) / 2,
    marginHorizontal: -(breedte - vak) / 2,
    justifyContent: 'center' as const,
  };

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={titel}
      accessibilityState={{ checked: markering.aan, busy: markering.bezig === true, disabled: uit }}
      style={[{ alignItems: 'center' }, raak]}
      disabled={uit}
      onPress={markering.onWissel}
      {...standEigenschappen({ checked: markering.aan, busy: markering.bezig === true }, Platform.OS === 'web').aria}
      {...spatieActiveert(markering.onWissel, uit, Platform.OS === 'web')}
    >
      <Svg width={maat} height={maat} viewBox="0 0 13 13" aria-hidden importantForAccessibility="no-hide-descendants">
        <Path
          d="M 1.5 0.5 H 11.5 Q 12.5 0.5 12.5 1.5 V 11.5 Q 12.5 12.5 11.5 12.5 H 1.5 Q 0.5 12.5 0.5 11.5 V 1.5 Q 0.5 0.5 1.5 0.5 Z"
          fill={markering.aan ? kleur : 'none'}
          stroke={kleur}
          strokeWidth={1}
        />
        {markering.aan ? (
          <Polyline points="3,6.8 5.6,9.3 10,3.9" fill="none" stroke={theme.colors.panel} strokeWidth={1.6} />
        ) : null}
      </Svg>
    </Pressable>
  );
}

function Stip({ toon, vorm: soort }: { readonly toon: StipToon; readonly vorm: StipVorm }) {
  const theme = useTheme();
  const kleur = theme.roles[toon === 'neutral' ? 'neutral' : toon];
  const m = regel.vak / 2;
  const r = regel.stip / 2;
  return (
    <Svg width={regel.vak} height={regel.vak} viewBox="0 0 13 13" aria-hidden importantForAccessibility="no-hide-descendants">
      {soort === 'cirkel' ? <Circle cx={m} cy={m} r={r} fill={kleur} /> : null}
      {soort === 'ring' ? <Circle cx={m} cy={m} r={r - 0.75} fill="none" stroke={kleur} strokeWidth={1.5} /> : null}
      {soort === 'driehoek' ? <Path d={`M ${m} ${m - r} L ${m + r} ${m + r - 1} L ${m - r} ${m + r - 1} Z`} fill={kleur} /> : null}
      {soort === 'ruit' ? <Path d={`M ${m} ${m - r} L ${m + r} ${m} L ${m} ${m + r} L ${m - r} ${m} Z`} fill={kleur} /> : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 5 },
  // Het vak staat op de eerste tekstregel: dezelfde hoogte als een regel van `Body`.
  vak: { alignItems: 'center', justifyContent: 'flex-start', paddingTop: 3 },
  kolom: { flex: 1, minWidth: 0, gap: regel.metaGap },
  // Geen negatieve marge: met -5 raakte de knop de scheidingslijn boven de rij (afdrukken QS8-1062).
  rechts: { alignSelf: 'flex-start' },
  meta: { gap: regel.metaGap },
  // Kolom en niet rij: een knoprij die een scherm zelf meegeeft (`Regelknoppen`, `Stapknoppen`) wikkelt dan binnen
  // de kolom in plaats van er rechts overheen te steken (gezien op 390 in de eerste afdrukken van QS8-898).
  acties: { gap: 8, marginTop: 4 },
});
