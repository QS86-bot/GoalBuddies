import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { useProfiel, useSession } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { Body, Button, Card, useVragenlijstkaartWeg, Sectie } from '@/shared/ui';

import { toonVragenlijstkaart } from './vragenlijstkaart-vorm';

/**
 * De kaart die de vragenlijst opent, voor wie nog niets invulde — QS8-805.
 *
 * ⚠️ De ingang naar `/onboarding/vragenlijst` na de onboarding: sinds K04 (QS8-1063)
 *    komt de vragenlijst niet meer vanzelf na het profiel. De routewacht laat die route na de onboarding met rust
 *    (`NA_ONBOARDING_BEREIKBAAR`), dus de knop komt er ook aan.
 *
 * ⚠️ Op Vandaag onder de weekstrook en de tellers, boven de meldingen en de
 *    weekdoelen: hij is een aanbod, geen stand van je week.
 *
 * ⚠️ Leeg betekent weg: geen kaart en geen ruimte. Wie op "Niet nu" tikt, ziet hem op
 *    dit apparaat niet meer terug; wie de vragenlijst invult ook niet, want dan staat
 *    er een antwoord op het profiel.
 */
export function useVragenlijstkaart(): ReactElement | null {
  const router = useRouter();
  const { userId } = useSession();
  const { profiel } = useProfiel();
  const { weg, geladen, verberg } = useVragenlijstkaartWeg(userId ?? null);

  if (!toonVragenlijstkaart({ profiel, geladen, weg })) return null;

  return (
    <Card>
      <Sectie symbool="vragenlijst" kop={t('vandaag.vragenlijst_kaart_titel')} acties={<Button symbool="close" onPress={verberg}>{t('vandaag.vragenlijst_kaart_niet_nu')}</Button>}>
        <Body muted>{t('vandaag.vragenlijst_kaart_tekst')}</Body>
        <Button symbool="comment-question-outline" variant="primair" block onPress={() => router.push('/onboarding/vragenlijst')}>
          {t('vandaag.vragenlijst_kaart_knop')}
        </Button>
      </Sectie>
    </Card>
  );
}
