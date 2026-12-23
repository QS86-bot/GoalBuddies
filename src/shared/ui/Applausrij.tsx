import { StyleSheet, View } from 'react-native';

import { t } from '../i18n';
import { knoppenrij } from './Knoppenrij';
import { Pictogramknop, type PictogramknopGlyph } from './Pictogramknop';

/**
 * De drie vaste reacties onder een bevestigde week — QS8-932.
 *
 * ⚠️ **De soorten zijn een kopie van `APPLAUS_SOORTEN` in `modules/completions`** (en van de CHECK uit migratie 0382);
 *    `shared/ui` importeert geen module. Een soort erbij is een migratie en een rode test, nooit alleen een regel hier.
 *
 * ⚠️ **Geen emoji en geen vrije tekst:** een vector uit de pictogramknop en een label uit de catalogus. Een gegeven soort
 *    staat aan met de accentrand en doet niets bij een tweede tik (de database kent één rij per gever en soort); de stand zit in de knop (`gekozen`) en
 *    in het label, dus niet alleen in kleur.
 */
export type ApplausKnopSoort = 'applaus' | 'top' | 'sterk';

const RIJ: readonly { readonly soort: ApplausKnopSoort; readonly glyph: PictogramknopGlyph }[] = [
  { soort: 'applaus', glyph: 'hand-clap' },
  { soort: 'top', glyph: 'thumb-up-outline' },
  { soort: 'sterk', glyph: 'arm-flex-outline' },
];

interface Props {
  readonly gegeven: ReadonlySet<string>;
  readonly onGeef: (soort: ApplausKnopSoort) => void;
  /** Een lopende aanvraag: alle knoppen wachten, zodat een dubbele tik geen tweede verzoek wordt. */
  readonly bezig?: boolean;
}

export function Applausrij({ gegeven, onGeef, bezig = false }: Props) {
  return (
    <View accessibilityRole="toolbar" accessibilityLabel={t('applaus.rij_label')} style={styles.knoppen}>
      {RIJ.map(({ soort, glyph }) => {
        const gedaan = gegeven.has(soort);
        const naam = t(`applaus.soort_${soort}`);
        return (
          <Pictogramknop
            key={soort}
            glyph={glyph}
            tekst={naam}
            accessibilityLabel={gedaan ? `${naam}, ${t('applaus.gegeven')}` : naam}
            gekozen={gedaan}
            // ⚠️ Een gegeven soort is niet `disabled`: dan tekent de knop half doorzichtig en is
            //    "gegeven" niet te onderscheiden van "kan niet" (afdruk QS8-932). De accentrand
            //    draagt de stand in beeld; een tweede tik doet niets.
            variant={gedaan ? 'accent' : 'stil'}
            disabled={bezig}
            onPress={() => {
              if (!gedaan) onGeef(soort);
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // De gedeelde rij van QS8-1024: de houder is een `toolbar` met een eigen label, dus geen <Knoppenrij>.
  knoppen: knoppenrij,
});
