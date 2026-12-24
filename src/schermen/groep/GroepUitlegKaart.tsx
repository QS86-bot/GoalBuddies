import { useRouter } from 'expo-router';

import { t } from '@/shared/i18n';
import { Body, Button, Card, Kaartkop } from '@/shared/ui';

/**
 * Wat een groep voor je betekent, vóór je er een hebt — QS8-1063, K12 en V1.
 *
 * "Eenmalig": de aanroeper toont hem alleen bij een geladen, lege groepenlijst. Er is geen wegklikknop en geen
 * opgeslagen stand; zodra je in een groep zit is hij weg.
 *
 * ⚠️ Domeinregel 7: de tekst belooft alleen dat er geen bericht komt. Niet dat de groep een gemiste week niet ziet of
 *    dat niemand het merkt: een reeks en een weekpas kunnen zichtbaar zijn (A15, QS8-958).
 */
export function GroepUitlegKaart() {
  const router = useRouter();

  return (
    <Card>
      <Kaartkop symbool="groep">{t('groepen.uitleg_kop')}</Kaartkop>
      <Body>{t('groepen.uitleg_missen')}</Body>
      <Body>{t('groepen.uitleg_goedkeuren')}</Body>
      <Button variant="stil" onPress={() => router.push('/instellingen/privacy')}>
        {t('groepen.uitleg_link')}
      </Button>
    </Card>
  );
}
