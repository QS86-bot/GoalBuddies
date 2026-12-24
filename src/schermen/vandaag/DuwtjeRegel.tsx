import { dagenOverInCyclus } from '@/shared/time';
import { Body } from '@/shared/ui';

import { duwtjeZin } from './duwtje-vorm';
import type { useVandaag } from './useVandaag';

/** Het duwtje, alleen zolang er deze week nog iets open staat — QS8-1062. */
export function DuwtjeRegel({ v }: { readonly v: ReturnType<typeof useVandaag> }) {
  const open = v.weekdoelen.filter((w) => w.status === 'todo');
  if (v.loading || open.length === 0 || v.cyclus === null || v.vandaagLokaal === null) return null;

  const heeftVloer = open.some((w) => Boolean(w.floor_text));
  return <Body muted>{duwtjeZin(v.vandaagLokaal, dagenOverInCyclus(v.cyclus, v.vandaagLokaal), heeftVloer)}</Body>;
}
