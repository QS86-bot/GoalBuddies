import { useState } from 'react';

import {
  fetchSpelden,
  fetchTodofotos,
  haalVanFoto,
  prikNieuw,
  prikTaak,
  zetAfgevinkt,
  type Plek,
  type Speld,
  type Todofoto,
} from '@/modules/todos';
import { useAsync } from '@/shared/ui';

/** Wat er op het scherm gebeurt: niets, een nieuwe plek, een open speld, of een speld die een andere plek krijgt. */
export type Stand =
  | { readonly soort: 'rust' }
  | { readonly soort: 'nieuw'; readonly plek: Plek }
  | { readonly soort: 'open'; readonly taakId: string }
  | { readonly soort: 'verplaats'; readonly taakId: string };

type Uitkomst = { readonly ok: true } | { readonly ok: false; readonly melding: string };
export interface Blad {
  readonly foto: Todofoto;
  readonly spelden: readonly Speld[];
}

const RUST: Stand = { soort: 'rust' };

async function laadBlad(userId: string, fotoId: string): Promise<Blad | null> {
  const [fotos, spelden] = await Promise.all([fetchTodofotos(userId), fetchSpelden(fotoId)]);
  const foto = fotos.find((f) => f.id === fotoId);
  return foto === undefined ? null : { foto, spelden };
}

/** De stand en de handelingen van het scherm met één foto — QS8-901. */
export function useFotoblad(userId: string | null, fotoId: string) {
  const blad = useAsync(userId === null ? null : () => laadBlad(userId, fotoId), [userId, fotoId]);
  const [stand, setStand] = useState<Stand>(RUST);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);

  async function voer(handeling: () => Promise<Uitkomst>, daarna: Stand) {
    if (bezig) return;
    setBezig(true);
    const uit = await handeling();
    setBezig(false);
    setMelding(uit.ok ? null : uit.melding);
    if (uit.ok) setStand(daarna);
    // Ook na een fout: bij een nieuw actiepunt kan de taak er al staan.
    blad.herlaad();
  }

  const prik = (taakId: string, plek: Plek) =>
    void voer(() => prikTaak({ taakId, userId: userId ?? '' }, fotoId, plek), { soort: 'open', taakId });

  return {
    ...blad,
    stand,
    bezig,
    melding,
    rust: () => setStand(RUST),
    kies: (taakId: string) => setStand({ soort: 'open', taakId }),
    verplaats: (taakId: string) => setStand({ soort: 'verplaats', taakId }),
    tik: (plek: Plek) => (stand.soort === 'verplaats' ? prik(stand.taakId, plek) : setStand({ soort: 'nieuw', plek })),
    nieuw: (tekst: string) => {
      if (stand.soort === 'nieuw') void voer(() => prikNieuw(userId ?? '', tekst, fotoId, stand.plek), RUST);
    },
    bestaand: (taakId: string) => {
      if (stand.soort === 'nieuw') prik(taakId, stand.plek);
    },
    wissel: (speld: Speld) => void voer(() => zetAfgevinkt(speld.taakId, !speld.af), stand),
    losmaken: (taakId: string) => void voer(() => haalVanFoto(taakId), RUST),
  };
}
