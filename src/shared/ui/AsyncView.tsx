import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { t } from '../i18n';
import { space, useTheme } from '../theme';

import { EmptyState, type Actie } from './EmptyState';
import { Foutmelding, useFoutMelden } from './Foutmelding';
import type { Leegsymbool } from './kaartsymbolen';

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
    /** Het symbool van de hoofdknop kiest de aanroeper per actie (K54 A); zie `Actie` in `EmptyState`. */
    readonly action?: Actie | undefined;
    /** De stille tweede knop van de grote lege staat (K05); zie `EmptyState`. */
    readonly stilleActie?: { readonly label: string; readonly onPress: () => void } | undefined;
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
  const fout = error !== undefined && error !== null;
  // K28 (QS8-1068): binnen een `Foutbundel` staat de fout in de ene melding bovenaan, en tekent dit blok niets.
  const gebundeld = useFoutMelden(fout, onRetry);

  if (loading && data === undefined) return <Laadstaat vorm={laadvorm} />;

  if (fout) {
    if (gebundeld) return null;
    // ⚠️ Nooit de rauwe foutmelding tonen. Die kan de waarde bevatten die een constraint brak — bij Postgres staat die
    //    letterlijk in de tekst — en dat is precies wat er niet op het scherm hoort. De vorm is die van K28.
    return <Foutmelding kop={t('laden.kop_mislukt')} uitleg={t('laden.mislukt')} onOpnieuw={onRetry} />;
  }

  if (data === undefined || isEmpty(data)) {
    return (
      <EmptyState
        symbool={empty.symbool}
        title={empty.title}
        body={empty.body}
        action={empty.action}
        stilleActie={empty.stilleActie}
      />
    );
  }

  return <>{children(data)}</>;
}

/**
 * De laadstaat van `AsyncView`, ook voor wie zijn fout zelf met een `Blokfout` tekent (`MetProfiel`, QS8-1072).
 * `vorm` vervangt het wieltje door de vorm van wat komt (`KaartSkelet`, QS8-1069); de rol en het label blijven.
 */
export function Laadstaat({ vorm }: { readonly vorm?: React.ReactNode } = {}) {
  const theme = useTheme();
  return (
    <View
      style={vorm === undefined ? styles.midden : undefined}
      accessibilityRole="progressbar"
      accessibilityLabel={t('algemeen.laden')}
    >
      {vorm ?? <ActivityIndicator color={theme.colors.accent} />}
    </View>
  );
}

const styles = StyleSheet.create({
  midden: {
    paddingVertical: space.sectie.paddingVertical + 16,
    alignItems: 'center',
  },
});
