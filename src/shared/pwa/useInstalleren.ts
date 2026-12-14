import { useCallback, useSyncExternalStore } from 'react';

import {
  maakInstallatiebron,
  type Installatiebron,
  type Installatiemomentopname,
  type Installatieuitkomst,
} from './installatiebron';
import { huidigeOmgeving, installatieweergave, type Installatieweergave } from './installatie';

/** Eén bron voor de hele app; `null` buiten een browser. */
const bron: Installatiebron | null =
  typeof window === 'undefined' ? null : maakInstallatiebron(window);

// ⚠️ Luisteren begint bij het laden van deze module en niet pas in een effect: Chrome vuurt het event zodra het
//    manifest is gecontroleerd, en op een trage telefoon kan dat vóór de eerste commit zijn (code-critic, QS8-915).
bron?.start();

const LEEG: Installatiemomentopname = { aanbod: false, geinstalleerd: false };

/** Begint te luisteren naar het aanbod van de browser. Aanroepen vanuit `RootLayout`, vroeg. */
export function vangInstallatieaanbod(): () => void {
  return bron === null ? () => undefined : bron.start();
}

/**
 * De weergave en de knopactie voor deze browser — QS8-915.
 *
 * `weergave` is `null` buiten web: op native is er niets te installeren.
 */
export function useInstalleren(): {
  readonly weergave: Installatieweergave | null;
  readonly installeer: () => Promise<Installatieuitkomst>;
} {
  const stand = useSyncExternalStore(
    bron?.abonneer ?? (() => () => undefined),
    () => bron?.momentopname() ?? LEEG,
    () => LEEG,
  );
  const omgeving = huidigeOmgeving();
  const installeer = useCallback(
    () => bron?.installeer() ?? Promise.resolve<Installatieuitkomst>('geen-aanbod'),
    [],
  );
  return { weergave: omgeving === null ? null : installatieweergave(omgeving, stand), installeer };
}
