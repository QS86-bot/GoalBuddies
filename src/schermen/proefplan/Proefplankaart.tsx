import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { useProfiel } from '@/modules/auth';
import { fetchMijnProefplan, type WachtendProefplan } from '@/modules/goals';
import { opmaaktaal, t } from '@/shared/i18n';
import { localDateOf, toonDatum } from '@/shared/time';
import { Body, Button, Card, Sectie } from '@/shared/ui';

/**
 * De kaart op Vandaag voor een plan dat meekwam van de proeftool — QS8-952.
 *
 * ⚠️ Opnieuw gelezen bij elke terugkeer: na "maak er een doel van" of "weggooien" hoort hij weg te zijn.
 * ⚠️ Zacht: lukt het laden niet, dan is er geen kaart. De fout is gemeld, en Vandaag hoort hier niet op te wachten.
 */
export function Proefplankaart() {
  const router = useRouter();
  const { profiel } = useProfiel();
  const [plan, setPlan] = useState<WachtendProefplan | null>(null);

  useFocusEffect(
    useCallback(() => {
      let levend = true;
      fetchMijnProefplan().then(
        (gevonden) => {
          if (levend) setPlan(gevonden);
        },
        () => {
          if (levend) setPlan(null);
        },
      );
      return () => {
        levend = false;
      };
    }, []),
  );

  if (plan === null || profiel === null) return null;
  const datum = toonDatum(localDateOf(plan.verlooptOp, profiel.tz), opmaaktaal());

  return (
    <Card>
      <Sectie symbool="vragenlijst" kop={t('proefplan.wacht_kop')}>
        <Body muted>{t('proefplan.wacht_tekst', { doel: plan.invoer.doel, datum })}</Body>
        <Button variant="primair" block onPress={() => router.push('/doel/proefplan')}>
          {t('proefplan.wacht_knop')}
        </Button>
      </Sectie>
    </Card>
  );
}
