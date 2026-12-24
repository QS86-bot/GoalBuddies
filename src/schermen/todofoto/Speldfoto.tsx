import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type ImageLoadEvent,
} from 'react-native';

import type { Plek, Speld } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { RAAKMAAT_GROF, radius, space, useTheme, vorm } from '@/shared/theme';
import { Caption, lettertype } from '@/shared/ui';

import { fotomaat, plekVanDruk, type Drukplek } from './tik';

const HOOGSTE = 640;
const SPELD = 26;

interface Props {
  readonly url: string;
  readonly spelden: readonly Speld[];
  /** De plek die net is aangetikt en nog geen actiepunt heeft. */
  readonly nieuw: Plek | null;
  readonly gekozen: string | null;
  readonly uit: boolean;
  readonly onTik: (plek: Plek) => void;
  readonly onSpeld: (taakId: string) => void;
}

/**
 * De foto met de spelden erop.
 *
 * ⚠️ De spelden zijn buren van het tikvlak en geen kinderen: een knop in een knop leest geen schermlezer goed, en in de
 *    browser zou `offsetX` dan vanaf de speld tellen in plaats van vanaf de foto.
 */
export function Speldfoto({ url, spelden, nieuw, gekozen, uit, onTik, onSpeld }: Props) {
  const c = useTheme().colors;
  const [ruimte, setRuimte] = useState(0);
  const [verhouding, setVerhouding] = useState<number | null>(null);
  const [mislukt, setMislukt] = useState(false);

  if (mislukt) return <Caption>{t('todofoto.niet_beschikbaar')}</Caption>;

  const maat = fotomaat(ruimte, verhouding ?? 4 / 3, HOOGSTE);
  const tik = (e: GestureResponderEvent) => {
    const plek = verhouding === null ? null : plekVanDruk(e.nativeEvent as unknown as Drukplek, maat);
    if (plek !== null) onTik(plek);
  };

  return (
    <View onLayout={(e) => setRuimte(e.nativeEvent.layout.width)} style={styles.ruimte}>
      <View style={{ width: maat.breedte, height: maat.hoogte }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('todofoto.beeld')}
          disabled={uit}
          onPress={tik}
          style={[styles.vlak, { borderColor: c.border, backgroundColor: c.panel }]}
        >
          <View style={styles.vol} pointerEvents="none">
            <Image
              source={{ uri: url }}
              style={styles.beeld}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
              onLoad={(e) => setVerhouding(verhoudingVan(e))}
              onError={() => setMislukt(true)}
            />
          </View>
        </Pressable>
        {verhouding === null ? (
          <View style={[styles.vol, styles.midden]} pointerEvents="none" accessibilityRole="progressbar" accessibilityLabel={t('todofoto.laden')}>
            <ActivityIndicator color={c.accent} />
          </View>
        ) : (
          spelden.map((speld, i) => (
            <Speldknop key={speld.taakId} speld={speld} n={i + 1} gekozen={speld.taakId === gekozen} onPress={() => onSpeld(speld.taakId)} />
          ))
        )}
        {nieuw === null ? null : <Merk plek={nieuw} />}
      </View>
    </View>
  );
}

/** Op een telefoon staat de maat in `source`; in de browser op het beeld zelf. */
function verhoudingVan(e: ImageLoadEvent): number {
  const bron = e.nativeEvent as unknown as {
    readonly source?: { readonly width?: number; readonly height?: number };
    readonly target?: { readonly naturalWidth?: number; readonly naturalHeight?: number };
  };
  const breedte = bron.source?.width ?? bron.target?.naturalWidth ?? 0;
  const hoogte = bron.source?.height ?? bron.target?.naturalHeight ?? 0;
  return breedte > 0 && hoogte > 0 ? breedte / hoogte : 4 / 3;
}

const opPlek = (plek: Plek) => ({ left: `${plek.x * 100}%` as const, top: `${plek.y * 100}%` as const });

function Speldknop({ speld, n, gekozen, onPress }: { readonly speld: Speld; readonly n: number; readonly gekozen: boolean; readonly onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: gekozen }}
      accessibilityLabel={t(speld.af ? 'todofoto.speld_af_label' : 'todofoto.speld_label', { n, titel: speld.tekst })}
      onPress={onPress}
      style={[styles.speld, opPlek(speld)]}
    >
      <Speldrondje n={n} af={speld.af} gekozen={gekozen} />
    </Pressable>
  );
}

/** Het rondje met het nummer; klaar is een vinkje en gedempt (besluit MC3). Ook gebruikt in de lijst onder de foto. */
export function Speldrondje({ n, af, gekozen = false }: { readonly n: number; readonly af: boolean; readonly gekozen?: boolean }) {
  const c = useTheme().colors;
  return (
    <View
      style={[
        styles.rondje,
        { backgroundColor: gekozen ? c.accent : c.panel, borderColor: c.accent },
        af ? styles.gedempt : null,
      ]}
    >
      {af ? (
        <MaterialCommunityIcons name="check" size={16} color={gekozen ? c.bg : c.text} />
      ) : (
        <Text style={[styles.nummer, { color: gekozen ? c.bg : c.text }]}>{String(n)}</Text>
      )}
    </View>
  );
}

function Merk({ plek }: { readonly plek: Plek }) {
  const c = useTheme().colors;
  return (
    <View style={[styles.speld, opPlek(plek)]} pointerEvents="none">
      <View style={[styles.rondje, { backgroundColor: c.accent, borderColor: c.bg }]}>
        <MaterialCommunityIcons name="plus" size={16} color={c.bg} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ruimte: { alignItems: 'center', marginVertical: space.blokGap - 6 },
  vlak: { width: '100%', height: '100%', borderWidth: 1, borderRadius: vorm.hoek, overflow: 'hidden' },
  vol: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  midden: { alignItems: 'center', justifyContent: 'center' },
  beeld: { width: '100%', height: '100%' },
  speld: {
    position: 'absolute',
    width: RAAKMAAT_GROF,
    height: RAAKMAAT_GROF,
    // Het midden van de speld hoort op de plek zelf.
    transform: [{ translateX: -RAAKMAAT_GROF / 2 }, { translateY: -RAAKMAAT_GROF / 2 }],
    alignItems: 'center',
    justifyContent: 'center',
  },
  rondje: { width: SPELD, height: SPELD, borderRadius: radius.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  nummer: { fontSize: 13, lineHeight: 16, ...lettertype('700') },
  gedempt: { opacity: 0.6 },
});
