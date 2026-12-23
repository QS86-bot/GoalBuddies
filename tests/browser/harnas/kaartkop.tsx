/**
 * Het harnas van `tests/browser/kaartkop.test.ts` (QS8-1034): de echte `Card` en `Sectie`, met en zonder rondje, met
 * hulptekst, met een i (`toelichting`) en met gewone tekst eronder. Met `?keuze=` in het venster zet het een uiterlijk.
 */
import { createRoot } from 'react-dom/client';
import { View } from 'react-native';

import { t } from '@/shared/i18n';
import { ThemeProvider, useTheme, type Themakeuze } from '@/shared/theme';
import { Card } from '@/shared/ui/Card';
import type { Kaartsymbool } from '@/shared/ui/kaartsymbolen';
import { Sectie } from '@/shared/ui/Sectie';
import { Body, Caption } from '@/shared/ui/Text';

const venster = globalThis as unknown as { __keuze?: Themakeuze; __toon?: 'zonder' | 'met' };

function Kaarten({ rondje }: { readonly rondje: boolean }) {
  const s = (k: Kaartsymbool) => (rondje ? k : undefined);
  return (
    <>
      <View testID="geval-hulp">
        <Card>
          <Sectie kop={t('vindbaar.titel')} hulp={t('vindbaar.uitleg')} hulpNormaal symbool={s('zoZietJeGroepJe')}>
            <Caption testID="eronder">{t('vindbaar.wat_niet')}</Caption>
          </Sectie>
        </Card>
      </View>
      <View testID="geval-kaal">
        <Card>
          <Sectie kop={t('profiel.bijdrage_titel')} symbool={s('gedaan')}>
            <Body testID="eronder">{t('profiel.bijdrage_geen')}</Body>
          </Sectie>
        </Card>
      </View>
      <View testID="geval-link">
        <Card>
          <Sectie kop={t('beheer.link_titel')} hulp={t('beheer.link_uitleg')} symbool={s('doelDelen')}>
            <Body testID="eronder">https://goalbuddies.q-projects.tech/u/7KQ2</Body>
          </Sectie>
        </Card>
      </View>
      <View testID="geval-toelichting">
        <Card>
          <Sectie kop={t('nieuwdoel.meer_details')} toelichting={t('nieuwdoel.meer_details_uitleg')} symbool={s('weekplan')}>
            <Caption testID="eronder">{t('nieuwdoel.meer_details_uitleg')}</Caption>
          </Sectie>
        </Card>
      </View>
    </>
  );
}

function Vlak() {
  const theme = useTheme();
  return (
    <View testID="vlak" style={{ width: 390, padding: 16, gap: 11, backgroundColor: theme.colors.bg }}>
      {venster.__toon === 'met' ? null : (
        <View testID="zonder" style={{ gap: 11 }}>
          <Kaarten rondje={false} />
        </View>
      )}
      {venster.__toon === 'zonder' ? null : (
        <View testID="met" style={{ gap: 11 }}>
          <Kaarten rondje />
        </View>
      )}
    </View>
  );
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider keuze={venster.__keuze}>
    <Vlak />
  </ThemeProvider>,
);
