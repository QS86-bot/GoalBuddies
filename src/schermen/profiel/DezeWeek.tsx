import { StyleSheet, View } from 'react-native';

import type { ProfielWeekdoel } from '@/modules/buddies';
import { t, tAantal } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Body, Caption } from '@/shared/ui';

/** Vloer of plafond in woorden, in dagen (een ritme-week) of allebei; `null` als er niets is ingevuld. */
export function bereiktekst(tekst: string | null, dagen: number | null): string | null {
  const delen = [tekst, dagen === null ? null : tAantal('weekdoelform.dagen_aantal', dagen)].filter((d) => d !== null);
  return delen.length === 0 ? null : delen.join(', ');
}

/**
 * Waar een groepsgenoot deze week voor gaat — QS8-960.
 *
 * ⚠️ Zonder weekdoel staat hier niets, ook geen zin. De database zegt niet waarom er geen rij is, en een zin als "geen
 *    weekdoel deze week" zou iets beweren over iemand die alleen niet wil delen.
 * ⚠️ Geen balk en geen stand: die zou zeggen hoe ver iemand is.
 */
export function DezeWeek({ weekdoelen }: { readonly weekdoelen: readonly ProfielWeekdoel[] }) {
  if (weekdoelen.length === 0) return null;
  return (
    <View style={styles.blok}>
      <Caption>{t('profiel_ander.deze_week')}</Caption>
      {weekdoelen.map((w, i) => (
        <Weekdoel key={`${w.goalId}-${i}`} weekdoel={w} />
      ))}
    </View>
  );
}

function Weekdoel({ weekdoel }: { readonly weekdoel: ProfielWeekdoel }) {
  const vloer = bereiktekst(weekdoel.vloer, weekdoel.vloerDagen);
  const plafond = bereiktekst(weekdoel.plafond, weekdoel.plafondDagen);
  return (
    <View>
      <Body>{weekdoel.titel}</Body>
      {vloer === null ? null : <Caption>{t('weekdoel.vloer_regel', { tekst: vloer })}</Caption>}
      {plafond === null ? null : <Caption>{t('weekdoel.plafond_regel', { tekst: plafond })}</Caption>}
    </View>
  );
}

const styles = StyleSheet.create({ blok: { marginTop: space.rij.paddingVertical, gap: space.rij.paddingVertical } });
