import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { useSession } from '@/modules/auth';
import { fetchGroep, isTeamgroep } from '@/modules/buddies';
import { fetchGroepstaken } from '@/modules/todos';
import { Groepstaaklijst } from '@/schermen/groep';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { space } from '@/shared/theme';
import { AsyncView, Button, Caption, Card, Screen, useAsync, useBladerlijst } from '@/shared/ui';

/** Alle to-do's die iemand met deze groep deelt — QS8-1013. Een niet-lid krijgt van RLS een lege lijst. */
export default function Groepstaken() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  // De sleutel: bij een andere groep begint de lijst leeg en niet met de rijen van de vorige.
  return <GroepstakenVan key={id} id={id} />;
}

function GroepstakenVan({ id }: { readonly id: string }) {
  const { userId } = useSession();
  const lijst = useBladerlijst((na) => fetchGroepstaken(id, na), [id]);
  // ⚠️ In een teamgroep staan nooit gedeelde to-do's (V7=B, 0384), dus daar nodigt de lege staat niet uit tot delen
  //    (QS8-1013, besluit van Quinten). Laadt de groep niet, dan blijft het de gewone tekst: die klopt voor elke groep
  //    behalve een teamgroep, en een teamgroep geeft hier toch al nooit rijen.
  const groep = useAsync(() => fetchGroep(id), [id]);
  const team = isTeamgroep(groep.data);

  return (
    <Screen title={t('groepstaken.titel')} terug={{ naar: `/groep/${id}` }}>
      <AsyncView
        loading={lijst.loading}
        error={lijst.error}
        data={lijst.rijen}
        isEmpty={(rijen) => rijen.length === 0}
        onRetry={lijst.herlaad}
        empty={
          team
            ? { symbool: 'lijst', title: t('groepstaken.leeg_team_titel'), body: t('groepstaken.leeg_team_tekst') }
            : { symbool: 'lijst', title: t('groepstaken.leeg_titel'), body: t('groepstaken.leeg_tekst') }
        }
      >
        {(rijen) => (
          <View style={{ gap: space.blokGap }}>
            <Caption>{t('groepstaken.uitleg')}</Caption>
            <Card>
              <Groepstaaklijst rijen={rijen} userId={userId ?? ''} />
            </Card>
            {lijst.meerFout ? <Caption danger>{t('groepstaken.laden_mislukt')}</Caption> : null}
            {lijst.heeftMeer ? (
              <Button symbool="chevron-down" variant="secundair" block busy={lijst.bezig} onPress={() => void lijst.laadMeer()}>
                {t('groepstaken.meer_laden')}
              </Button>
            ) : null}
          </View>
        )}
      </AsyncView>
    </Screen>
  );
}

// ⚠️ QS8-705: een renderfout is een foutstaat met herstelknop en geen wit scherm.
export { TabFout as ErrorBoundary } from '@/shared/ui';
