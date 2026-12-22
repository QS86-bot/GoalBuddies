import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { clientEnv } from '@/lib/env';
import { deelbareKaart } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { deelkaartKleuren as kleur, radius } from '@/shared/theme/tokens';
import { Button, Caption, QrCode } from '@/shared/ui';

import { bewaarKaart } from './deelkaart-web';

import type { BeheerContext } from './context';

const styles = StyleSheet.create({
  kaart: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 300,
    aspectRatio: 3 / 4,
    backgroundColor: kleur.papier,
    borderColor: kleur.rand,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  naam: { color: kleur.inkt, textAlign: 'center', fontSize: 20, fontWeight: '700' },
});

/**
 * De staande deelkaart — QS8-931: groepsnaam, QR naar de bestaande uitnodigingslink, "Doe mee". Niets anders.
 *
 * ⚠️ De link komt uit `deelbareKaart()` en wordt hier nooit zelf gebouwd; een gesloten link geeft `null` en dan staat
 *    er geen kaart (en dus ook geen knop om hem aan te vragen).
 */
export function Deelkaart({ ctx }: { readonly ctx: BeheerContext }) {
  const kaart = deelbareKaart(ctx.groep, clientEnv().appUrl);
  if (kaart === null) return null;
  // ⚠️ `key={link}`: een nieuwe, gesloten of heropende link begint met een ingeklapte kaart zonder melding. "Bewaard"
  //    slaat op de oude code (QS8-931, L1).
  return <DeelkaartInhoud key={kaart.link} kaart={kaart} />;
}

function DeelkaartInhoud({ kaart }: { readonly kaart: { readonly groepsnaam: string; readonly link: string } }) {
  const [open, setOpen] = useState(false);
  const [stand, setStand] = useState<'rust' | 'bewaard' | 'mislukt'>('rust');
  const web = Platform.OS === 'web';

  async function bewaar() {
    const uitkomst = await bewaarKaart(kaart.groepsnaam, kaart.link);
    setStand(uitkomst === 'mislukt' ? 'mislukt' : uitkomst === 'afgebroken' ? 'rust' : 'bewaard');
  }

  return (
    <View>
      <Button variant="secundair" block onPress={() => setOpen(!open)}>
        {open ? t('deelkaart.verberg') : t('deelkaart.toon')}
      </Button>
      {open ? (
        <View style={{ gap: 12, marginTop: 12 }}>
          <View style={styles.kaart}>
            <Text numberOfLines={4} style={styles.naam}>{kaart.groepsnaam}</Text>
            <QrCode
              tekst={kaart.link}
              grootte={190}
              voorgrond={kleur.inkt}
              achtergrond={kleur.papier}
              label={t('deelkaart.qr_label', { groep: kaart.groepsnaam })}
            />
            <Text style={styles.naam}>{t('deelkaart.doe_mee')}</Text>
          </View>
          {web ? (
            <Button variant="secundair" block onPress={() => void bewaar()}>{t('deelkaart.bewaar')}</Button>
          ) : (
            <Caption>{t('deelkaart.native_hulp')}</Caption>
          )}
          {stand === 'bewaard' ? <Caption>{t('deelkaart.bewaard')}</Caption> : null}
          {stand === 'mislukt' ? <Caption danger>{t('deelkaart.mislukt')}</Caption> : null}
          <Caption>{t('deelkaart.uitleg')}</Caption>
        </View>
      ) : null}
    </View>
  );
}
