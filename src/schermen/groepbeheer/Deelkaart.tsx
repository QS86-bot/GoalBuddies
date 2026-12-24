import { type RefObject, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { clientEnv } from '@/lib/env';
import { deelbareKaart } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { deelkaartKleuren as kleur, radius } from '@/shared/theme/tokens';
import { Button, Caption, lettertype, QrCode } from '@/shared/ui';

import { deelKaart } from './deelkaart-delen';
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
  naam: { color: kleur.inkt, textAlign: 'center', fontSize: 20, ...lettertype('700') },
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

type KaartGegevens = { readonly groepsnaam: string; readonly link: string };

/** ⚠️ `collapsable={false}` houdt de view op Android in de boom, anders valt er niets vast te leggen (QS8-953). */
function Kaart({ kaart, ref }: { readonly kaart: KaartGegevens; readonly ref: RefObject<View | null> }) {
  return (
    <View ref={ref} collapsable={false} style={styles.kaart}>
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
  );
}

/** Op het web de PNG zoals voorheen; op de telefoon de kaart van het scherm via het deelvenster (QS8-953). */
function BewaarKnop({ kaart, weergave }: { readonly kaart: KaartGegevens; readonly weergave: RefObject<View | null> }) {
  const [stand, setStand] = useState<'rust' | 'bewaard' | 'mislukt'>('rust');
  // ⚠️ Een tweede tik terwijl het deelvenster open is, laat expo-sharing weigeren en zou "lukt niet" tonen.
  const bezig = useRef(false);
  const web = Platform.OS === 'web';

  async function bewaar() {
    const uitkomst = await bewaarKaart(kaart.groepsnaam, kaart.link);
    setStand(uitkomst === 'mislukt' ? 'mislukt' : uitkomst === 'afgebroken' ? 'rust' : 'bewaard');
  }

  async function deel() {
    if (bezig.current) return;
    bezig.current = true;
    setStand('rust');
    // Geen bevestiging na delen: het deelvenster meldt niet of er echt gedeeld is.
    if ((await deelKaart(weergave)) === 'mislukt') setStand('mislukt');
    bezig.current = false;
  }

  return (
    <>
      <Button variant="secundair" block onPress={() => void (web ? bewaar() : deel())}>
        {web ? t('deelkaart.bewaar') : t('deelkaart.deel')}
      </Button>
      {stand === 'bewaard' ? <Caption>{t('deelkaart.bewaard')}</Caption> : null}
      {stand === 'mislukt' ? <Caption danger>{web ? t('deelkaart.mislukt') : t('deelkaart.deel_mislukt')}</Caption> : null}
    </>
  );
}

function DeelkaartInhoud({ kaart }: { readonly kaart: KaartGegevens }) {
  const [open, setOpen] = useState(false);
  const weergave = useRef<View>(null);

  return (
    <View>
      <Button variant="secundair" block onPress={() => setOpen(!open)}>
        {open ? t('deelkaart.verberg') : t('deelkaart.toon')}
      </Button>
      {open ? (
        <View style={{ gap: 12, marginTop: 12 }}>
          <Kaart kaart={kaart} ref={weergave} />
          <BewaarKnop kaart={kaart} weergave={weergave} />
          <Caption>{t('deelkaart.uitleg')}</Caption>
        </View>
      ) : null}
    </View>
  );
}
