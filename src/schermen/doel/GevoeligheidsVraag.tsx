import { useState } from 'react';

import { fetchGevoeligheid, zetGevoeligheid, type GevoeligAntwoord } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { Button, Caption, Card, Choice, useAsync } from '@/shared/ui';

/** `''` is "nog niet gekozen": er wordt niets voorgeselecteerd (QS8-955). */
export type GevoeligKeuze = '' | GevoeligAntwoord;

export function GevoeligKeuzeVeld({
  waarde,
  onKies,
  hint,
  disabled = false,
}: {
  readonly hint?: string;
  readonly disabled?: boolean;
  readonly waarde: GevoeligKeuze;
  readonly onKies: (keuze: GevoeligKeuze) => void;
}) {
  return (
    <Choice<GevoeligKeuze>
      label={t('gevoelig.vraag')}
      hint={hint ?? t('gevoelig.uitleg')}
      opties={[
        { waarde: 'ja', label: t('gevoelig.ja') },
        { waarde: 'nee', label: t('gevoelig.nee') },
        { waarde: 'liever_niet', label: t('gevoelig.liever_niet') },
      ]}
      waarde={waarde}
      onKies={onKies}
      disabled={disabled}
    />
  );
}

/**
 * Het antwoord bij een bestaand doel: de vraag zolang er geen is, daarna het antwoord met een wijzigknop.
 *
 * ⚠️ Bij een leesfout staat er niets: dan is niet bekend of er al geantwoord is, en opnieuw vragen zou een eerder
 *    antwoord stil kunnen overschrijven.
 */
export function GevoeligheidsVraag({
  goalId,
  onGewijzigd,
  alleenGegeven = false,
}: {
  readonly goalId: string;
  /** Het antwoord bepaalt wat er per groep gevraagd wordt, dus wat daarvan afhangt moet opnieuw laden. */
  readonly onGewijzigd?: () => void;
  /**
   * Alleen het gegeven antwoord met de wijzigknop, en niets zolang er geen antwoord is — K30 (QS8-1068). Voor het
   * doelscherm: daar is de vraag zonder groep niet nodig, en ze komt bij het delen (`Koppelactie`).
   */
  readonly alleenGegeven?: boolean;
}) {
  const { data, loading, error, herlaad } = useAsync(() => fetchGevoeligheid(goalId), [goalId]);
  const [wijzigen, setWijzigen] = useState(false);

  if (loading || error || data === undefined) return null;
  if (data === null && alleenGegeven && !wijzigen) return null;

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
        onGewijzigd?.();
      }}
    />
  );
}

export function Antwoordformulier({ goalId, onBewaard }: { readonly goalId: string; readonly onBewaard: (antwoord: GevoeligAntwoord) => void }) {
  const [keuze, setKeuze] = useState<GevoeligKeuze>('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function bewaar() {
    if (keuze === '') return;
    setBezig(true);
    const uitkomst = await zetGevoeligheid(goalId, keuze);
    setBezig(false);
    setFout(uitkomst.ok ? null : uitkomst.melding);
    if (uitkomst.ok) onBewaard(keuze);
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
