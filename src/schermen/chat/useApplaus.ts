import { useCallback, useMemo, useState } from 'react';

import {
  APPLAUS_PER_OPVRAAG,
  applausMelding,
  fetchApplaus,
  geefApplaus,
  groepeerApplaus,
  metEigenSoort,
  nieuwePorties,
  type ApplausRij,
  type ApplausSoort,
} from '@/modules/completions';
import { useAsync } from '@/shared/ui';

/**
 * Het applaus bij de berichten in beeld — QS8-932.
 *
 * ⚠️ **`useAsync` en geen eigen `levend`-vlag, en daarom woont deze hook in de schermlaag.** De datalaag mag niets uit
 *    `src/shared/ui` importeren (QS8-207), en in `src/modules/completions` had hij een eenentwintigste vlag nodig gehad
 *    (levend:controle). Dat vraagt één ruil: elke beurt vraagt het applaus van **alle** voltooiingen in beeld opnieuw op,
 *    niet alleen van de nieuwe. Wat er staat wordt daardoor afgeleid uit één antwoord in plaats van samengevoegd met
 *    eerdere antwoorden. Het blijven porties van {@link APPLAUS_PER_OPVRAAG} (regel 12), en `useAsync` houdt de vorige
 *    uitslag vast tot de nieuwe er is, dus de knoppen knipperen niet.
 *
 * ⚠️ **Optimistisch aanzetten, terugzetten bij weigering.** Een knop die pas na de server aanspringt voelt stuk; één die
 *    blijft staan na een weigering liegt. `already` komt als gelukt terug uit `geefApplaus()`, dus die klopt.
 */

export type ApplausBeschikbaar = 'laden' | 'klaar' | 'fout';

export interface ApplausStand {
  readonly beschikbaar: ApplausBeschikbaar;
  /** De soorten die ík gaf, per voltooiing. */
  readonly eigen: ReadonlyMap<string, ReadonlySet<ApplausSoort>>;
  /** Wie de ontvanger applaus gaf, per voltooiing. Alleen gevuld voor mijn eigen voltooiingen. */
  readonly gevers: ReadonlyMap<string, readonly string[]>;
  /** Voltooiingen met een verzoek onderweg. */
  readonly bezig: ReadonlySet<string>;
  /** De melding van de laatste weigering. */
  readonly fout: string | null;
  readonly geef: (completionId: string, soort: ApplausSoort) => void;
}

type Soorten = ReadonlyMap<string, ReadonlySet<ApplausSoort>>;

/** Alle voltooiingen in beeld, per portie opgevraagd. Een mislukte portie maakt de stand `fout`; de rest telt mee. */
async function haalApplaus(completionIds: readonly (string | null)[]): Promise<{ rijen: ApplausRij[]; fout: boolean }> {
  const rijen: ApplausRij[] = [];
  let fout = false;
  for (const portie of nieuwePorties(completionIds, new Set(), APPLAUS_PER_OPVRAAG)) {
    const uitkomst = await fetchApplaus(portie);
    if (uitkomst.ok) rijen.push(...uitkomst.waarde);
    else fout = true;
  }
  return { rijen, fout };
}

/** Geven met optimistisch aanzetten; apart van het ophalen zodat beide hooks onder de vijftig regels blijven (regel 15). */
function useGeven(groupId: string) {
  const [extra, setExtra] = useState<Soorten>(new Map());
  const [bezig, setBezig] = useState<ReadonlySet<string>>(new Set());
  const [fout, setFout] = useState<string | null>(null);

  const geef = useCallback(
    (completionId: string, soort: ApplausSoort) => {
      setFout(null);
      setExtra((oud) => metEigenSoort(oud, completionId, soort, true));
      setBezig((oud) => new Set(oud).add(completionId));
      void geefApplaus({ completionId, groupId, soort }).then((uitkomst) => {
        setBezig((oud) => {
          const rest = new Set(oud);
          rest.delete(completionId);
          return rest;
        });
        if (uitkomst.ok) return;
        setExtra((oud) => metEigenSoort(oud, completionId, soort, false));
        setFout(uitkomst.melding || applausMelding(undefined));
      });
    },
    [groupId],
  );

  return { extra, bezig, fout, geef };
}

/** De server-uitslag plus wat ik in deze sessie optimistisch aanzette. */
function voegSamen(server: Soorten, extra: Soorten): Soorten {
  const uit = new Map(server);
  for (const [id, soorten] of extra) uit.set(id, new Set([...(server.get(id) ?? []), ...soorten]));
  return uit;
}

export function useApplaus(
  userId: string | null,
  groupId: string,
  completionIds: readonly (string | null)[],
): ApplausStand {
  const sleutel = completionIds.join('|');
  // ⚠️ `sleutel` en niet de array: die is elke render nieuw.
  const { data, error } = useAsync(userId === null ? null : () => haalApplaus(completionIds), [userId, sleutel]);
  const { extra, ...geven } = useGeven(groupId);

  const per = useMemo(
    () => (data === undefined || userId === null ? new Map() : groepeerApplaus(data.rijen, userId)),
    [data, userId],
  );
  const eigen = useMemo(
    () => voegSamen(new Map([...per].map(([id, p]) => [id, p.eigen] as const)), extra),
    [per, extra],
  );
  const gevers = useMemo(() => new Map([...per].map(([id, p]) => [id, p.gevers] as const)), [per]);
  const beschikbaar: ApplausBeschikbaar =
    error !== null || data?.fout === true ? 'fout' : data === undefined ? 'laden' : 'klaar';

  return { beschikbaar, eigen, gevers, ...geven };
}
