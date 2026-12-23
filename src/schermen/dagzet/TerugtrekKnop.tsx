import { useState } from 'react';

import { trekDagzetTerug } from '@/modules/completions';
import { t } from '@/shared/i18n';
import { bevestigingen, Bevestiging, Button } from '@/shared/ui';

/**
 * Een gedeelde Dagzet weer alleen van jou maken — QS8-956 (V1).
 *
 * ⚠️ Eerst bevestigen: er is geen weg terug naar de groep.
 */
export function TerugtrekKnop({ dagzetId, onKlaar }: { readonly dagzetId: string; readonly onKlaar: () => void }) {
  const [vraag, setVraag] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function trekTerug() {
    setBezig(true);
    setFout(null);
    const uit = await trekDagzetTerug(dagzetId);
    setBezig(false);
    if (!uit.ok) {
      setFout(uit.melding);
      return;
    }
    setVraag(false);
    onKlaar();
  }

  if (!vraag) {
    return (
      <Button variant="stil" onPress={() => setVraag(true)}>
        {t('dagzet.trek_terug')}
      </Button>
    );
  }
  return (
    <Bevestiging
      tekst={bevestigingen().dagzetTerugtrekken}
      bezig={bezig}
      fout={fout}
      onBevestig={() => void trekTerug()}
      onAnnuleer={() => {
        setVraag(false);
        setFout(null);
      }}
    />
  );
}
