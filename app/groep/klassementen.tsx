import { fetchMijnKlassementen } from '@/modules/buddies';
import { Klassementenscherm } from '@/schermen/klassementen';
import { t } from '@/shared/i18n';
import { useVolgTaal } from '@/shared/i18n/react';
import { Screen } from '@/shared/ui';

/**
 * Alle klassementen — QS8-666 (A57b), 3c-ui. De route is dun: het scherm en zijn toestand staan in `src/schermen/klassementen`, en de poort staat in
 * de RPC `mijn_klassementen()` (0338). Dit scherm verbergt niets op eigen gezag.
 */
export default function Klassementen() {
  useVolgTaal();
  return (
    <Screen title={t('klassementen.titel')} terug={{ naar: '/groep' }}>
      <Klassementenscherm laad={fetchMijnKlassementen} />
    </Screen>
  );
}

export { TabFout as ErrorBoundary } from '@/shared/ui';
