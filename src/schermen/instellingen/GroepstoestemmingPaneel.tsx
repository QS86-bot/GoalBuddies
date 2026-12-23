import { useState } from 'react';
import { View } from 'react-native';

import { fetchGroepstoestemmingen, zetGroepstoestemming, type Groepstoestemming } from '@/modules/buddies';
import { ToestemmingUitleg } from '@/schermen/groep';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { AsyncView, Body, Caption, Card, Schakelregel, Sectie, useAsync } from '@/shared/ui';

/**
 * Per groep het antwoord op de toestemming, altijd te wijzigen — QS8-925.
 *
 * ⚠️ Geen optimistic update: de schakelaar verandert pas als de database het bevestigt. "Uit" tonen terwijl het
 *    intrekken mislukte, is liegen over wie wat van je ziet.
 */
export function GroepstoestemmingPaneel() {
  const { data, loading, error, herlaad } = useAsync(() => fetchGroepstoestemmingen(), []);
  const kiesbaar = data?.filter((r) => r.kanVragen || r.antwoord === 'ja');

  return (
    <Card>
      <Sectie kop={t('toestemming.instelling_titel')} hulp={t('toestemming.instelling_uitleg')} hulpNormaal>
        <ToestemmingUitleg />
        <AsyncView
          loading={loading}
          error={error}
          data={kiesbaar}
          isEmpty={(r) => r.length === 0}
          onRetry={herlaad}
          empty={{ title: t('toestemming.instelling_titel'), body: t('toestemming.instelling_leeg') }}
        >
          {(rijen) => (
            <View style={{ gap: space.blokGap }}>
              {rijen.map((rij) => (
                <Groepsregel key={rij.groupId} rij={rij} onGewijzigd={herlaad} />
              ))}
            </View>
          )}
        </AsyncView>
      </Sectie>
    </Card>
  );
}

function Groepsregel({ rij, onGewijzigd }: { readonly rij: Groepstoestemming; readonly onGewijzigd: () => void }) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const aan = rij.antwoord === 'ja';

  async function wissel() {
    setBezig(true);
    setFout(null);
    const uit = await zetGroepstoestemming(rij.groupId, aan ? 'nee' : 'ja', 'instellingen');
    setBezig(false);
    if (!uit.ok) {
      setFout(uit.melding);
      return;
    }
    onGewijzigd();
  }

  const stand = rij.antwoord === 'ja' ? t('toestemming.stand_ja') : rij.antwoord === 'nee' ? t('toestemming.stand_nee') : t('toestemming.stand_open');

  return (
    <View>
      <Schakelregel
        aan={aan}
        disabled={bezig}
        label={t('toestemming.schakel', { groep: rij.groepsnaam })}
        onPress={() => void wissel()}
        eersteRegel="body"
      >
        <Body>{rij.groepsnaam}</Body>
        <Caption>{stand}</Caption>
      </Schakelregel>
      {rij.altijdInKlassement ? <Caption>{t('toestemming.oud_klassement')}</Caption> : null}
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </View>
  );
}
