import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { fetchTodofotos, type Todofoto } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { space, useTheme, vorm } from '@/shared/theme';
import { Button, Caption, Pictogramknop, heeftGrofteWijzer, useAsync } from '@/shared/ui';

import { useFototoevoegen, type Fotobron } from './useFototoevoegen';

const MAAT = 64;

/**
 * De foto's boven De Lijst: een smalle strook met kleine foto's en de knoppen — QS8-901, besluit MC1 van Quinten.
 *
 * ⚠️ Zonder foto's staan er alleen de knoppen met een zin. Prikken is een extra en geen stap die je moet zetten.
 */
export function Todofotostrook({ userId }: { readonly userId: string | null }) {
  const router = useRouter();
  const open = (id: string) => router.push({ pathname: '/todofoto/[id]', params: { id } });
  const { data, loading, error, herlaad } = useAsync(userId === null ? null : () => fetchTodofotos(userId), [userId]);
  const { bezig, fout, voegToe } = useFototoevoegen(userId, open);

  // Terug van een foto: hij kan verwijderd zijn, en de ondertekende adressen verlopen. De eerste keer laadt useAsync zelf.
  const eerste = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (eerste.current) eerste.current = false;
      else herlaad();
    }, [herlaad]),
  );

  const fotos = data ?? [];
  return (
    <View style={styles.blok}>
      {fotos.length > 0 ? <Miniaturen fotos={fotos} onOpen={open} /> : null}
      {loading && data === undefined ? <Caption>{t('todofoto.laden')}</Caption> : null}
      {error === undefined || error === null ? null : (
        <View style={styles.knoppen}>
          <Caption danger>{t('todofoto.laden_mislukt')}</Caption>
          <Button variant="stil" onPress={herlaad}>
            {t('laden.opnieuw')}
          </Button>
        </View>
      )}
      {data !== undefined && fotos.length === 0 ? <Caption>{t('todofoto.strook_uitleg')}</Caption> : null}
      <Toevoegknoppen bezig={bezig} onVoegToe={(bron) => void voegToe(bron)} />
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </View>
  );
}

function Toevoegknoppen({ bezig, onVoegToe }: { readonly bezig: Fotobron | null; readonly onVoegToe: (bron: Fotobron) => void }) {
  // Een foto maken kan met een telefoon of tablet; op een computer opent dezelfde knop alleen een bestandsvenster.
  const metCamera = Platform.OS !== 'web' || heeftGrofteWijzer();

  return (
      <View style={styles.knoppen}>
        {metCamera ? (
          <Pictogramknop
            glyph="camera-outline"
            tekst={t('todofoto.maken')}
            accessibilityLabel={t('todofoto.maken')}
            laden={bezig === 'camera'}
            disabled={bezig !== null}
            onPress={() => onVoegToe('camera')}
          />
        ) : null}
        <Pictogramknop
          glyph="image-plus"
          tekst={t('todofoto.kiezen')}
          accessibilityLabel={t('todofoto.kiezen')}
          laden={bezig === 'bibliotheek'}
          disabled={bezig !== null}
          onPress={() => onVoegToe('bibliotheek')}
        />
      </View>
  );
}

function Miniaturen({ fotos, onOpen }: { readonly fotos: readonly Todofoto[]; readonly onOpen: (id: string) => void }) {
  const c = useTheme().colors;
  return (
    <ScrollView horizontal contentContainerStyle={styles.strook} showsHorizontalScrollIndicator={false}>
      {fotos.map((foto, i) => (
        <Pressable
          key={foto.id}
          accessibilityRole="link"
          accessibilityLabel={t('todofoto.open_label', { n: i + 1 })}
          onPress={() => onOpen(foto.id)}
          style={[styles.miniatuur, { borderColor: c.border, backgroundColor: c.panel }]}
        >
          {foto.url === null ? null : (
            <Image source={{ uri: foto.url }} style={styles.beeld} resizeMode="cover" accessibilityIgnoresInvertColors />
          )}
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  blok: { gap: space.blokGap - 3 },
  strook: { gap: space.blokGap - 3 },
  knoppen: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.blokGap - 3 },
  miniatuur: { width: MAAT, height: MAAT, borderWidth: 1, borderRadius: vorm.kaart, overflow: 'hidden' },
  beeld: { width: '100%', height: '100%' },
});
