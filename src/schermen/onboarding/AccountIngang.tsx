import { useRouter } from 'expo-router';

import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui';

/**
 * De weg naar uitloggen en account verwijderen vanuit de onboarding — QS8-1083.
 *
 * ⚠️ **Dit is het wisrecht, en het hing aan een naam.** Een account dat de onboarding niet afmaakt, of
 *    dat sinds 0447 geen naam meer heeft, werd door de routewacht van elke route weggestuurd, ook van
 *    `/instellingen/account`. Zo'n account kon zichzelf dus niet opzeggen. De wacht laat die ene route
 *    nu staan (`ZONDER_ONBOARDING_BEREIKBAAR` in `src/modules/auth/routewacht.ts`); deze knop is de
 *    ingang, want een route zonder knop is vraag 5 van regel 18.
 */
export function AccountIngang() {
  const router = useRouter();
  return (
    <Button variant="link" onPress={() => router.push('/instellingen/account')}>
      {t('onboarding.account_ingang')}
    </Button>
  );
}
