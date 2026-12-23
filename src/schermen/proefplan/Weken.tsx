import { View } from 'react-native';

import type { ProefWeek } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Card, Pictogram, Sectie, Subheading } from '@/shared/ui';

/** De vier weken met hun plafond en vloer, op de proeftool en na het aanmelden hetzelfde. De uitleg van de vloer staat achter de i (QS8-1020). */
export function Weken({ kop, weken }: { readonly kop: string; readonly weken: readonly ProefWeek[] }) {
  const { afstand } = useTheme();
  return (
    <Sectie kop={kop} toelichting={t('proefplan.vloer_uitleg')}>
      {weken.map((w) => (
        <Card key={w.week}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: afstand.m }}>
            <Pictogram naam="doel" betekenis="doel" grootte={32} decoratief />
            <View style={{ flex: 1 }}>
              <Subheading>{t('proefplan.week', { nummer: w.week })}</Subheading>
              <Body>{w.plafondDagen === 1 ? t('proefplan.plafond_een') : t('proefplan.plafond', { aantal: w.plafondDagen })}</Body>
              <Body>{w.vloerDagen === 1 ? t('proefplan.vloer_een') : t('proefplan.vloer', { aantal: w.vloerDagen })}</Body>
            </View>
          </View>
        </Card>
      ))}
    </Sectie>
  );
}
