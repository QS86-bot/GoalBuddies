import { t } from '@/shared/i18n';
import { Screen } from '@/shared/ui';
import { Instellingenscherm, instellingenTerug } from '@/schermen/instellingen';
import { FeedbackIngang } from '@/schermen/feedback';
import { useVolgTaal } from '@/shared/i18n/react';

/** Instellingen — QS8-754. De lijst; een eigen knop in het menu. */
export default function Instellingen() {
  useVolgTaal();
  return (
    <Screen title={t('profiel.titel')} terug={instellingenTerug('lijst')}>
      <Instellingenscherm />
      <FeedbackIngang />
    </Screen>
  );
}
