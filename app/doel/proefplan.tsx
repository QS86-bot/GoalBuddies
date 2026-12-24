import { Meegenomen } from '@/schermen/proefplan';
import { MetProfiel } from '@/schermen/profiel';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { Screen } from '@/shared/ui';

/** Het plan dat van de proeftool meekwam naar het account — QS8-952. */
export default function MeegenomenProefplan() {
  useVolgTaal();
  return (
    <Screen title={t('proefplan.over_titel')} eyebrow={t('proefplan.over_eyebrow')} terug={{ naar: '/' }}>
      <MetProfiel>
        <Meegenomen />
      </MetProfiel>
    </Screen>
  );
}
