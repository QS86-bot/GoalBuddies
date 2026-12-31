import { router } from 'expo-router';
import { useState } from 'react';

import { neemAfscheid, useLinksignaal } from '@/modules/auth';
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
 *
 * ⚠️ Na "Definitief verwijderen" komt de gebruiker hier terecht (QS8-1076), en dan
 *    staat er bovenaan dat het account weg is. De vlag wordt één keer gelezen bij
 *    het eerste beeld, zie `modules/auth/afscheid`.
 */
export default function Welkom() {
  useVolgTaal();
  const linkMislukt = useLinksignaal('mislukt');
  const linkElders = useLinksignaal('elders');
  const [afscheid] = useState(neemAfscheid);
  return (
    <Screen title={t('welkom.kop')} eyebrow={t('aanmelden.eyebrow')}>
      {afscheid ? (
        <Card nested accessibilityLiveRegion="polite" accessibilityRole="alert">
          <Body>{t('welkom.afscheid')}</Body>
        </Card>
      ) : null}
      {linkMislukt || linkElders ? (
        <Card nested>
          <Body>{t(linkMislukt ? 'auth.link.mislukt' : 'auth.link.elders')}</Body>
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
