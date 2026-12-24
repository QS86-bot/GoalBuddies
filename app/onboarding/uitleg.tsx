import { useRouter } from 'expo-router';

import { t } from '@/shared/i18n';
import { Body, Button, Caption, Card, MeridianEmbleem, Screen } from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * De uitleg vóór het eerste doel — QS8-26, sinds QS8-1063 (K15 en V2) één scherm.
 *
 * Eén doel en de week, met Meridian als gids: de held die bij een nieuw doel hoort. Vloer en plafond worden niet hier
 * uitgelegd maar op `/doel/plan`, waar je ze voor het eerst ziet (K69).
 *
 * ⚠️ De teksten staan in de render en niet in een module-constante: die wordt gebouwd vóórdat de taal van het profiel
 *    bekend is (QS8-115).
 */
export default function Uitleg() {
  useVolgTaal();
  const router = useRouter();

  return (
    <Screen title={t('onboarding.uitleg.kop')}>
      <Card>
        <MeridianEmbleem />
        <Caption>{`${t('held.meridian.naam')} · ${t('held.meridian.ondertitel')}`}</Caption>
        <Body>{t('onboarding.uitleg.doel')}</Body>
        <Body>{t('onboarding.uitleg.week')}</Body>
      </Card>

      <Button symbool="arrow-right" variant="primair" block onPress={() => router.replace('/onboarding/profiel')}>
        {t('onboarding.verder')}
      </Button>
    </Screen>
  );
}
