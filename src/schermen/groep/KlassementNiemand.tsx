import { t } from '@/shared/i18n';
import { Card, Sectie } from '@/shared/ui';

/**
 * Het klassement staat aan en er staat nog niemand in — QS8-959, migratie 0368.
 *
 * ⚠️ Elk lid ziet deze kaart, en hij noemt niemand: wie er wel of niet ja zei, is niet aan de groep (QS8-925).
 */
export function KlassementNiemand() {
  return (
    <Card>
      <Sectie symbool="klassement" kop={t('klassement.kop')} hulp={t('klassement.niemand')} />
    </Card>
  );
}
