import { StyleSheet, View } from 'react-native';

import { t } from '../i18n';

import { Button } from './Button';
import { Caption } from './Text';

/**
 * De route naar een adempauze achteraf, los van het weekpasaanbod — QS8-874.
 *
 * Het weekpasaanbod (`WeekpasAchteraf`) noemt de adempauze al, maar bestaat alleen bij een open venster mét een weekpas
 * in voorraad. Een adempauze achteraf kan langer (tot het einde van de lopende week, 0330), ook als de rollover de pas
 * zelf inzette en ook zonder pas. Dan staat deze route er in plaats van het aanbod.
 *
 * ⚠️ **Privé, net als `Weekpas`.** Een route bestaat alleen na een gemiste week, dus hij verraadt die week. Er is geen
 *    groepsvariant. Wanneer de route er staat, beslist `open_adempauzeroutes()` (0357); dit component weet niets van de
 *    database en rekent niets uit.
 *
 * ⚠️ **Rustig en zonder schuld**: er staat wat de adempauze teruggeeft, niet dat je iets gemist hebt.
 */
export interface AdempauzeRouteProps {
  /** Is er op die week een weekpas verbruikt? Dan krijg je hem terug (0353), en dat staat erbij. */
  readonly pasTerug: boolean;
  /** Naar het adempauzeformulier van het doel, ingevuld voor de gemiste week (QS8-849). */
  readonly onOpen: () => void;
}

export function adempauzeRouteTekst(pasTerug: boolean): string {
  return pasTerug ? t('adempauze.route_pas_terug') : t('adempauze.route');
}

export function AdempauzeRoute({ pasTerug, onOpen }: AdempauzeRouteProps) {
  return (
    <View style={styles.blok}>
      <Caption>{adempauzeRouteTekst(pasTerug)}</Caption>
      <View style={styles.knoppen}>
        <Button symbool="pause" variant="secundair" onPress={onOpen}>
          {t('weekpas.achteraf_adempauze_knop')}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { gap: 6 },
  knoppen: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
