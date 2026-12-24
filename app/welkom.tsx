import { router } from 'expo-router';
import { useState } from 'react';

import { neemAfscheid } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { Body, Button, Card, Knoppenrij, Screen } from '@/shared/ui';

/**
 * Het eerste scherm zonder sessie, vóór `/aanmelden` — QS8-1063 (K06, besluit
 * Quinten). Het merk staat in de eyebrow, zoals op het aanmeldscherm.
 *
 * ⚠️ Geen terugknop: de routewacht stuurt elke route zonder sessie hierheen.
 *
 * ⚠️ Na "Definitief verwijderen" komt de gebruiker hier terecht (QS8-1076), en dan
 *    staat er bovenaan dat het account weg is. De vlag wordt één keer gelezen bij
 *    het eerste beeld, zie `modules/auth/afscheid`.
 */
export default function Welkom() {
  useVolgTaal();
  const [afscheid] = useState(neemAfscheid);
  return (
    <Screen title={t('welkom.kop')} eyebrow={t('aanmelden.eyebrow')}>
      {afscheid ? (
        <Card nested accessibilityLiveRegion="polite" accessibilityRole="alert">
          <Body>{t('welkom.afscheid')}</Body>
        </Card>
      ) : null}
      <Body>{t('welkom.belofte')}</Body>
      <Knoppenrij>
        <Button variant="primair" block onPress={() => router.push('/proefplan')}>
          {t('welkom.begin')}
        </Button>
        <Button variant="stil" onPress={() => router.push('/aanmelden')}>
          {t('aanmelden.heb_al_account')}
        </Button>
      </Knoppenrij>
    </Screen>
  );
}
