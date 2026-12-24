import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { t } from '../i18n';
import { space, useTheme } from '../theme';

import { Pictogramknop } from './Pictogramknop';
import { EmptyState } from './EmptyState';
import type { Leegsymbool } from './kaartsymbolen';
import { Body, Subheading } from './Text';

/**
 * Laden, fout en leeg — de drie staten die `CLAUDE.md` regel 16 verplicht stelt
 * voor élke async view.
 *
 * ⚠️ Als component en niet als richtlijn, omdat een richtlijn wordt vergeten.
 *    Zolang schermen hun data hierdoorheen halen, kán een van de drie niet
 *    ontbreken: de typering dwingt af dat je er alle drie iets over zegt.
 */

interface Props<T> {
  readonly loading: boolean;
  readonly error: unknown;
  readonly data: T | undefined;
  /** Bepaalt of `data` als leeg telt. Een lege lijst is geen "geen data". */
  readonly isEmpty: (data: T) => boolean;
  readonly empty: {
    /** Het grote rondje boven een leeg scherm of een lege lijst (QS8-998). Weglaten binnen een kaart: dan is het één regel. */
    readonly symbool?: Leegsymbool | undefined;
    readonly title: string;
    readonly body: string;
    readonly action?: { readonly label: string; readonly onPress: () => void } | undefined;
  };
  readonly onRetry?: (() => void) | undefined;
  /**
   * Wat er tijdens het laden staat, in plaats van het wieltje (QS8-1069): een skelet in de vorm van wat er komt.
   * De rol `progressbar` en het label blijven van `AsyncView`, dus voor een schermlezer verandert er niets.
   */
  readonly laadvorm?: React.ReactNode;
  readonly children: (data: T) => React.ReactNode;
}

export function AsyncView<T>({
  loading,
  error,
  data,
  isEmpty,
  empty,
  onRetry,
  laadvorm,
  children,
}: Props<T>) {
  const theme = useTheme();

  if (loading && data === undefined) {
    return (
      <View
        style={laadvorm === undefined ? styles.midden : undefined}
        accessibilityRole="progressbar"
        accessibilityLabel={t('algemeen.laden')}
      >
        {laadvorm ?? <ActivityIndicator color={theme.colors.accent} />}
      </View>
    );
  }

  if (error !== undefined && error !== null) {
    return (
      <View style={styles.blok}>
        <Subheading>{t('laden.kop_mislukt')}</Subheading>
        {/*
          ⚠️ Nooit de rauwe foutmelding tonen. Die kan de waarde bevatten die een
             constraint brak — bij Postgres staat die letterlijk in de tekst — en
             dat is precies wat er niet op het scherm hoort.
        */}
        <Body muted>{t('laden.mislukt')}</Body>
        {onRetry ? (
          <Pictogramknop glyph="refresh" accessibilityLabel={t('laden.opnieuw')} onPress={onRetry} />
        ) : null}
      </View>
    );
  }

  if (data === undefined || isEmpty(data)) {
    return <EmptyState symbool={empty.symbool} title={empty.title} body={empty.body} action={empty.action} />;
  }

  return <>{children(data)}</>;
}

const styles = StyleSheet.create({
  midden: {
    paddingVertical: space.sectie.paddingVertical + 16,
    alignItems: 'center',
  },
  blok: {
    gap: space.blokGap - 3,
    paddingVertical: space.sectie.paddingVertical + 8,
    alignItems: 'flex-start',
  },
});
