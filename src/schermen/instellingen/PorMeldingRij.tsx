import { useState } from 'react';

import { updateProfiel, type Profiel } from '@/modules/auth';
import { fetchPorpushAan } from '@/modules/buddies';
import { meldingsoortVelden } from '@/modules/notifications';
import { t } from '@/shared/i18n';
import { Caption, Choice, useAsync } from '@/shared/ui';

/**
 * "Melding bij een por", onder de meldingsoorten — QS8-976, besluiten Quinten 23-12-2026.
 *
 * ⚠️ **Niets te zien zolang `porpush_aan()` uit staat, ook niet tijdens het laden of na een fout.** Een schakelaar die
 *    niets doet, is een belofte die niet geldt.
 *
 * ⚠️ **Bij Samenvatting grijs, maar met je eigen keuze erin.** De keuze blijft bewaard en werkt weer zodra je terug
 *    naar Direct gaat.
 *
 * ⚠️ `=== true` en niet `!== false` zoals bij de andere soorten: dit is opt-in.
 */
export function PorMeldingRij({
  profiel,
  userId,
  onOpgeslagen,
}: {
  readonly profiel: Profiel;
  readonly userId: string;
  readonly onOpgeslagen: (profiel: Profiel) => void;
}) {
  const { data: zichtbaar } = useAsync(() => fetchPorpushAan(), []);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function zet(aan: boolean) {
    setBezig(true);
    setFout(null);
    const uitkomst = await updateProfiel(userId, meldingsoortVelden('por_received', aan));
    if (uitkomst.ok) onOpgeslagen(uitkomst.profiel);
    else setFout(uitkomst.melding);
    setBezig(false);
  }

  if (zichtbaar !== true) return null;
  const direct = profiel.meldingsrust === 'direct';

  return (
    <>
      <Choice
        label={t('meldingsoort.por_received')}
        opties={[
          { waarde: 'aan', label: t('profiel.aan') },
          { waarde: 'uit', label: t('profiel.uit') },
        ]}
        waarde={profiel.notify_por === true ? 'aan' : 'uit'}
        onKies={(v) => void zet(v === 'aan')}
        disabled={bezig || !direct}
      />
      {direct ? null : <Caption>{t('meldingsoort.por_alleen_direct')}</Caption>}
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </>
  );
}
