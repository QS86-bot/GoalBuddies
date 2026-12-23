import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { Screen } from '@/shared/ui';
import { Proefplanscherm } from '@/schermen/proefplan';

/**
 * De gratis proeftool zonder account — QS8-937. Publiek via `PUBLIEKE_WORTELS` in
 * de routewacht; het scherm haalt niets op, en bewaart pas iets na een tik op de bewaarknop (QS8-952).
 */
export default function Proefplan() {
  useVolgTaal();
  return (
    <Screen title={t('proefplan.titel')} eyebrow={t('proefplan.eyebrow')} terug={{ naar: '/aanmelden' }}>
      <Proefplanscherm />
    </Screen>
  );
}
