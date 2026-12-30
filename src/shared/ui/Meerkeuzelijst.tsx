import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import { space, useTheme, vorm } from '../theme';

import { lettertype } from './lettertype';
import { useTypeschaal } from './useTypeschaal';
import { Lijnpictogram } from './Lijnpictogram';

import { focusRing } from './a11y';
import { spatieActiveert, standEigenschappen } from './keuze-aria';
import { REGELHOOGTE, type Keuzelijstgroep, type Keuzeoptie } from './keuzelijst-vorm';
import { Caption, Subheading } from './Text';

/**
 * De uitklaplijst met vinkjes: meer keuzes tegelijk, in dezelfde vorm als `Keuzelijst` (QS8-1036, besluit Quinten
 * 23-12-2026, V1 (a)).
 *
 * ⚠️ **De lijst blijft open tot je het veld weer aantikt.** Bij meerkeuze is één tik geen klaar: wie drie gebieden
 *    kiest, tikt drie keer. Een lijst die na elke tik dichtklapt laat hem drie keer openen.
 *
 * ⚠️ **Een vol vak weigert stil en zegt waarom.** Met `max` gezet doet een tik op een niet-gekozen regel niets zodra er
 *    `max` gekozen zijn, en staat `vol` onderaan. Stil de oudste eruit gooien laat iemand een keuze verliezen die hij net
 *    maakte; dat is de regel van `useAntwoorden` en die geldt hier ook.
 *
 * ⚠️ **Vinkjes, geen radio's.** Elke regel is `checkbox` met `aria-checked`, met Tab, Enter en de spatiebalk.
 */
interface Props<T extends string | number> {
  readonly label: string;
  readonly groepen: readonly Keuzelijstgroep<T>[];
  readonly gekozen: readonly T[];
  readonly onWissel: (waarde: T) => void;
  /** Hoeveel er hoogstens gekozen mogen zijn. */
  readonly max?: number;
  /** De tekst onder de lijst zodra `max` bereikt is. */
  readonly vol?: string;
  /** Wat het dichte veld zegt als er niets gekozen is. */
  readonly leeg?: string;
  readonly subtiel?: boolean;
}

/** Wat het dichte veld zegt: de gekozen labels in de volgorde van de lijst, of `leeg`. */
function meerkeuzeTekst<T>(groepen: readonly Keuzelijstgroep<T>[], gekozen: readonly T[], leeg: string): string {
  const labels = groepen.flatMap((g) => g.opties).filter((o) => gekozen.includes(o.waarde)).map((o) => o.label);
  return labels.length === 0 ? leeg : labels.join(' · ');
}

export function Meerkeuzelijst<T extends string | number>({ label, groepen, gekozen, onWissel, max, vol, leeg, subtiel = false }: Props<T>) {
  const [open, setOpen] = useState(false);
  const isVol = max !== undefined && gekozen.length >= max;
  const tekst = meerkeuzeTekst(groepen, gekozen, leeg ?? t('keuzelijst.kies'));

  return (
    <View style={styles.blok}>
      {subtiel ? <Caption>{label}</Caption> : <Subheading>{label}</Subheading>}
      <Veld label={label} tekst={tekst} open={open} onPress={() => setOpen((o) => !o)} />
      {open ? (
        <Lijst groepen={groepen} gekozen={gekozen} onWissel={(w) => (isVol && !gekozen.includes(w) ? undefined : onWissel(w))} />
      ) : null}
      {open && isVol && vol !== undefined ? <Caption>{vol}</Caption> : null}
    </View>
  );
}

function Veld({ label, tekst, open, onPress }: { readonly label: string; readonly tekst: string; readonly open: boolean; readonly onPress: () => void }) {
  const theme = useTheme();
  const c = theme.colors;
  const schaal = useTypeschaal();
  const [heeftFocus, setFocus] = useState(false);
  const stand = standEigenschappen({ expanded: open }, Platform.OS === 'web');

  return (
    <Pressable
      onPress={onPress}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      accessibilityRole="button"
      accessibilityLabel={t('keuzelijst.veld', { label, keuze: tekst })}
      accessibilityState={stand.state}
      {...stand.aria}
      style={({ pressed }) => [
        styles.veld,
        { backgroundColor: c.panelDark, borderColor: open ? c.accent : c.border, opacity: pressed ? 0.82 : 1 },
        focusRing(theme, heeftFocus),
      ]}
    >
      <Text style={[styles.tekst, schaal.knop, { color: c.text }]}>{tekst}</Text>
      <Symbool naam={open ? 'chevron-up' : 'chevron-down'} />
    </Pressable>
  );
}

/** Versiering: wat het zegt, staat al in het label of in `aria-checked`. */
function Symbool({ naam }: { readonly naam: 'chevron-up' | 'chevron-down' | 'checkbox-marked' | 'checkbox-blank-outline' }) {
  return (
    <Lijnpictogram naam={naam} size={20} color={useTheme().colors.accent} />
  );
}

function Lijst<T extends string | number>({ groepen, gekozen, onWissel }: {
  readonly groepen: readonly Keuzelijstgroep<T>[];
  readonly gekozen: readonly T[];
  readonly onWissel: (waarde: T) => void;
}) {
  const c = useTheme().colors;
  return (
    <View style={[styles.lijst, { backgroundColor: c.panelDark, borderColor: c.border }]}>
      {groepen.map((groep) => (
        <View key={groep.sleutel} accessibilityRole="list" {...(groep.label === undefined ? {} : { accessibilityLabel: groep.label })}>
          {groep.label === undefined ? null : <View style={styles.kopje}><Caption>{groep.label}</Caption></View>}
          {groep.opties.map((optie) => (
            <Regel key={String(optie.waarde)} optie={optie} aan={gekozen.includes(optie.waarde)} onWissel={onWissel} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Regel<T extends string | number>({ optie, aan, onWissel }: {
  readonly optie: Keuzeoptie<T>;
  readonly aan: boolean;
  readonly onWissel: (waarde: T) => void;
}) {
  const theme = useTheme();
  const c = theme.colors;
  const schaal = useTypeschaal();
  const [heeftFocus, setFocus] = useState(false);
  const wissel = () => onWissel(optie.waarde);

  return (
    <Pressable
      onPress={wissel}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      accessibilityRole="checkbox"
      accessibilityLabel={optie.label}
      accessibilityState={{ checked: aan }}
      {...standEigenschappen({ checked: aan }, Platform.OS === 'web').aria}
      {...spatieActiveert(wissel, false, Platform.OS === 'web')}
      style={({ pressed }) => [styles.regel, { borderColor: c.border, opacity: pressed ? 0.7 : 1 }, focusRing(theme, heeftFocus)]}
    >
      <Symbool naam={aan ? 'checkbox-marked' : 'checkbox-blank-outline'} />
      <Text style={[styles.tekst, schaal.knop, aan ? styles.gekozen : null, { color: aan ? c.knop : c.text }]}>{optie.label}</Text>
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
  lijst: { borderRadius: vorm.hoek, borderWidth: 1 },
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
