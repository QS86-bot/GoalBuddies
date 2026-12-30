import { useRouter } from 'expo-router';

import { useLinksignaal, useSession } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { Body, Button, Caption, Card, MeridianEmbleem, Screen } from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';
import { AccountIngang } from '@/schermen/onboarding';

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
  // ⚠️ QS8-1070: een verse aanmelding landt na de bevestigingslink altijd hier (de routewacht).
  // ⚠️ **Met het adres van de sessie, en alleen mét een sessie** (security-review QS8-1070). De tekst gaat af op wat
  //    er in de link stond. Stuurt iemand je een link met de tokens van zijn eigen verse account, dan neemt auth-js
  //    die sessie stil over; een kale "je adres is bevestigd" zei dan "klopt" op het moment dat je je doelen begint
  //    in te vullen. Met het adres erbij zie je dat het niet het jouwe is. Zelfde reden als het adres op
  //    `/wachtwoord-nieuw` (QS8-1059); de rij in `docs/ENGINEER-REVIEW.md` over de login-CSRF.
  const linkBevestigd = useLinksignaal('bevestigd');
  const email = useSession().session?.user.email;
  const bevestigd = linkBevestigd && email !== undefined && email !== '' ? email : null;

  return (
    <Screen title={t('onboarding.uitleg.kop')}>
      {bevestigd === null ? null : (
        <Card nested>
          <Body>{t('auth.link.bevestigd', { email: bevestigd })}</Body>
        </Card>
      )}

      <Card>
        <MeridianEmbleem />
        <Caption>{`${t('held.meridian.naam')} · ${t('held.meridian.ondertitel')}`}</Caption>
        <Body>{t('onboarding.uitleg.doel')}</Body>
        <Body>{t('onboarding.uitleg.week')}</Body>
      </Card>

      <Button symbool="arrow-right" variant="primair" block onPress={() => router.replace('/onboarding/profiel')}>
        {t('onboarding.verder')}
      </Button>

      <AccountIngang />
    </Screen>
  );
}
