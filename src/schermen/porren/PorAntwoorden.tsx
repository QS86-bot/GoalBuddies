import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/modules/auth';
import { fetchMijnPorantwoorden, type MijnPorantwoord } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Avatar, Body, Button, Card, useAsync } from '@/shared/ui';

/** Per account: op een gedeeld toestel ziet de een anders de antwoorden van de ander niet (security-review, L3). */
const sleutelVoor = (userId: string) => `goalbuddies.porantwoorden-gezien.${userId}`;

/**
 * De antwoorden op porren die jij gaf — QS8-1066, K40. Alleen de gever ziet ze (`mijn_porantwoorden()`).
 *
 * ⚠️ **"Gezien" onthoudt het toestel, niet de database.** De ontvanger hoort niet te weten dat je zijn antwoord las:
 *    dat zou een leesbevestiging zijn die niemand heeft toegezegd, dezelfde reden waarom `gezien_op` van een por niet
 *    leesbaar is voor de gever (0378). Het toestel bewaart de id's die je zag, per account; geen tijdstip.
 *
 * ⚠️ Geen antwoorden of een mislukte lading is geen kaart. Een foutregel zou hier een tweede foutregel naast die van
 *    de ontvangen porren zetten voor iets wat er misschien niet is; de kaart komt bij een volgend bezoek terug.
 */
export function PorAntwoorden() {
  const { session } = useSession();
  const ik = session?.user.id ?? null;
  // ⚠️ Zonder sessie geen aanroep (QS8-1070): Vandaag wordt heel even getekend vóórdat de routewacht een uitgelogde
  //    bezoeker wegstuurt, en dan ging `rpc/mijn_porantwoorden` uit met alleen de anon-sleutel.
  const { data, error } = useAsync(
    () => (ik === null ? Promise.resolve<readonly MijnPorantwoord[]>([]) : fetchMijnPorantwoorden()),
    [ik],
  );
  const [gezien, setGezien] = useState<ReadonlySet<string> | undefined>(undefined);

  useEffect(() => {
    if (ik === null) return;
    AsyncStorage.getItem(sleutelVoor(ik))
      .then((w) => setGezien(new Set(w === null ? [] : (JSON.parse(w) as string[]))))
      .catch(() => setGezien(new Set()));
  }, [ik]);

  if (error !== null && error !== undefined) return null;
  if (ik === null || data === undefined || gezien === undefined) return null;
  const nieuw = data.filter((a) => !gezien.has(a.id));
  if (nieuw.length === 0) return null;

  function markeer() {
    if (ik === null) return;
    // Alleen de id's die nu nog bestaan: een antwoord verdwijnt na 48 uur, dus de lijst groeit niet.
    const alles = data!.map((a) => a.id);
    setGezien(new Set(alles));
    void AsyncStorage.setItem(sleutelVoor(ik), JSON.stringify(alles)).catch(() => undefined);
  }

  return (
    <Card>
      {nieuw.map((a) => (
        <Antwoord key={a.id} a={a} />
      ))}
      <Button variant="stil" block onPress={markeer}>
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
