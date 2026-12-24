import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TAAK_MAX, fetchTaken, type Taak } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { telTekens, tellerZichtbaar } from '@/shared/tekst';
import { space } from '@/shared/theme';
import { AsyncView, Button, Caption, Card, Field, Pictogramknop, Sectie, useBladerlijst } from '@/shared/ui';

interface Props {
  readonly userId: string;
  readonly bezig: boolean;
  readonly onNieuw: (tekst: string) => void;
  readonly onBestaand: (taakId: string) => void;
  readonly onStop: () => void;
}

/** Wat komt er op deze plek: een nieuw actiepunt, of een taak die al in De Lijst staat (besluit MC2). */
export function Prikkaart({ userId, bezig, onNieuw, onBestaand, onStop }: Props) {
  const [tekst, setTekst] = useState('');
  const [uitLijst, setUitLijst] = useState(false);
  const tekens = telTekens(tekst.trim());

  if (uitLijst) return <Taakkeuze userId={userId} bezig={bezig} onKies={onBestaand} onStop={onStop} />;

  return (
    <Card>
      <Field
        label={t('todofoto.nieuw_label')}
        hint={t('todofoto.nieuw_hint')}
        placeholder={t('todofoto.nieuw_plaats')}
        value={tekst}
        onChangeText={setTekst}
        autoFocus
        multiline
        onderschrift={tellerZichtbaar(tekens, TAAK_MAX) ? t('lijst.teller', { n: tekens, max: TAAK_MAX }) : undefined}
        knoppen={
          <>
            <Pictogramknop
              glyph="plus"
              accessibilityLabel={t('todofoto.prikken')}
              laden={bezig}
              disabled={tekens === 0 || tekens > TAAK_MAX}
              onPress={() => onNieuw(tekst)}
            />
            <Button variant="stil" disabled={bezig} onPress={() => setUitLijst(true)}>
              {t('todofoto.bestaand_knop')}
            </Button>
            <Button symbool="close" variant="stil" disabled={bezig} onPress={onStop}>
              {t('todofoto.annuleren')}
            </Button>
          </>
        }
      />
    </Card>
  );
}

/** Alleen open taken die nog op geen foto staan: een andere kiezen zou zijn speld daar stil weghalen. */
const teKiezen = (taak: Taak) => taak.done_at === null && taak.foto_id === null;

async function leesKeuzes(userId: string, na: string | null) {
  const pagina = Number(na ?? 0);
  const uit = await fetchTaken(userId, { pagina });
  return { rijen: uit.rijen.filter(teKiezen), volgende: uit.meer ? String(pagina + 1) : null };
}

function Taakknop({ taak, bezig, onKies }: { readonly taak: Taak; readonly bezig: boolean; readonly onKies: (taakId: string) => void }) {
  return (
    <Button variant="secundair" block disabled={bezig} onPress={() => onKies(taak.id)} accessibilityLabel={t('todofoto.kies_label', { titel: taak.body })}>
      {taak.body}
    </Button>
  );
}

function Taakkeuze({
  userId,
  bezig,
  onKies,
  onStop,
}: {
  readonly userId: string;
  readonly bezig: boolean;
  readonly onKies: (taakId: string) => void;
  readonly onStop: () => void;
}) {
  const lijst = useBladerlijst((na) => leesKeuzes(userId, na), [userId]);

  return (
    <Card>
      <Sectie kop={t('todofoto.bestaand_titel')} />
      <AsyncView
        loading={lijst.loading}
        error={lijst.error}
        data={lijst.rijen}
        isEmpty={(rijen) => rijen.length === 0 && !lijst.heeftMeer}
        onRetry={lijst.herlaad}
        empty={{ symbool: 'lijst', title: t('todofoto.bestaand_leeg'), body: '' }}
      >
        {(rijen) => (
          <View style={styles.keuzes}>
            {rijen.map((taak) => (
              <Taakknop key={taak.id} taak={taak} bezig={bezig} onKies={onKies} />
            ))}
            {lijst.meerFout ? <Caption danger>{t('lijst.laden_mislukt')}</Caption> : null}
            {lijst.heeftMeer ? (
              <Button symbool="chevron-down" variant="stil" busy={lijst.bezig} onPress={() => void lijst.laadMeer()}>
                {t('lijst.meer_laden')}
              </Button>
            ) : null}
          </View>
        )}
      </AsyncView>
      <Button symbool="close" variant="stil" disabled={bezig} onPress={onStop}>
        {t('todofoto.annuleren')}
      </Button>
    </Card>
  );
}

const styles = StyleSheet.create({
  keuzes: { gap: space.blokGap - 3 },
});
