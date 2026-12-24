import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';

import { useProfiel } from '@/modules/auth';
import { fetchMijnProefplan } from '@/modules/goals';
import { opmaaktaal, t } from '@/shared/i18n';
import { localDateOf, toonDatum } from '@/shared/time';
import { Body, Button, Card, Sectie, useAsync } from '@/shared/ui';

/**
 * De kaart op Vandaag voor een plan dat meekwam van de proeftool — QS8-952.
 *
 * ⚠️ Opnieuw gelezen bij elke terugkeer: na "maak er een doel van" of "weggooien" hoort hij weg te zijn.
 * ⚠️ Zacht: lukt het laden niet, dan is er geen kaart. De fout is gemeld, en Vandaag hoort hier niet op te wachten.
 */
export function useProefplankaart(): ReactElement | null {
  const router = useRouter();
  const { profiel } = useProfiel();
  const [beurt, setBeurt] = useState(0);
  useFocusEffect(useCallback(() => setBeurt((n) => n + 1), []));
  const { data: plan, error } = useAsync(beurt > 0 ? fetchMijnProefplan : null, [beurt]);

  // ⚠️ `useAsync` houdt bij een fout de oude waarde vast; een kaart voor een plan dat misschien weg is, tonen we niet.
  if (!plan || error || profiel === null) return null;
  const datum = toonDatum(localDateOf(plan.verlooptOp, profiel.tz), opmaaktaal());

  return (
    <Card>
      <Sectie symbool="vragenlijst" kop={t('proefplan.wacht_kop')}>
        <Body muted>{t('proefplan.wacht_tekst', { doel: plan.invoer.doel, datum })}</Body>
        <Button symbool="arrow-right" variant="primair" block onPress={() => router.push('/doel/proefplan')}>
          {t('proefplan.wacht_knop')}
        </Button>
      </Sectie>
    </Card>
  );
}
