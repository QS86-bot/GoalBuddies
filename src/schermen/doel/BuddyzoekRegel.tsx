import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useProfiel } from '@/modules/auth';
import { fetchBuddyzoekStand } from '@/modules/buddies';
import { naarSamen } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { localDateIn, now } from '@/shared/time';
import { AsyncView, Body, Button, Card, Sectie, useAsync } from '@/shared/ui';

import { buddyzoekregelSleutel } from './regelsleutel';

/**
 * De ingang naar je buddyzoekopdracht, op het doeldetail — QS8-233.
 *
 * ⚠️⚠️ **Waarom dit er is: de stand "verlopen" van QS8-643 was onvindbaar.**
 *    `/doel/samen` opende alleen direct na het aanmaken van een doel
 *    (`naEenNieuwDoel()`) en via de terugweg uit `/groep/nieuw`. Wie op dag 14
 *    terugkwam, vond zijn verlopen zoekopdracht en de alternatieven nergens, en
 *    kon voor een bestaand doel ook niet alsnog gaan zoeken. Elk onderdeel klopte;
 *    de keten liep niet (regel 18, vraag 5). Besluit Quinten 06-12-2026, "a + A".
 *
 * ⚠️ **Alleen voor de eigenaar en alleen voor een actief doel.** Een groepsgenoot
 *    kan dit doelscherm ook openen (`goals_select`), en `buddyzoek_stand()` geeft
 *    hem dan nul rijen. Zonder de `vanMij`-toets las hij "je zoekt nog geen
 *    buddy's", een bewering over andermans doel. Domeinregel 7: een ander ziet
 *    hier niets van, en dat begint bij niet renderen.
 *
 * ⚠️ **De knop staat er in elke stand behalve `gekoppeld`, ook bij een fout.**
 *    `fetchBuddyzoekStand()` meldt een RPC-fout aan Sentry en geeft dan `null`,
 *    dus een storing leest hier als "je zoekt nog geen". De knop leidt naar het
 *    scherm dat de stand zelf opnieuw laadt; de weg verder blijft dus bestaan.
 *
 * ⚠️ De peildag komt van de klok van de gebruiker (domeinregel 2), zoals in
 *    `app/doel/samen.tsx`; zonder profiel tonen we niets.
 */
export function BuddyzoekRegel({
  goalId,
  doelStatus,
  vanMij,
}: {
  readonly goalId: string;
  readonly doelStatus: string;
  readonly vanMij: boolean;
}) {
  const router = useRouter();
  const { profiel } = useProfiel();
  const toon = vanMij && doelStatus === 'active' && profiel !== null;
  const vandaag = profiel ? localDateIn(profiel.tz, now()) : null;

  const { data, loading, error, herlaad } = useAsync(
    toon && vandaag !== null ? () => fetchBuddyzoekStand(goalId, vandaag) : null,
    [goalId, vandaag, toon],
  );

  // ⚠️ `gekoppeld` geeft geen regel: "Gedeeld met" eronder toont de groep al.
  const sleutel = data === undefined ? undefined : buddyzoekregelSleutel(data);
  if (!toon || sleutel === null) return null;

  return (
    <Card>
      <Sectie symbool="gedeeldMet" kop={t('buddyzoek.titel')} />
      <View style={styles.rij}>
        <AsyncView
          loading={loading}
          error={error}
          onRetry={herlaad}
          data={sleutel}
          isEmpty={() => false}
          empty={{ title: t('doelscherm.buddyzoek_geen'), body: t('buddyzoek.uitleg') }}
        >
          {(regel) => <Body>{t(regel)}</Body>}
        </AsyncView>
        {/*
          ⚠️ Buiten de `AsyncView`, en dat is de belofte en geen opmaak: juist als
             de stand niet laadt, moet de weg naar het scherm blijven bestaan.
        */}
        <Button variant="stil" onPress={() => router.push(naarSamen(goalId))}>
          {t('doelscherm.buddyzoek_knop')}
        </Button>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  rij: { gap: space.blokGap },
});
