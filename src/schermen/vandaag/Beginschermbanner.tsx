import { useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { t } from '@/shared/i18n';
import {
  onthoudUitlegGezien,
  toestelopslag,
  uitlegGezien,
  useInstalleren,
} from '@/shared/pwa';
import { Card, Pictogramknop, Sectie } from '@/shared/ui';

const GEEN_ABONNEMENT = () => () => undefined;

/**
 * De eenmalige uitleg "Zet op je beginscherm" voor iPhone en iPad in Safari — QS8-915.
 *
 * ⚠️ **Eén keer, daarna nooit meer vanzelf.** Wegklikken wordt per toestel onthouden (`uitleg-onthouden.ts`).
 *    De uitleg staat ook altijd in Instellingen, onder App installeren; dit is alleen de duw.
 *
 * ⚠️ **De server ziet de uitleg nooit.** Op web wordt het scherm vooraf gerenderd; een uitleg die afhangt van
 *    `navigator` zou dan op de server anders zijn dan in de browser. De vlag komt daarom uit
 *    `useSyncExternalStore` met "gezien" als server-momentopname.
 */
export function Beginschermbanner() {
  const { weergave } = useInstalleren();
  // De server-momentopname is "gezien": de vooraf gerenderde pagina toont de uitleg nooit, de browser besluit zelf.
  const eerderGezien = useSyncExternalStore(
    GEEN_ABONNEMENT,
    () => uitlegGezien(toestelopslag()),
    () => true,
  );
  const [weggeklikt, setWeggeklikt] = useState(false);

  if (Platform.OS !== 'web' || weergave !== 'ios-uitleg' || eerderGezien || weggeklikt) return null;

  function sluit() {
    onthoudUitlegGezien(toestelopslag());
    setWeggeklikt(true);
  }

  return (
    <Card nested>
      <Sectie kop={t('installeren.ios_titel')} toelichting={t('installeren.ios_stappen')}>
        <Pictogramknop
          glyph="close"
          tekst={t('installeren.ios_sluit')}
          accessibilityLabel={t('installeren.ios_sluit')}
          onPress={sluit}
        />
      </Sectie>
    </Card>
  );
}

