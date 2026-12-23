import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TAAK_MAX, type Taak } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { telTekens } from '@/shared/tekst';
import { space } from '@/shared/theme';
import type { TimeZone, Weekday } from '@/shared/time';
import { Button, Caption, Card, Field } from '@/shared/ui';

import { DatumVeld, OmschrijvingVeld, omschrijvingTeLang, type Extra } from './Velden';

/**
 * De bewerkstand van een to-do — QS8-386 en QS8-908: tekst, omschrijving en datum met een keer Opslaan.
 *
 * ⚠️ Onveranderd opslaan is uit en niet stil: anders meldt het scherm "opgeslagen"
 *    bij een verzoek dat niets veranderde.
 */
export function TaakBewerken({
  taak,
  bezig,
  tz,
  startDag,
  onOpslaan,
  gedeeldeGroep,
  onStop,
}: {
  readonly taak: Taak;
  /** De naam van de groep die de omschrijving nu leest, of `null` als niemand hem leest. */
  readonly gedeeldeGroep: string | null;
  readonly bezig: boolean;
  readonly tz: TimeZone | null;
  readonly startDag: Weekday | null;
  readonly onOpslaan: (tekst: string, extra: Extra) => void;
  readonly onStop: () => void;
}) {
  const [tekst, setTekst] = useState(taak.body);
  const [omschrijving, setOmschrijving] = useState(taak.omschrijving ?? '');
  const [datum, setDatum] = useState(taak.afhandeldatum ?? '');
  const tekens = telTekens(tekst.trim());
  const gelijk =
    tekst.trim() === taak.body.trim() &&
    omschrijving.trim() === (taak.omschrijving ?? '').trim() &&
    datum === (taak.afhandeldatum ?? '');
  const ongeldig = tekens === 0 || tekens > TAAK_MAX || omschrijvingTeLang(omschrijving);

  return (
    <Card>
      <Field label={t('lijst.hernoem_label')} hint={t('lijst.hernoem_hint')} value={tekst} onChangeText={setTekst} multiline />
      <Caption>{t('lijst.teller', { n: tekens, max: TAAK_MAX })}</Caption>
      <OmschrijvingVeld waarde={omschrijving} onKies={setOmschrijving} />
      {gedeeldeGroep === null ? null : <Caption>{t('lijst.omschrijving_zichtbaar', { groep: gedeeldeGroep })}</Caption>}
      <DatumVeld waarde={datum} onKies={setDatum} tz={tz} startDag={startDag} />
      <View style={styles.knoppen}>
        <Button variant="stil" disabled={bezig} onPress={onStop}>
          {t('lijst.hernoem_annuleer')}
        </Button>
        <Button
          variant="primair"
          busy={bezig}
          disabled={ongeldig || gelijk}
          onPress={() => onOpslaan(tekst, { omschrijving, datum })}
        >
          {t('lijst.hernoem_opslaan')}
        </Button>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  knoppen: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.blokGap - 3 },
});
