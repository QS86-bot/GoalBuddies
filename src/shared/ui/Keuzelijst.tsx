import { useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import { space, useTheme, vorm } from '../theme';

import { lettertype } from './lettertype';
import { useTypeschaal } from './useTypeschaal';
import { Lijnpictogram } from './Lijnpictogram';

import { focusRing } from './a11y';
import { spatieActiveert, standEigenschappen } from './keuze-aria';
import { gekozenOptie, LIJSTHOOGTE, REGELHOOGTE, type Keuzelijstgroep, type Keuzeoptie } from './keuzelijst-vorm';
import { Caption, Subheading } from './Text';

/**
 * De uitklaplijst: één keuze uit meer dan drie opties (QS8-1018, besluit Quinten 23-12-2026).
 *
 * ⚠️ **Een scherm gebruikt dit niet zelf.** `Choice` tekent hem zodra er meer dan drie opties zijn, en
 *    `GegroepeerdeKeuze` met kopjes ertussen. Zo staat de grens op één plek (`keuzelijst-vorm.ts`).
 *
 * ⚠️ **De lijst schuift de rest omlaag en zweeft niet.** Een zwevend vlak valt op Android buiten zijn ouder niet aan te
 *    tikken en wordt door een kaart afgekapt; dit werkt op web en native hetzelfde.
 *
 * ⚠️ **Een knop die een `radiogroup` opent, en geen `listbox`.** Een `listbox` belooft een schermlezer bediening met
 *    pijltjes. De regels zijn dezelfde radio's als de knoppen van `Choice`, met Tab, Enter en de spatiebalk.
 */
interface Props<T extends string | number> {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly groepen: readonly Keuzelijstgroep<T>[];
  readonly waarde: T;
  readonly onKies: (waarde: T) => void;
  readonly disabled?: boolean;
  /** Het label als bijschrift in plaats van als kop; zie `Choice`. */
  readonly subtiel?: boolean;
  /** Wat het dichte veld zegt, als dat meer is dan het gekozen label (QS8-1036: een voorstel én eigen woorden). */
  readonly veldtekst?: string | undefined;
  /** Staat onder de lijst zolang hij open is, en verdwijnt mee als hij dichtgaat (QS8-1036, V2 (a)). */
  readonly onder?: ReactNode;
}

export function Keuzelijst<T extends string | number>({ label, hint, groepen, waarde, onKies, disabled = false, subtiel = false, veldtekst, onder }: Props<T>) {
  const [open, setOpen] = useState(false);
  const veld = useRef<View>(null);
  const gekozen = gekozenOptie(groepen, waarde);

  // De regel met de focus verdwijnt bij het sluiten; zonder dit begint Tab weer bovenaan de pagina.
  const sluit = () => {
    setOpen(false);
    if (Platform.OS === 'web') veld.current?.focus();
  };

  // Escape sluit de open lijst, alleen op web. Is hij dicht, dan is de toets van het scherm eromheen.
  const opToets = (e: { readonly key: string; stopPropagation(): void }) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    sluit();
  };

  return (
    <View style={styles.blok} {...(Platform.OS === 'web' && open ? { onKeyDown: opToets } : {})}>
      {subtiel ? <Caption>{label}</Caption> : <Subheading>{label}</Subheading>}
      {hint === undefined ? null : <Caption>{hint}</Caption>}
      <Veld ref={veld} label={label} gekozen={veldtekst ?? gekozen?.label} open={open} disabled={disabled} onPress={() => setOpen((o) => !o)} />
      {open && !disabled ? (
        <Lijst
          label={label}
          groepen={groepen}
          waarde={waarde}
          onKies={(w) => {
            sluit();
            onKies(w);
          }}
        />
      ) : null}
      {open && !disabled ? onder : null}
    </View>
  );
}

function Veld({ ref, label, gekozen, open, disabled, onPress }: {
  readonly ref: React.Ref<View>;
  readonly label: string;
  readonly gekozen: string | undefined;
  readonly open: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const schaal = useTypeschaal();
  const [heeftFocus, setFocus] = useState(false);
  const stand = standEigenschappen({ expanded: open && !disabled }, Platform.OS === 'web');

  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={disabled}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      accessibilityRole="button"
      accessibilityLabel={t('keuzelijst.veld', { label, keuze: gekozen ?? t('keuzelijst.niets_gekozen') })}
      accessibilityState={{ ...stand.state, disabled }}
      {...stand.aria}
      style={({ pressed }) => [
        styles.veld,
        { backgroundColor: c.panelDark, borderColor: open ? c.accent : c.veldRand, opacity: disabled ? 0.55 : pressed ? 0.82 : 1 },
        focusRing(theme, heeftFocus),
      ]}
    >
      <Text style={[styles.tekst, schaal.knop, { color: gekozen === undefined ? c.textSecondary : c.text }]}>{gekozen ?? t('keuzelijst.kies')}</Text>
      <Symbool naam={open && !disabled ? 'chevron-up' : 'chevron-down'} />
    </Pressable>
  );
}

