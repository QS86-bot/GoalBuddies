import { dagenOverInCyclus } from '@/shared/time';
import { Body } from '@/shared/ui';

import { duwtjeZin } from './duwtje-vorm';
import type { useVandaag } from './useVandaag';

/**
 * Het duwtje, alleen zolang er deze week nog iets open staat — QS8-1062.
 *
 * ⚠️ **Niet in de coulance — QS8-1100, besluit Quinten (optie 1).** Dan tonen de kop en de kaarten de vorige week, en
 *    de zin "Nog N dagen in je week" telt de lopende: drie verwijzingen naar twee weken. De coulancekaart bovenaan zegt
 *    al dat de vorige week nog even doorloopt; er komt geen eigen zin voor in de plaats.
 */
export function DuwtjeRegel({ v }: { readonly v: ReturnType<typeof useVandaag> }) {
  const open = v.weekdoelen.filter((w) => w.status === 'todo');
  if (v.loading || v.coulance || open.length === 0 || v.cyclus === null || v.vandaagLokaal === null) return null;

  const heeftVloer = open.some((w) => Boolean(w.floor_text));
  return <Body muted>{duwtjeZin(v.vandaagLokaal, dagenOverInCyclus(v.cyclus, v.vandaagLokaal), heeftVloer)}</Body>;
}
