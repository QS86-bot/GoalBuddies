import { useRouter } from 'expo-router';

import { t } from '@/shared/i18n';
import { Body, Button, Card, Kaartkop } from '@/shared/ui';

/**
 * Wat een groep voor je betekent, vóór je er een hebt — QS8-1063, K12 en V1.
 *
 * "Eenmalig": de aanroeper toont hem alleen bij een geladen, lege groepenlijst. Er is geen wegklikknop en geen
 * opgeslagen stand; zodra je in een groep zit is hij weg.
 *
 * ⚠️ Domeinregel 7: de zin is van Quinten (24-12-2026, reactie op QS8-1063). Hij noemt wat de groep ziet (voortgang en
 *    reeks, A15) en dat een eigen afspraak pas zichtbaar wordt als die aan de beurt is (domeinregel 11). Hij belooft
 *    niet dat niemand een gemiste week merkt: een reeks die opnieuw begint en een weekpas kunnen zichtbaar zijn (QS8-958).
 */
export function GroepUitlegKaart() {
  const router = useRouter();

  return (
    <Card>
      <Kaartkop symbool="groep">{t('groepen.uitleg_kop')}</Kaartkop>
      <Body>{t('groepen.uitleg_ziet')}</Body>
      <Body>{t('groepen.uitleg_goedkeuren')}</Body>
      <Button variant="stil" onPress={() => router.push('/instellingen/privacy')}>
        {t('groepen.uitleg_link')}
      </Button>
    </Card>
  );
}
