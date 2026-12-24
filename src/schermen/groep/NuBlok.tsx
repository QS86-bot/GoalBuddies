import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Button, Card, Pictogramknop, Sectie } from '@/shared/ui';

/**
 * Het blok "Nu" bovenaan het groepsscherm — QS8-1066 (K34, besluit Quinten 24-12-2026).
 *
 * De weekafsluiting en de chat (eerder de kaart "Het gesprek" halverwege het scherm), en daaronder wie iets vroeg:
 * de open verzoeken om een streefdatum te verschuiven, die het scherm als `children` meegeeft.
 *
 * ⚠️ Domeinregel 7: dit blok haalt **niets** op en toont dus niets wat het scherm niet al toonde; het verplaatst. Een
 *    verzoek om uitstel is een van de drie routes die via de gebruiker zelf lopen (A7). Wie hier een teller, een
 *    "nog niet ingevuld" of een rij per lid toevoegt, maakt een nieuw groepsoppervlak: eerst 002.
 */
export function NuBlok({ groupId, children }: { readonly groupId: string; readonly children?: React.ReactNode }) {
  const router = useRouter();
  return (
    <View style={styles.blok} testID="nu-blok">
      <Card>
        <Sectie
          symbool="gesprek"
          kop={t('groepdetail.nu_kop')}
          toelichting={t('groepdetail.gesprek_uitleg')}
          acties={
            <>
              <Button symbool="calendar-check" onPress={() => router.push(`/groep/weekafsluiting/${groupId}`)}>
                {t('groepdetail.naar_weekafsluiting')}
              </Button>
              <Pictogramknop glyph="chat-outline" accessibilityLabel={t('groepdetail.naar_chat')} onPress={() => router.push(`/groep/chat/${groupId}`)} />
            </>
          }
        />
      </Card>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ blok: { gap: space.blokGap } });
