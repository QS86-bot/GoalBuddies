import { StyleSheet, View } from 'react-native';

import { SPELDEN_MAX, type Speld } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Caption, Card, Pictogramknop, Regel, Regellijst, Subheading } from '@/shared/ui';

interface Props {
  readonly spelden: readonly Speld[];
  readonly gekozen: string | null;
  readonly bezig: boolean;
  readonly onWissel: (speld: Speld) => void;
  readonly onVerplaats: (taakId: string) => void;
  readonly onLosmaken: (taakId: string) => void;
}

/** De actiepunten onder de foto, met het nummer van hun speld. Een speld aantikken zet zijn taak vooraan. */
export function Speldenlijst({ spelden, gekozen, ...rest }: Props) {
  if (spelden.length === 0) return null;
  const rijen = spelden.map((speld, i) => ({ speld, n: i + 1 }));
  const open = rijen.filter(({ speld }) => speld.taakId === gekozen);
  const volgorde = [...open, ...rijen.filter(({ speld }) => speld.taakId !== gekozen)];

  return (
    <Card>
      <Subheading>{t('todofoto.spelden_titel')}</Subheading>
      <Regellijst>
        {volgorde.map(({ speld, n }) => (
          <Speldregel key={speld.taakId} speld={speld} n={n} open={speld.taakId === gekozen} {...rest} />
        ))}
      </Regellijst>
      {spelden.length < SPELDEN_MAX ? null : <Caption>{t('todofoto.spelden_vol', { max: SPELDEN_MAX })}</Caption>}
    </Card>
  );
}

function Speldregel({
  speld,
  n,
  open,
  bezig,
  onWissel,
  onVerplaats,
  onLosmaken,
}: Omit<Props, 'spelden' | 'gekozen'> & { readonly speld: Speld; readonly n: number; readonly open: boolean }) {
  return (
    <Regel
      markering={{ soort: 'vinkje', aan: speld.af, bezig, onWissel: () => onWissel(speld) }}
      titel={speld.tekst}
      meta={<Caption>{t('todofoto.nummer', { n })}</Caption>}
      acties={
        open ? (
          <View style={styles.knoppen}>
            <Pictogramknop
              glyph="map-marker-outline"
              tekst={t('todofoto.verplaatsen')}
              accessibilityLabel={t('todofoto.verplaatsen')}
              disabled={bezig}
              onPress={() => onVerplaats(speld.taakId)}
            />
            <Pictogramknop
              glyph="map-marker-off-outline"
              tekst={t('todofoto.losmaken')}
              accessibilityLabel={t('todofoto.losmaken')}
              disabled={bezig}
              onPress={() => onLosmaken(speld.taakId)}
            />
          </View>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  knoppen: { flexDirection: 'row', flexWrap: 'wrap', gap: space.blokGap - 3 },
});
