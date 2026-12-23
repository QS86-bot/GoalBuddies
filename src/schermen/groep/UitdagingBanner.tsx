import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { bannervorm, fetchUitdaging, meldbareUitdaging, type Bannervorm, type Uitdaging } from '@/modules/buddies';
import { opmaaktaal, t } from '@/shared/i18n';
import { radius, space, useTheme } from '@/shared/theme';
import { now, toonDatum } from '@/shared/time';
import { Body, Button, Caption, Card, Eyebrow, Heading, Subheading, useAsync } from '@/shared/ui';

import { AfspraakMelden } from './AfspraakMelden';

/**
 * De banner van de groepsuitdaging, boven aan de groepspagina — QS8-935.
 *
 * ⚠️ **Een eigen verzoek en niet in `laadGroep()`**, zoals `TeamdoelenIngang`: een mislukte vraag hoort het
 *    groepsscherm niet leeg te maken. Laden is een rustige regel, een fout is een regel met opnieuw proberen, en
 *    leeg is niets: een groep zonder uitdaging hoort daar geen kaart over te zien.
 *
 * ⚠️⚠️ **Er staat nooit een tussenstand of "n van m", en de enige naam is die van de schrijver van de afspraak**
 *    (0368). De database geeft de rest niet terug en deze kaart heeft er geen plek voor (domeinregel 7).
 *
 * ⚠️ De vaste zin onder de afspraak staat er voor iedereen, niet alleen voor de beheerder: de regels zijn tekst van
 *    een mens, en de app houdt ze niet bij en dwingt ze niet af (domeinregel 5).
 */
interface Props {
  readonly groep: { readonly id: string; readonly huddle_day: number; readonly tz: string };
}

export function UitdagingBanner({ groep }: Props) {
  const { data, loading, error, herlaad } = useAsync(() => fetchUitdaging(groep.id), [groep.id]);

  // Terug van Groepsbeheer kan hij net gestart of gestopt zijn. De eerste focus is de mount zelf en telt niet.
  const eerste = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (eerste.current) {
        eerste.current = false;
        return;
      }
      herlaad();
    }, [herlaad]),
  );

  if (error !== undefined && error !== null) {
    return (
      <Card nested>
        <Body muted>{t('uitdaging.laden_mislukt')}</Body>
        <Button variant="stil" onPress={herlaad}>
          {t('klassement.opnieuw')}
        </Button>
      </Card>
    );
  }
  if (data === undefined) return loading ? <Caption muted>{t('uitdaging.laden')}</Caption> : null;

  const vorm = bannervorm(groep, data, now());
  if (vorm === null) return null;
  return <UitdagingKaart vorm={vorm} melden={meldknop(groep.id, vorm)} />;
}

/** Elk lid behalve de schrijver. `key`: een andere uitdaging begint met een dicht formulier. */
function meldknop(groepId: string, vorm: Bannervorm): ReactNode {
  const id = meldbareUitdaging(vorm);
  return id === null ? null : <AfspraakMelden key={id} groepId={groepId} uitdagingId={id} />;
}

/** De kaart zelf, zonder lading. */
export function UitdagingKaart({ vorm, melden }: { readonly vorm: Bannervorm; readonly melden?: ReactNode }) {
  return (
    <Card>
      <View style={styles.blok} testID="uitdaging-banner">
        <Eyebrow>{t('uitdaging.kop')}</Eyebrow>
        <Heading>{kop(vorm)}</Heading>
        <Body muted>{onderregel(vorm)}</Body>
        {vorm.soort === 'loopt' ? <Weekblokjes week={vorm.week} weken={vorm.weken} /> : null}
        {vorm.soort === 'loopt' || vorm.soort === 'gepland' ? (
          <Afspraak uitdaging={vorm.uitdaging} melden={melden} />
        ) : null}
      </View>
    </Card>
  );
}

function kop(vorm: Bannervorm): string {
  switch (vorm.soort) {
    case 'gepland':
      return vorm.dagen === 1 ? t('uitdaging.begint_morgen') : t('uitdaging.begint_over', { n: vorm.dagen });
    case 'loopt':
      return vorm.dagen === 1 ? t('uitdaging.laatste_dag') : t('uitdaging.nog_dagen', { n: vorm.dagen });
    case 'geteld':
      return t('uitdaging.voorbij');
    case 'afgerond':
      if (vorm.weken === null) return t('uitdaging.afgerond');
      return vorm.weken === 1 ? t('uitdaging.uitslag_een') : t('uitdaging.uitslag_meer', { n: vorm.weken });
  }
}

function onderregel(vorm: Bannervorm): string {
  const datum = (iso: string) => toonDatum(iso, opmaaktaal());
  switch (vorm.soort) {
    case 'gepland':
      return t('uitdaging.van_tot', { van: datum(vorm.uitdaging.starts_on), tot: datum(vorm.uitdaging.ends_on) });
    case 'loopt':
      return t('uitdaging.week_van', { week: vorm.week, weken: vorm.weken, datum: datum(vorm.uitdaging.ends_on) });
    case 'geteld':
      return t('uitdaging.uitslag_volgt', { datum: datum(vorm.uitslagOp) });
    case 'afgerond':
      return t('uitdaging.liep', { van: datum(vorm.van), tot: datum(vorm.tot) });
  }
}

/** De weken als blokjes. ⚠️ Verstreken tijd en geen voortgang; de regel erboven zegt hetzelfde in woorden. */
function Weekblokjes({ week, weken }: { readonly week: number; readonly weken: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.blokjes} aria-hidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: weken }, (_, i) => (
        <View key={i} style={[styles.blokje, { backgroundColor: i < week ? colors.accent : colors.border }]} />
      ))}
    </View>
  );
}

function Afspraak({ uitdaging, melden }: { readonly uitdaging: Uitdaging; readonly melden: ReactNode }) {
  const { regels, schrijver } = uitdaging;
  if (regels === null) return null;
  return (
    <View style={styles.afspraak}>
      <Subheading>{t('uitdaging.afspraak')}</Subheading>
      <Caption muted>{t('uitdaging.geschreven_door', { naam: schrijver ?? t('algemeen.oud_lid') })}</Caption>
      <Body>{regels}</Body>
      <Caption muted>{t('uitdaging.vaste_zin')}</Caption>
      {melden}
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { gap: 6 },
  blokjes: { flexDirection: 'row', gap: 4, marginTop: 4 },
  blokje: { flex: 1, height: 6, borderRadius: radius.pill },
  afspraak: { gap: 4, marginTop: space.blokGap },
});
