import { router } from 'expo-router';

import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { Body, Button, Knoppenrij, Screen } from '@/shared/ui';

/**
 * Het eerste scherm zonder sessie, vóór `/aanmelden` — QS8-1063 (K06, besluit
 * Quinten). Het merk staat in de eyebrow, zoals op het aanmeldscherm.
 *
 * ⚠️ Geen terugknop: de routewacht stuurt elke route zonder sessie hierheen.
 */
export default function Welkom() {
  useVolgTaal();
  return (
    <Screen title={t('welkom.kop')} eyebrow={t('aanmelden.eyebrow')}>
      <Body>{t('welkom.belofte')}</Body>
      <Knoppenrij>
        <Button symbool="bullseye-arrow" variant="primair" block onPress={() => router.push('/proefplan')}>
          {t('welkom.begin')}
        </Button>
        <Button variant="stil" onPress={() => router.push('/aanmelden')}>
          {t('aanmelden.heb_al_account')}
        </Button>
      </Knoppenrij>
    </Screen>
  );
}
