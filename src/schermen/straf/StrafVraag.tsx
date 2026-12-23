import { useState } from 'react';

import {
  fetchBegunstigdeNaam,
  fetchStrafvraag,
  houdStraf,
  isWeekbelofte,
  type BegunstigdeNaam,
  type Commitment,
} from '@/modules/commitments';
import { fetchGevoeligheid } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { Body, Button, Caption, Card, Choice, Subheading, useAsync } from '@/shared/ui';

import { BelofteIntrekken } from '../belofte/BestaandeBelofte';

import { StrafIntrekken } from './StrafIntrekken';

interface VraagProps {
  /** Of er een niet-ingetrokken uitstelverzoek is; zie `StrafIntrekken`. */
  readonly metUitstelverzoek: boolean;
  readonly onKlaar: () => void;
}

async function laadVraag(goalId: string, commitments: readonly Commitment[]) {
  const straf = await fetchStrafvraag(commitments);
  if (straf === null || (await fetchGevoeligheid(goalId)) !== 'ja') return null;
  return { straf, wie: await fetchBegunstigdeNaam(straf) };
}

/**
 * "Zo houden of intrekken" bij een straf of weekbelofte die al liep toen het doel "ja, gezondheid of verslaving" kreeg
 * — QS8-982, besluit V5 (a) van Quinten, 23-12-2026.
 *
 * ⚠️ **Zonder reactie blijft de straf gelden, en dat staat er ook.** Deze kaart verandert zelf niets aan de straf.
 *
 * ⚠️ **Intrekken loopt over de twee bestaande stappen** en niet over een eigen aanroep: `trekStrafIn()` en
 *    `trekBelofteIn()` hebben elk precies één plek in de app.
 *
 * ⚠️ Bij een leesfout staat er niets. De straf zelf, met haar eigen intrekknop, staat verderop op het scherm.
 */
export function StrafVraag({
  goalId,
  commitments,
  ...rest
}: VraagProps & { readonly goalId: string; readonly commitments: readonly Commitment[] }) {
  const { data, error } = useAsync(() => laadVraag(goalId, commitments), [goalId, commitments]);
  if (error || !data) return null;
  return <Strafkeuze key={data.straf.id} straf={data.straf} wie={data.wie} {...rest} />;
}

/** Wie de tekst te lezen krijgt, zoals het in de zin past. Is de naam niet te lezen, dan zegt de zin "je getuige". */
function getuigeInZin(wie: BegunstigdeNaam | null): string {
  if (wie === null || wie.naam === null) return t('strafvraag.je_getuige');
  return wie.soort === 'groep' ? t('belofte.iedereen_in', { groep: wie.naam }) : wie.naam;
}

type Keuze = '' | 'houden' | 'intrekken';

function Strafkeuze({
  straf,
  wie,
  metUitstelverzoek,
  onKlaar,
}: VraagProps & { readonly straf: Commitment; readonly wie: BegunstigdeNaam | null }) {
  const [keuze, setKeuze] = useState<Keuze>('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const soort = isWeekbelofte(straf) ? 'belofte' : 'straf';

  async function houd() {
    setBezig(true);
    setFout(null);
    const uitkomst = await houdStraf(straf.id);
    setBezig(false);
    if (uitkomst.ok) onKlaar();
    else setFout(uitkomst.melding);
  }

  return (
    <Card>
      <Subheading>{t(`strafvraag.${soort}.kop`)}</Subheading>
      <Body>{t(`strafvraag.${soort}.uitleg`, { getuige: getuigeInZin(wie) })}</Body>
      <Body>{straf.body}</Body>
      <Choice<Keuze>
        label={t(`strafvraag.${soort}.vraag`)}
        hint={t(`strafvraag.${soort}.geen_reactie`)}
        opties={[
          { waarde: 'houden', label: t(`strafvraag.${soort}.houden`) },
          { waarde: 'intrekken', label: t(`strafvraag.${soort}.intrekken`) },
        ]}
        waarde={keuze}
        onKies={setKeuze}
        disabled={bezig}
      />
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      {keuze !== 'intrekken' ? (
        <Button block busy={bezig} disabled={keuze === ''} onPress={() => void houd()}>
          {t('gevoelig.keuze_vastleggen')}
        </Button>
      ) : soort === 'belofte' ? (
        <BelofteIntrekken belofteId={straf.id} meteen onKlaar={onKlaar} onIngetrokken={onKlaar} />
      ) : (
        <StrafIntrekken strafId={straf.id} metUitstelverzoek={metUitstelverzoek} meteen onKlaar={onKlaar} />
      )}
    </Card>
  );
}
