import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Stijl } from '@/modules/uiterlijk';
import { useUiterlijk } from '@/modules/uiterlijk/react';
import { t } from '@/shared/i18n';
import { radius, typeschaal, uiterlijk, uiterlijkIdVoor, useTheme, vorm } from '@/shared/theme';
import { Body, Sectie, focusRing, lettertype, type Optie } from '@/shared/ui';
import { spatieActiveert, standEigenschappen } from '@/shared/ui/keuze-aria';
import { heeftGrofteWijzer, raakminimum } from '@/shared/ui/raakmaat';

import { stijlOpties } from './keuzes';

/**
 * De drie stijlen als tegels met een staaltje — K17 (QS8-1063). Eén component voor de onboarding en het
 * scherm Uiterlijk. Een tik geldt direct (`useUiterlijk().kies`); niets hiervan loopt langs `updateProfiel()`.
 *
 * ⚠️ De gekozen tegel is ook zonder kleur herkenbaar: een vinkje en een dikkere rand.
 * ⚠️ Het staaltje komt uit `uiterlijken.ts` (`bg` en `accent`) in de modus die nu geldt; geen eigen kleur.
 */
export function Stijltegels() {
  const { voorkeur, ready, kies } = useUiterlijk();

  if (!ready) return <Body muted>{t('uiterlijk.laden')}</Body>;

  return (
    <Sectie kop={t('uiterlijk.stijl_kop')} hulp={t('uiterlijk.stijl_uitleg')}>
      <View style={styles.rij} accessibilityRole="radiogroup" accessibilityLabel={t('uiterlijk.stijl_kop')}>
        {stijlOpties().map((optie) => (
          <Tegel
            key={optie.waarde}
            optie={optie}
            gekozen={voorkeur.stijl === optie.waarde}
            kleurvariant={voorkeur.kleurvariant}
            onKies={() => kies({ stijl: optie.waarde })}
          />
        ))}
      </View>
    </Sectie>
  );
}

function Tegel({
  optie,
  gekozen,
  kleurvariant,
  onKies,
}: {
  readonly optie: Optie<Stijl>;
  readonly gekozen: boolean;
  readonly kleurvariant: Parameters<typeof uiterlijkIdVoor>[1];
  readonly onKies: () => void;
}) {
  const theme = useTheme();
  const [heeftFocus, setFocus] = useState(false);
  const c = theme.colors;
  const minimum = raakminimum(Platform.OS, heeftGrofteWijzer());

  return (
    <Pressable
      onPress={onKies}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      accessibilityRole="radio"
      accessibilityLabel={optie.label}
      accessibilityState={{ checked: gekozen }}
      {...standEigenschappen({ checked: gekozen }, Platform.OS === 'web').aria}
      {...spatieActiveert(onKies, false, Platform.OS === 'web')}
      style={[
        styles.tegel,
        minimum === undefined ? null : { minHeight: minimum },
        { borderColor: gekozen ? c.accent : c.border, borderWidth: gekozen ? 3 : 1, backgroundColor: c.panelDark },
        focusRing(theme, heeftFocus),
      ]}
    >
      <Staaltje stijl={optie.waarde} kleurvariant={kleurvariant} />
      <View style={styles.naam}>
        {gekozen ? <MaterialCommunityIcons name="check" size={16} color={c.text} testID="gekozen-stijl" /> : null}
        <Text style={[styles.label, { color: c.text }]}>{optie.label}</Text>
      </View>
    </Pressable>
  );
}

function Staaltje({ stijl, kleurvariant }: { readonly stijl: Stijl; readonly kleurvariant: Parameters<typeof uiterlijkIdVoor>[1] }) {
  const theme = useTheme();
  const { colors } = uiterlijk(uiterlijkIdVoor(stijl, kleurvariant), theme.dark ? 'donker' : 'licht');
  return (
    <View style={[styles.staaltje, { backgroundColor: colors.bg, borderColor: theme.colors.border }]}>
      <View style={[styles.stip, { backgroundColor: colors.accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  rij: { flexDirection: 'row', gap: 7 },
  tegel: { flex: 1, borderRadius: vorm.hoek, padding: 6, gap: 5 },
  staaltje: { height: 36, borderRadius: vorm.hoek, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stip: { width: 18, height: 18, borderRadius: radius.pill },
  naam: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 3 },
  // QS8-1064 (K49, K50): de maat `label` van de schaal (13), halfvet Inter.
  label: { fontSize: typeschaal.label.fontSize, ...lettertype('600') },
});
