import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { opmaaktaal, t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { localDateIn, now, toonDatum, type TimeZone, type Weekday } from '@/shared/time';
import { VOORSTEL_TITEL_MAX } from '@/shared/todovoorstel';
import { telTekens } from '@/shared/tekst';
import { Body, Button, Caption, Card, DatumKeuze, Field, Knoppenrij, Pictogramknop, Schakelregel, Sectie } from '@/shared/ui';

import type { Voorstelregel } from './voorstel-toevoegen';

/** De klok van het profiel, voor de kalender. */
export interface Kalenderklok {
  readonly tz: TimeZone;
  readonly startDag: Weekday;
}

type Wijzig = (id: number, deel: Partial<Voorstelregel>) => void;

/**
 * De voorstellen van de AI, elk met een eigen schakelaar — QS8-902.
 *
 * ⚠️ Er is geen knop "alles aan" en er staat niets voorgeselecteerd: elk voorstel is een eigen keuze (besluit 14-12-2026).
 */
export function Voorstellenlijst({
  regels,
  onvolledig,
  bezig,
  melding,
  klok,
  onWijzig,
  onVoegToe,
  onWeg,
}: {
  readonly regels: readonly Voorstelregel[];
  readonly onvolledig: boolean;
  readonly bezig: boolean;
  readonly melding: string | null;
  readonly klok: Kalenderklok | null;
  readonly onWijzig: Wijzig;
  readonly onVoegToe: () => void;
  readonly onWeg: () => void;
}) {
  const gekozen = regels.filter((r) => r.gekozen);
  const past = gekozen.every((r) => r.titel.trim() !== '' && telTekens(r.titel.trim()) <= VOORSTEL_TITEL_MAX);

  return (
    <>
      <Sectie kop={t('todovoorstel.kop')} hulp={t('todovoorstel.kop_uitleg')} />
      {onvolledig ? <Caption>{t('todovoorstel.onvolledig')}</Caption> : null}
      {regels.map((regel) => (
        <Voorstelkaart key={regel.id} regel={regel} bezig={bezig} klok={klok} onWijzig={onWijzig} />
      ))}
      {melding === null ? null : <Caption danger>{melding}</Caption>}
      <Knoppenrij>
        <Button symbool="plus" variant="primair" busy={bezig} disabled={gekozen.length === 0 || !past} onPress={onVoegToe}>
          {t('todovoorstel.voeg_toe')}
        </Button>
        <Button variant="stil" disabled={bezig} onPress={onWeg}>
          {t('todovoorstel.weg')}
        </Button>
      </Knoppenrij>
    </>
  );
}

function Voorstelkaart({
  regel,
  bezig,
  klok,
  onWijzig,
}: {
  readonly regel: Voorstelregel;
  readonly bezig: boolean;
  readonly klok: Kalenderklok | null;
  readonly onWijzig: Wijzig;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Card nested>
      <Schakelregel
        aan={regel.gekozen}
        disabled={bezig}
        label={t('todovoorstel.kies_label', { titel: regel.titel })}
        onPress={() => onWijzig(regel.id, { gekozen: !regel.gekozen })}
        eersteRegel="body"
      >
        <View style={styles.rij}>
          <View style={styles.tekst}>
            <Body>{regel.titel}</Body>
            {open ? null : <Samenvatting regel={regel} />}
          </View>
          <Pictogramknop
            glyph={open ? 'chevron-up' : 'pencil-outline'}
            accessibilityLabel={t('todovoorstel.aanpassen_label', { titel: regel.titel })}
            disabled={bezig}
            onPress={() => setOpen(!open)}
          />
        </View>
      </Schakelregel>
      {open ? <Voorstelvelden regel={regel} bezig={bezig} klok={klok} onWijzig={onWijzig} /> : null}
    </Card>
  );
}

function Samenvatting({ regel }: { readonly regel: Voorstelregel }) {
  return (
    <>
      {regel.omschrijving ? <Caption>{regel.omschrijving}</Caption> : null}
      {regel.datum === '' ? null : (
        <Caption>{t('todovoorstel.datum_regel', { datum: toonDatum(regel.datum, opmaaktaal()) })}</Caption>
      )}
      {regel.datum === '' && regel.moment !== null ? (
        <Caption>{t('todovoorstel.moment_zonder_datum', { moment: regel.moment })}</Caption>
      ) : null}
    </>
  );
}

function Voorstelvelden({
  regel,
  bezig,
  klok,
  onWijzig,
}: {
  readonly regel: Voorstelregel;
  readonly bezig: boolean;
  readonly klok: Kalenderklok | null;
  readonly onWijzig: Wijzig;
}) {
  return (
    <>
      <Field
        label={t('todovoorstel.veld_titel')}
        value={regel.titel}
        editable={!bezig}
        onChangeText={(titel) => onWijzig(regel.id, { titel })}
        multiline
      />
      <Field
        label={t('todovoorstel.veld_omschrijving')}
        value={regel.omschrijving ?? ''}
        editable={!bezig}
        onChangeText={(omschrijving) => onWijzig(regel.id, { omschrijving })}
        multiline
      />
      {klok === null ? null : (
        <DatumKeuze
          label={t('todovoorstel.veld_datum')}
          waarde={regel.datum}
          onKies={(datum) => onWijzig(regel.id, { datum })}
          startDag={klok.startDag}
          vandaag={localDateIn(klok.tz, now())}
          disabled={bezig}
          optioneel
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'flex-start', gap: space.blokGap },
  tekst: { flex: 1, gap: 3 },
});
