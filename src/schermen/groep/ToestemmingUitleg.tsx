import { View } from 'react-native';

import { t } from '@/shared/i18n';
import { Body, Caption } from '@/shared/ui';

/**
 * Wat er opengaat bij een ja — QS8-925. Eén lijst voor de vraag, het aanmaken, de uitnodiging en Instellingen.
 *
 * ⚠️ Dit is tekstversie 1 (`TOESTEMMING_TEKSTVERSIE`). Een punt erbij is een nieuwe versie, met een nieuwe vraag.
 */
export function ToestemmingUitleg() {
  const punten = [
    t('toestemming.punt_week'),
    t('toestemming.punt_pauze'),
    t('toestemming.punt_reeks'),
    t('toestemming.punt_doel'),
    t('toestemming.punt_dagzet'),
    t('toestemming.punt_klassement'),
    t('toestemming.punt_porren'),
  ];
  return (
    <View style={{ gap: 4 }}>
      <Body muted>{t('toestemming.lijst_inleiding')}</Body>
      {punten.map((punt) => (
        <Body key={punt}>{`• ${punt}`}</Body>
      ))}
      <Caption>{t('toestemming.niet')}</Caption>
      <Caption>{t('toestemming.dagzet_terug')}</Caption>
      <Caption>{t('toestemming.afleiden')}</Caption>
    </View>
  );
}
