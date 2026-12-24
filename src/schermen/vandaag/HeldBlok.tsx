import { StyleSheet, View } from 'react-native';

import { heldTekstSleutel, quoteVoorVerschijning, type Verschijning } from '@/modules/helden';
import { t } from '@/shared/i18n';
import { heldVlak, space, useTheme } from '@/shared/theme';
import type { IsoDate } from '@/shared/time';
import { Body, Caption, Card, HeldEmbleem, Subheading } from '@/shared/ui';

import { heldPlek } from './held-vorm';

/**
 * De held die met je meeliep, met zijn embleem en quote — QS8-475 en QS8-1062 (K23).
 *
 * ⚠️ **De quote draagt zijn bron** (besluit 3 van QS8-468). De historische figuur is uit de hoofd-UI gehaald; de
 *    bronvermelding onder een citaat is iets anders dan een personage vernoemen.
 *
 * ⚠️ Geen verschijning: dan staat er niets. Geen kaart "er is nog geen held geweest" — dat zou een melding zijn over
 *    de afwezigheid van een melding. `plek` kiest welke helft rendert, zie `heldPlek()`.
 */
export function HeldBlok({
  plek,
  verschijning,
  vandaag,
  tz,
}: {
  readonly plek: 'boven' | 'meer';
  readonly verschijning: Verschijning | null;
  readonly vandaag: IsoDate | null;
  readonly tz: string | null;
}) {
  const theme = useTheme();
  if (verschijning === null || heldPlek(verschijning, vandaag, tz) !== plek) return null;

  const quote = quoteVoorVerschijning(verschijning.held, verschijning.wanneer);
  const vlak = heldVlak(theme.helden, verschijning.held, theme.colors);

  return (
    <Card>
      <View style={styles.kop}>
        <HeldEmbleem
          held={verschijning.held}
          ring={vlak.kleuren.primair}
          lijn={vlak.kleuren.accent}
          vlak={vlak.soort === 'bord' ? vlak.vlak : undefined}
        />
        <View style={styles.naam}>
          <Subheading>{t(heldTekstSleutel(verschijning.held, 'naam'))}</Subheading>
          <Caption>{t(heldTekstSleutel(verschijning.held, 'ondertitel'))}</Caption>
        </View>
      </View>

      <Body>{t(quote.tekst)}</Body>
      <Caption>{t(quote.bron)}</Caption>
    </Card>
  );
}

const styles = StyleSheet.create({
  kop: { flexDirection: 'row', alignItems: 'center', gap: space.blokGap },
  naam: { flex: 1, gap: 2 },
});
