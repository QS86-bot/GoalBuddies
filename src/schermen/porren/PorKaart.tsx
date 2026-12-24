import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { fetchMijnPorren, zetPorrenGezien, type MijnPor } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Avatar, Body, Button, Caption, Card, useAsync, useFoutMelden } from '@/shared/ui';

/**
 * De porren die jij kreeg — QS8-928. Alleen de ontvanger ziet dit.
 *
 * ⚠️ Geen porren is geen kaart: een permanente lege kaart op Vandaag leert je eroverheen kijken. Een mislukte lading is
 *    iets anders en krijgt een foutregel met een herstelknop.
 */
export function PorKaart() {
  const { data, error, herlaad } = useAsync(() => fetchMijnPorren(), []);
  // K28: binnen de foutbundel van Vandaag zegt de bundel het, met één knop die alles opnieuw laadt.
  const gebundeld = useFoutMelden(error !== null && error !== undefined, herlaad);
  const [weg, setWeg] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function gezien() {
    setBezig(true);
    setFout(null);
    try {
      await zetPorrenGezien((data ?? []).map((p) => p.id));
      setWeg(true);
    } catch (e) {
      setFout(e instanceof Error ? e.message : t('porren.mislukt'));
    } finally {
      setBezig(false);
    }
  }

  if (error !== null && error !== undefined) return gebundeld ? null : <Laadfout opnieuw={herlaad} />;
  if (weg || data === undefined || data.length === 0) return null;

  return (
    <Card>
      {data.map((por) => (
        <Regel key={por.id} por={por} />
      ))}
      <Button variant="stil" block disabled={bezig} onPress={() => void gezien()}>
        {t('porren.gezien_knop')}
      </Button>
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

function Regel({ por }: { readonly por: MijnPor }) {
  return (
    <View style={styles.regel}>
      <Avatar name={por.display_name} url={por.avatar_url} size={32} />
      <View style={styles.tekst}>
        <Body>{t('porren.ontvangen', { naam: por.display_name })}</Body>
      </View>
    </View>
  );
}

function Laadfout({ opnieuw }: { readonly opnieuw: () => void }) {
  return (
    <Card>
      <Caption danger>{t('porren.laden_mislukt')}</Caption>
      <Button variant="stil" block onPress={opnieuw}>
        {t('porren.opnieuw')}
      </Button>
    </Card>
  );
}

const styles = StyleSheet.create({
  regel: { flexDirection: 'row', alignItems: 'center', gap: space.blokGap },
  tekst: { flex: 1 },
});
