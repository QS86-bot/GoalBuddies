import { useState } from 'react';
import { View } from 'react-native';

import { useProfiel } from '@/modules/auth';
import { fetchFeedbackVoorBeheerder, type FeedbackCursor, type FeedbackRij } from '@/modules/feedback';
import { opmaaktaal, t } from '@/shared/i18n';
import { toonKlokDatum, type TimeZone } from '@/shared/time';
import { Body, Button, Caption, Card, Kaartkop, useAsync } from '@/shared/ui';

interface Vervolg {
  readonly rijen: readonly FeedbackRij[];
  readonly cursor: FeedbackCursor | null;
}

/** De eerste pagina plus wat "Meer laden" erbij haalde. */
function useFeedbacklijst() {
  const eerste = useAsync(() => fetchFeedbackVoorBeheerder(), []);
  const [vervolg, setVervolg] = useState<Vervolg | null>(null);
  const [bezig, setBezig] = useState(false);
  const [mislukt, setMislukt] = useState(false);

  const basis = eerste.data?.ok === true ? eerste.data : null;
  const cursor = vervolg === null ? (basis?.cursor ?? null) : vervolg.cursor;

  async function meer() {
    if (cursor === null) return;
    setBezig(true);
    setMislukt(false);
    const pagina = await fetchFeedbackVoorBeheerder(cursor);
    setBezig(false);
    if (!pagina.ok) {
      setMislukt(true);
      return;
    }
    setVervolg((oud) => ({ rijen: [...(oud?.rijen ?? []), ...pagina.rijen], cursor: pagina.cursor }));
  }

  return { rijen: [...(basis?.rijen ?? []), ...(vervolg?.rijen ?? [])], cursor, bezig, mislukt, meer };
}

/**
 * De ingestuurde feedback, voor de platformbeheerder — QS8-1065 (K48), sectie op Meldingen.
 *
 * ⚠️ **Het scherm vraagt nooit "ben ik beheerder".** De database geeft iedereen anders nul rijen, en dan staat hier
 *    niets. Ook tijdens de eerste lading en als die mislukt: we weten dan niet of er iets voor jou is.
 */
export function BeheerderFeedback() {
  const { profiel } = useProfiel();
  const lijst = useFeedbacklijst();
  if (lijst.rijen.length === 0) return null;
  const tz = (profiel?.tz ?? null) as TimeZone | null;

  return (
    <Card>
      <Kaartkop symbool="gesprek">{t('feedback.lijst_titel')}</Kaartkop>
      {lijst.rijen.map((rij) => (
        <View key={rij.id}>
          <Body>{rij.tekst}</Body>
          {tz === null ? null : <Caption>{toonKlokDatum(rij.createdAt, tz, opmaaktaal())}</Caption>}
        </View>
      ))}
      {lijst.mislukt ? <Caption danger>{t('laden.mislukt')}</Caption> : null}
      {lijst.cursor === null ? null : (
        <Button symbool="chevron-down" busy={lijst.bezig} onPress={() => void lijst.meer()}>
          {t('meldingen.meer_laden')}
        </Button>
      )}
    </Card>
  );
}

/**
 * De weg van het formulier naar die lijst.
 *
 * ⚠️ De ingang op Profiel naar Meldingen verschijnt alleen bij openstaande meldingen. Zonder deze knop kan een
 *    beheerder zonder meldingen zijn feedback niet bereiken.
 */
export function BeheerderFeedbackIngang({ onOpen }: { readonly onOpen: () => void }) {
  const { data } = useAsync(() => fetchFeedbackVoorBeheerder(), []);
  if (data?.ok !== true || data.rijen.length === 0) return null;
  return (
    <Button variant="stil" onPress={onOpen}>
      {t('feedback.bekijken')}
    </Button>
  );
}
