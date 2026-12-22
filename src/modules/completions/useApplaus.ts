import { useCallback, useEffect, useRef, useState } from 'react';

import { applausMelding, APPLAUS_PER_OPVRAAG, fetchApplaus, geefApplaus } from './applaus';
import { groepeerApplaus, type ApplausSoort } from './applaus-schemas';
import { metEigenSoort, nieuwePorties } from './applaus-weergave';

/**
 * Het applaus bij de berichten in beeld — QS8-932.
 *
 * ⚠️ **Eén opvraag per portie nieuwe voltooiingen en niet één per bericht** (regel 12). Een voltooiing die al gezien is
 *    wordt niet opnieuw gevraagd, ook niet na een mislukte opvraag: de chat werkt door en de volgende pagina probeert
 *    alleen wat nieuw is.
 *
 * ⚠️ **Optimistisch aanzetten, terugzetten bij weigering.** Een knop die pas na de server aanspringt voelt stuk; één die
 *    blijft staan na een weigering liegt. `already` komt als gelukt terug uit `geefApplaus()`, dus die klopt.
 */

export type ApplausBeschikbaar = 'laden' | 'klaar' | 'fout';

export interface ApplausStand {
  readonly beschikbaar: ApplausBeschikbaar;
  /** De soorten die ík gaf, per voltooiing. */
  readonly eigen: ReadonlyMap<string, ReadonlySet<ApplausSoort>>;
  /** Wie de ontvanger applaus gaf, per voltooiing. Alleen gevuld voor mijn eigen voltooiingen (RLS). */
  readonly gevers: ReadonlyMap<string, readonly string[]>;
  /** Voltooiingen met een verzoek onderweg. */
  readonly bezig: ReadonlySet<string>;
  /** De melding van de laatste weigering. */
  readonly fout: string | null;
  readonly geef: (completionId: string, soort: ApplausSoort) => void;
}

type EigenSetter = (b: (oud: ReadonlyMap<string, ReadonlySet<ApplausSoort>>) => ReadonlyMap<string, ReadonlySet<ApplausSoort>>) => void;

/** Geven met optimistisch aanzetten; apart van het ophalen zodat beide hooks onder de vijftig regels blijven (regel 15). */
function useGeven(groupId: string, setEigen: EigenSetter) {
  const [bezig, setBezig] = useState<ReadonlySet<string>>(new Set());
  const [fout, setFout] = useState<string | null>(null);

  const geef = useCallback(
    (completionId: string, soort: ApplausSoort) => {
      setFout(null);
      setEigen((oud) => metEigenSoort(oud, completionId, soort, true));
      setBezig((oud) => new Set(oud).add(completionId));
      void geefApplaus({ completionId, groupId, soort }).then((uitkomst) => {
        setBezig((oud) => {
          const rest = new Set(oud);
          rest.delete(completionId);
          return rest;
        });
        if (uitkomst.ok) return;
        setEigen((oud) => metEigenSoort(oud, completionId, soort, false));
        setFout(uitkomst.melding || applausMelding(undefined));
      });
    },
    [groupId, setEigen],
  );

  return { bezig, fout, geef };
}

export function useApplaus(
  userId: string | null,
  groupId: string,
  completionIds: readonly (string | null)[],
): ApplausStand {
  const [beschikbaar, setBeschikbaar] = useState<ApplausBeschikbaar>('laden');
  const [eigen, setEigen] = useState<ReadonlyMap<string, ReadonlySet<ApplausSoort>>>(new Map());
  const [gevers, setGevers] = useState<ReadonlyMap<string, readonly string[]>>(new Map());
  const gezien = useRef<Set<string>>(new Set());
  const sleutel = completionIds.join('|');

  useEffect(() => {
    if (userId === null) return;
    const porties = nieuwePorties(completionIds, gezien.current, APPLAUS_PER_OPVRAAG);
    for (const portie of porties) for (const id of portie) gezien.current.add(id);

    let levend = true;
    (async () => {
      for (const portie of porties) {
        const uitkomst = await fetchApplaus(portie);
        if (!levend) return;
        if (!uitkomst.ok) {
          setBeschikbaar('fout');
          continue;
        }
        const per = groepeerApplaus(uitkomst.waarde, userId);
        setEigen((oud) => new Map([...oud, ...[...per].map(([id, p]) => [id, p.eigen] as const)]));
        setGevers((oud) => new Map([...oud, ...[...per].map(([id, p]) => [id, p.gevers] as const)]));
        setBeschikbaar((nu) => (nu === 'fout' ? nu : 'klaar'));
      }
    })();
    return () => {
      levend = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sleutel` is de inhoud van `completionIds`; de array zelf is elke render nieuw.
  }, [userId, sleutel]);

  const geven = useGeven(groupId, setEigen);

  return { beschikbaar, eigen, gevers, ...geven };
}
