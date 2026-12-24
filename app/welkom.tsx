import { router } from 'expo-router';

import { useLinksignaal } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { Body, Button, Card, Knoppenrij, Screen } from '@/shared/ui';

/**
 * Het eerste scherm zonder sessie, vóór `/aanmelden` — QS8-1063 (K06, besluit
 * Quinten). Het merk staat in de eyebrow, zoals op het aanmeldscherm.
 *
 * ⚠️ Geen terugknop: de routewacht stuurt elke route zonder sessie hierheen.
 *
 * ⚠️ QS8-1070: en dus ook wie een bevestigingslink opent die al gebruikt of verlopen is — GoTrue stuurt naar `/` met
 *    `#error=…`, en de routewacht hierheen. Dan staat de melding hier, boven "ik heb al een account".
 */
export default function Welkom() {
  useVolgTaal();
  const linkMislukt = useLinksignaal('mislukt');
  return (
    <Screen title={t('welkom.kop')} eyebrow={t('aanmelden.eyebrow')}>
      {linkMislukt ? (
        <Card nested>
          <Body>{t('auth.link.mislukt')}</Body>
        </Card>
      ) : null}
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
