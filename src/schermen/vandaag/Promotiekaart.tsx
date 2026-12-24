import { useProefplankaart } from '@/schermen/proefplan';

import { useBeginschermbanner } from './Beginschermbanner';
import { kiesPromotie } from './promotie-vorm';
import { useVragenlijstkaart } from './Vragenlijstkaart';

/** De ene promotiekaart van Vandaag — QS8-1062. Elke hook houdt zijn eigen voorwaarde; hier wordt gekozen. */
export function Promotiekaart() {
  const kaarten = {
    proefplan: useProefplankaart(),
    vragenlijst: useVragenlijstkaart(),
    beginscherm: useBeginschermbanner(),
  };
  const keuze = kiesPromotie({
    proefplan: kaarten.proefplan !== null,
    vragenlijst: kaarten.vragenlijst !== null,
    beginscherm: kaarten.beginscherm !== null,
  });
  return keuze === null ? null : kaarten[keuze];
}
