import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { fetchGroepskaartSignalen, type Groepssignalen, type KaartLid } from '@/modules/buddies';
import { useAsyncMetTerugval } from '@/shared/ui';

import { isNieuw } from './gezien';

export interface Kaartsignaal {
  readonly leden: readonly KaartLid[];
  readonly nieuwInChat: boolean;
  readonly applaus: boolean;
}

const GEEN: ReadonlyMap<string, Groepssignalen> = new Map();

/**
 * De signalen voor alle groepskaarten in één aanroep — QS8-1065 (K35).
 *
 * ⚠️ De gezien-stand staat lokaal en wordt bij elke terugkeer naar het tabblad opnieuw gelezen: dit scherm blijft
 *    gemonteerd terwijl je in de chat zit. Tijdens het laden en bij een fout is de kaart zoals zonder signalen.
 */
export function useKaartsignalen(groupIds: readonly string[]): ReadonlyMap<string, Kaartsignaal> {
  const [, setRonde] = useState(0);
  useFocusEffect(useCallback(() => setRonde((n) => n + 1), []));

  const signalen = useAsyncMetTerugval(
    groupIds.length === 0 ? null : () => fetchGroepskaartSignalen(groupIds),
    GEEN,
    [groupIds.join('|')],
  );

  return new Map(
    [...signalen].map(([id, s]) => [
      id,
      {
        leden: s.leden,
        nieuwInChat: isNieuw('chat', id, s.laatsteBerichtOp),
        applaus: isNieuw('applaus', id, s.laatsteApplausOp),
      },
    ]),
  );
}
