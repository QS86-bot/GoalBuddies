import { useState } from 'react';

import { fetchGevoeligheid, zetGevoeligheid } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { Button, Caption, Card, Choice, useAsync } from '@/shared/ui';

/** `''` is "nog niet gekozen": er wordt niets voorgeselecteerd (QS8-955). */
export type GevoeligKeuze = '' | 'ja' | 'nee';

export function GevoeligKeuzeVeld({
  waarde,
  onKies,
}: {
  readonly waarde: GevoeligKeuze;
  readonly onKies: (keuze: GevoeligKeuze) => void;
}) {
  return (
    <Choice<GevoeligKeuze>
      label={t('gevoelig.vraag')}
      hint={t('gevoelig.uitleg')}
      opties={[
        { waarde: 'ja', label: t('gevoelig.ja') },
        { waarde: 'nee', label: t('gevoelig.nee') },
      ]}
      waarde={waarde}
      onKies={onKies}
    />
  );
}

/**
 * De vraag bij een bestaand doel: één keer, tot er een antwoord staat.
 *
 * ⚠️ Bij een leesfout staat er niets: dan is niet bekend of er al geantwoord is, en opnieuw vragen zou een eerder
 *    antwoord stil kunnen overschrijven.
 */
export function GevoeligheidsVraag({ goalId }: { readonly goalId: string }) {
  const { data, loading, error, herlaad } = useAsync(() => fetchGevoeligheid(goalId), [goalId]);
  const [keuze, setKeuze] = useState<GevoeligKeuze>('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  if (loading || error || data !== null) return null;

  async function bewaar() {
    if (keuze === '') return;
    setBezig(true);
    const uitkomst = await zetGevoeligheid(goalId, keuze === 'ja');
    setBezig(false);
    setFout(uitkomst.ok ? null : uitkomst.melding);
    if (uitkomst.ok) herlaad();
  }

  return (
    <Card>
      <GevoeligKeuzeVeld waarde={keuze} onKies={setKeuze} />
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      <Button block busy={bezig} disabled={keuze === ''} onPress={() => void bewaar()}>
        {t('gevoelig.bewaren')}
      </Button>
    </Card>
  );
}
