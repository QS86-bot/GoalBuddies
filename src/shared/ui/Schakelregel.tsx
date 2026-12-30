import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme';

import { Schakelaar } from './Schakelaar';
import { eersteRegelHoogte, type EersteRegel } from './schakelaar-vorm';
import { useTypeschaal } from './useTypeschaal';

/**
 * Een schakelaar met zijn tekst — QS8-1030, verzoek van Quinten van 23-12-2026: de schakelaar staat uiterst rechts in
 * het blok, op de regel van zijn tekst, en nooit erboven of eronder.
 *
 * ⚠️ **Dit is de enige weg naar een schakelaar.** `npm run schakelaar:controle` weigert `Schakelaar` buiten dit
 *    bestand. De regel was eerst een gewoonte, en toen stond hij op twee plekken toch boven of onder de tekst.
 *
 * ⚠️ **De tekst staat in de kolom links en loopt onder zichzelf door, niet onder de schakelaar.** De kolom krijgt
 *    `flex: 1` en `minWidth: 0`, zodat een lange groepsnaam afbreekt en de schakelaar niet van het blok duwt.
 *
 * ⚠️ **De schakelaar staat op de hoogte van de eerste regel, ook bij tekst van meer regels.** Hij hoort bij de kop of
 *    de naam. Het vak eromheen is zo hoog als die eerste regel (`eersteRegel`), en het tikvlak van 32 staat daarin
 *    gecentreerd en steekt erboven en eronder uit. Het tikvlak wordt dus niet kleiner.
 *
 * ⚠️ Hij springt niet zelf om en onthoudt niets: zie `Schakelaar.tsx`.
 */
interface Props {
  readonly aan: boolean;
  readonly onPress: () => void;
  /** Wat de schakelaar bedient, voor wie hem niet ziet. */
  readonly label: string;
  readonly disabled?: boolean;
  /** De letterstijl van de eerste regel in `children`. Bepaalt de hoogte waarop de schakelaar staat. */
  readonly eersteRegel: EersteRegel;
  /** De tekst links: een kop, een naam, een uitleg, een stand. */
  readonly children: ReactNode;
}

export function Schakelregel({ aan, onPress, label, disabled, eersteRegel, children }: Props) {
  const schaal = useTypeschaal();
  return (
    <View testID="schakelregel" style={styles.rij}>
      <View testID="schakelregel-tekst" style={styles.tekst}>
        {children}
      </View>
      <View testID="schakelregel-schakelaar" style={[styles.vak, { height: eersteRegelHoogte(eersteRegel, schaal) }]}>
        <Schakelaar aan={aan} onPress={onPress} label={label} disabled={disabled ?? false} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'flex-start', gap: space.blokGap },
  tekst: { flex: 1, minWidth: 0, gap: 4 },
  vak: { justifyContent: 'center' },
});