/** Versiering: wat het zegt, staat al in het label of in `aria-checked`. */
function Symbool({ naam }: { readonly naam: 'chevron-up' | 'chevron-down' | 'check' }) {
  return (
    <Lijnpictogram naam={naam} size={20} color={useTheme().colors.accent} />
  );
}

function Lijst<T extends string | number>({ label, groepen, waarde, onKies }: Pick<Props<T>, 'label' | 'groepen' | 'waarde' | 'onKies'>) {
  const c = useTheme().colors;
  const { schuif, zetGroep, zetRegel } = useGekozenInBeeld();

  return (
    <ScrollView ref={schuif} nestedScrollEnabled keyboardShouldPersistTaps="handled" style={[styles.lijst, { backgroundColor: c.panelDark, borderColor: c.border }]}>
      {groepen.map((groep) => {
        const actief = gekozenOptie([groep], waarde) !== undefined;
        return (
          <View
            key={groep.sleutel}
            accessibilityRole="radiogroup"
            accessibilityLabel={groep.label ?? label}
            onLayout={actief ? (e) => zetGroep(e.nativeEvent.layout.y) : undefined}
          >
            {groep.label === undefined ? null : <View style={styles.kopje}><Caption>{groep.label}</Caption></View>}
            {groep.opties.map((optie) => (
              <Regel key={String(optie.waarde)} optie={optie} gekozen={optie.waarde === waarde} onKies={onKies} onPlek={zetRegel} />
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

/** Schuift een lange lijst bij het openen naar de gekozen regel. De plek van een regel is binnen zijn groep, dus beide tellen. */
function useGekozenInBeeld() {
  const schuif = useRef<ScrollView>(null);
  const plek = useRef<{ groep?: number; regel?: number }>({});
  const zet = (deel: { groep?: number; regel?: number }) => {
    plek.current = { ...plek.current, ...deel };
    const { groep, regel } = plek.current;
    if (groep === undefined || regel === undefined) return;
    schuif.current?.scrollTo({ y: Math.max(0, groep + regel - 2 * REGELHOOGTE), animated: false });
  };
  return { schuif, zetGroep: (groep: number) => zet({ groep }), zetRegel: (regel: number) => zet({ regel }) };
}

function Regel<T extends string | number>({ optie, gekozen, onKies, onPlek }: {
  readonly optie: Keuzeoptie<T>;
  readonly gekozen: boolean;
  readonly onKies: (waarde: T) => void;
  readonly onPlek: (y: number) => void;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const schaal = useTypeschaal();
  const [heeftFocus, setFocus] = useState(false);
  const kies = () => onKies(optie.waarde);

  return (
    <Pressable
      onPress={kies}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onLayout={gekozen ? (e) => onPlek(e.nativeEvent.layout.y) : undefined}
      accessibilityRole="radio"
      accessibilityState={{ selected: gekozen }}
      {...standEigenschappen({ checked: gekozen }, Platform.OS === 'web').aria}
      {...spatieActiveert(kies, false, Platform.OS === 'web')}
      style={({ pressed }) => [styles.regel, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }, focusRing(theme, heeftFocus)]}
    >
      {/* QS8-1064 (K57): het vinkje staat vóór de tekst, net als bij een keuzeknop. */}
      {gekozen ? <Symbool naam="check" /> : null}
      <Text style={[styles.tekst, schaal.knop, gekozen ? styles.gekozen : null, { color: gekozen ? c.knop : c.text }]}>{optie.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  blok: { gap: 5 },
  veld: {
    alignItems: 'center',
    borderRadius: vorm.hoek,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: space.veld.paddingHorizontal,
    paddingVertical: space.veld.paddingVertical,
  },
  // De maat `knop` komt uit `useTypeschaal()` (QS8-921): 15 op het toestel, 13 op de computer.
  tekst: { flex: 1, ...lettertype('400') },
  gekozen: lettertype('600'),
  lijst: { borderRadius: vorm.hoek, borderWidth: 1, flexGrow: 0, maxHeight: LIJSTHOOGTE },
  kopje: { paddingHorizontal: space.veld.paddingHorizontal, paddingTop: 10 },
  regel: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 8,
    minHeight: REGELHOOGTE,
    paddingHorizontal: space.veld.paddingHorizontal,
    paddingVertical: 8,
  },
});
