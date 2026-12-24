import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { fetchMijnPorantwoorden, type MijnPorantwoord } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Avatar, Body, Button, Card, useAsync } from '@/shared/ui';

const SLEUTEL = 'goalbuddies.porantwoorden-gezien';

/**
 * De antwoorden op porren die jij gaf — QS8-1066, K40. Alleen de gever ziet ze (`mijn_porantwoorden()`).
 *
 * ⚠️ **"Gezien" onthoudt het toestel, niet de database.** De ontvanger hoort niet te weten dat je zijn antwoord las:
 *    dat zou een leesbevestiging zijn die niemand heeft toegezegd, dezelfde reden waarom `gezien_op` van een por niet
 *    leesbaar is voor de gever (0378). Het toestel bewaart het laatste moment dat je zag.
 *
 * ⚠️ Geen antwoorden of een mislukte lading is geen kaart. Een foutregel zou hier een tweede foutregel naast die van
 *    de ontvangen porren zetten voor iets wat er misschien niet is; de kaart komt bij een volgend bezoek terug.
 */
export function PorAntwoorden() {
  const { data, error } = useAsync(() => fetchMijnPorantwoorden(), []);
  const [gezienTot, setGezienTot] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(SLEUTEL)
      .then((w) => setGezienTot(w))
      .catch(() => setGezienTot(null));
  }, []);

  if (error !== null && error !== undefined) return null;
  if (data === undefined || gezienTot === undefined) return null;
  const nieuw = data.filter((a) => gezienTot === null || a.beantwoord_op > gezienTot);
  if (nieuw.length === 0) return null;

  function gezien() {
    const laatste = nieuw.reduce((m, a) => (a.beantwoord_op > m ? a.beantwoord_op : m), nieuw[0]!.beantwoord_op);
    setGezienTot(laatste);
    void AsyncStorage.setItem(SLEUTEL, laatste).catch(() => undefined);
  }

  return (
    <Card>
      {nieuw.map((a) => (
        <Antwoord key={a.id} a={a} />
      ))}
      <Button variant="stil" block onPress={gezien}>
        {t('porren.gezien_knop')}
      </Button>
    </Card>
  );
}

function Antwoord({ a }: { readonly a: MijnPorantwoord }) {
  return (
    <View style={styles.regel}>
      <Avatar name={a.display_name} url={a.avatar_url} size={32} />
      <View style={styles.tekst}>
        <Body>{t(`porren.antwoord_ontvangen.${a.antwoord}`, { naam: a.display_name })}</Body>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  regel: { flexDirection: 'row', alignItems: 'center', gap: space.blokGap },
  tekst: { flex: 1 },
});
