import { useState } from 'react';

import { fetchGevoeligheid, zetGevoeligheid, type GevoeligAntwoord } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { Button, Caption, Card, Choice, useAsync } from '@/shared/ui';

/** Het antwoord op de vraag. `null` is: nog niet beantwoord. */
export type Gevoeligheid = 'ja' | 'nee' | null;

/**
 * Gaat dit doel over gezondheid of een verslaving? — QS8-965.
 *
 * ⚠️ **Nooit een voorselectie.** Zonder antwoord is het antwoord `null`, en de aanroeper hoort dat als "nog niet
 *    gevraagd" te lezen en nooit als nee.
 *
 * ⚠️ Los van `/doel/plan` gebouwd zodat QS8-955 dezelfde vraag op de andere schermen kan stellen en het antwoord kan
 *    bewaren. Hier wordt niets bewaard.
 */
export function GevoeligheidsVraag({
  waarde,
  onKies,
  disabled = false,
}: {
  readonly waarde: Gevoeligheid;
  readonly onKies: (antwoord: 'ja' | 'nee') => void;
  readonly disabled?: boolean;
}) {
  return (
    <Choice<'ja' | 'nee' | ''>
      label={t('gevoelig.vraag')}
      hint={t('gevoelig.uitleg')}
      opties={[
        { waarde: 'ja', label: t('gevoelig.ja') },
        { waarde: 'nee', label: t('gevoelig.nee') },
      ]}
      waarde={waarde ?? ''}
      onKies={(antwoord) => {
        if (antwoord !== '') onKies(antwoord);
      }}
      disabled={disabled}
    />
  );
}

/** `''` is "nog niet gekozen": er wordt niets voorgeselecteerd (QS8-955). */
export type GevoeligKeuze = '' | GevoeligAntwoord;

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
      hint={t('gevoelig.uitleg_bewaard')}
      opties={[
        { waarde: 'ja', label: t('gevoelig.ja') },
        { waarde: 'nee', label: t('gevoelig.nee') },
        { waarde: 'liever_niet', label: t('gevoelig.liever_niet') },
      ]}
      waarde={waarde}
      onKies={onKies}
    />
  );
}

/**
 * Het antwoord bij een bestaand doel: de vraag zolang er geen is, daarna het antwoord met een wijzigknop.
 *
 * ⚠️ Bij een leesfout staat er niets: dan is niet bekend of er al geantwoord is, en opnieuw vragen zou een eerder
 *    antwoord stil kunnen overschrijven.
 */
export function GevoeligheidBijDoel({ goalId }: { readonly goalId: string }) {
  const { data, loading, error, herlaad } = useAsync(() => fetchGevoeligheid(goalId), [goalId]);
  const [wijzigen, setWijzigen] = useState(false);

  if (loading || error || data === undefined) return null;

  if (data !== null && !wijzigen) {
    return (
      <Card>
        <Caption>{t(`gevoelig.gegeven_${data}`)}</Caption>
        <Button variant="stil" block onPress={() => setWijzigen(true)}>
          {t('gevoelig.wijzigen')}
        </Button>
      </Card>
    );
  }

  return (
    <Antwoordformulier
      goalId={goalId}
      onBewaard={() => {
        setWijzigen(false);
        herlaad();
      }}
    />
  );
}

function Antwoordformulier({ goalId, onBewaard }: { readonly goalId: string; readonly onBewaard: () => void }) {
  const [keuze, setKeuze] = useState<GevoeligKeuze>('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function bewaar() {
    if (keuze === '') return;
    setBezig(true);
    const uitkomst = await zetGevoeligheid(goalId, keuze);
    setBezig(false);
    setFout(uitkomst.ok ? null : uitkomst.melding);
    if (uitkomst.ok) onBewaard();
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
