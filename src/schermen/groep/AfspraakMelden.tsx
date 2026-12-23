import { useState } from 'react';

import { fetchMeldingenOver, meldredenLabels, meldUitdaging, type Meldreden } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { Button, Caption, Meldpaneel, useAsync } from '@/shared/ui';

/**
 * "Afspraak melden" onder de afspraak van een uitdaging — QS8-948.
 *
 * ⚠️ Alleen voor wie de afspraak niet zelf schreef; de banner beslist dat, en `meld_uitdaging()` weigert het nog
 *    eens (`self`). De uitleg is een eigen tekst: de gemelde is een beheerder, dus "de beheerder leest dit" klopt niet.
 */
export function AfspraakMelden({ groepId, uitdagingId }: { readonly groepId: string; readonly uitdagingId: string }) {
  const [open, setOpen] = useState(false);
  const [gemeld, setGemeld] = useState(false);

  if (gemeld) return <Caption>{t('uitdaging.gemeld')}</Caption>;
  if (!open) {
    return (
      <Button variant="stil" block onPress={() => setOpen(true)}>
        {t('uitdaging.melden_knop')}
      </Button>
    );
  }
  return (
    <Formulier
      groepId={groepId}
      uitdagingId={uitdagingId}
      onDicht={() => setOpen(false)}
      onGemeld={() => setGemeld(true)}
    />
  );
}

interface FormulierProps {
  readonly groepId: string;
  readonly uitdagingId: string;
  readonly onDicht: () => void;
  readonly onGemeld: () => void;
}

function Formulier({ groepId, uitdagingId, onDicht, onGemeld }: FormulierProps) {
  const { data: over } = useAsync(() => fetchMeldingenOver(), []);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const redenen = Object.entries(meldredenLabels()).map(([waarde, label]) => ({ waarde, label }));

  async function verstuur(reden: string, toelichting: string) {
    setBezig(true);
    setFout(null);
    const uit = await meldUitdaging(groepId, uitdagingId, reden as Meldreden, toelichting);
    setBezig(false);
    if (!uit.ok) return setFout(uit.melding);
    onGemeld();
  }

  return (
    <Meldpaneel
      redenen={redenen}
      bezig={bezig}
      fout={fout}
      over={over ?? null}
      uitleg={{ tekst: t('uitdaging.meld_uitleg'), toelichtingHint: t('uitdaging.meld_toelichting_hint') }}
      onVerstuur={(reden, toelichting) => void verstuur(reden, toelichting)}
      onAnnuleer={onDicht}
    />
  );
}
