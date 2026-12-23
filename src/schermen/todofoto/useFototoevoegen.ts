import { useState } from 'react';

import { TODOFOTO_MAX_BYTES, bewaarTodofoto } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { kiesFoto } from '@/shared/kiezers';

export type Fotobron = 'camera' | 'bibliotheek';

/** Een foto maken of kiezen en meteen bewaren; geeft de nieuwe foto door aan het scherm. */
export function useFototoevoegen(userId: string | null, onKlaar: (fotoId: string) => void) {
  const [bezig, setBezig] = useState<Fotobron | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  async function bewaar(bron: Fotobron, wie: string): Promise<string | null> {
    const keuze = await kiesFoto('todofoto.kiezen_mislukt', { bron, verkleinTotBytes: TODOFOTO_MAX_BYTES });
    // Afbreken is geen fout: wie de kiezer wegklikt, wil geen melding.
    if (keuze.soort === 'afgebroken') return null;
    if (keuze.soort === 'fout') return t(keuze.sleutel);

    const uit = await bewaarTodofoto(wie, { data: keuze.data, mime: keuze.mime });
    if (!uit.ok) return uit.melding;
    onKlaar(uit.waarde);
    return null;
  }

  async function voegToe(bron: Fotobron) {
    if (userId === null || bezig !== null) return;
    setBezig(bron);
    setFout(null);
    try {
      setFout(await bewaar(bron, userId));
    } catch {
      setFout(t('todofoto.kiezen_mislukt'));
    } finally {
      setBezig(null);
    }
  }

  return { bezig, fout, voegToe };
}
