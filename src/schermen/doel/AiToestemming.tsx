import { View } from 'react-native';

import { t } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Button, Card, Sectie } from '@/shared/ui';

/**
 * De uitdrukkelijke toestemming om een gevoelig doel naar de AI te sturen — QS8-965.
 *
 * ⚠️ **De knop ís de toestemming, en hij geldt voor deze ene aanvraag.** Geen vinkje dat aan blijft staan: wie opnieuw
 *    een plan wil, tikt opnieuw. Er staat wat er verstuurd wordt en naar wie, want zonder dat is het geen
 *    geïnformeerde toestemming (AVG art. 7 en 9).
 *
 * ⚠️ De twee knoppen zijn even zwaar (`secundair`). Nee zeggen kost niets, en het scherm hoort niet te duwen.
 */
export function AiToestemming({
  magVragen,
  bezig,
  onToestemming,
  onZelf,
}: {
  /** Zijn de zin en de datum ingevuld? Zelf invullen kan altijd. */
  readonly magVragen: boolean;
  readonly bezig: boolean;
  readonly onToestemming: () => void;
  readonly onZelf: () => void;
}) {
  const { afstand } = useTheme();
  return (
    <Card>
      <Sectie
        kop={t('plan.toestemming_kop')}
        hulp={[t('plan.toestemming_tekst'), t('plan.toestemming_grens'), t('plan.toestemming_zonder')].join('\n\n')}
        hulpNormaal
      />
      <View style={{ gap: afstand.s }}>
        <Button variant="secundair" block busy={bezig} disabled={!magVragen} onPress={onToestemming}>
          {t('plan.toestemming_ja')}
        </Button>
        <Button variant="secundair" block disabled={bezig} onPress={onZelf}>
          {t('plan.toestemming_nee')}
        </Button>
      </View>
    </Card>
  );
}
