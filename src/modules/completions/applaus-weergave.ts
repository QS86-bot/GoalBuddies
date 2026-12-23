import type { ApplausSoort } from './applaus-schemas';

/**
 * De pure helpers onder `useApplaus` — QS8-932. Een eigen bestand zonder React, zodat de naad tussen "berichten in de
 * chat" en "applausrijen uit de database" zonder scherm te toetsen is.
 */

/**
 * De voltooiingen die nog niet opgehaald zijn, in porties die `fetchApplaus()` aanneemt.
 *
 * ⚠️ Een portie per opvraag en geen verzoek per bericht (regel 12). Een pagina chat is vijftig berichten, dus meestal
 *    is dit één portie.
 */
export function nieuwePorties(
  completionIds: readonly (string | null)[],
  gezien: ReadonlySet<string>,
  grootte: number,
): readonly (readonly string[])[] {
  const nieuw = [...new Set(completionIds)].filter((id): id is string => id !== null && !gezien.has(id));
  const porties: string[][] = [];
  for (let i = 0; i < nieuw.length; i += grootte) {
    porties.push(nieuw.slice(i, i + grootte));
  }
  return porties;
}

/** Een kopie van de eigen soorten met één soort erbij of eraf; de oude map blijft ongemoeid (React-state). */
export function metEigenSoort(
  eigen: ReadonlyMap<string, ReadonlySet<ApplausSoort>>,
  completionId: string,
  soort: ApplausSoort,
  aan: boolean,
): ReadonlyMap<string, ReadonlySet<ApplausSoort>> {
  const soorten = new Set(eigen.get(completionId) ?? []);
  if (aan) soorten.add(soort);
  else soorten.delete(soort);
  return new Map(eigen).set(completionId, soorten);
}

/** De namen van de gevers; een onbekende (nooit in dit gesprek gezien) krijgt de neutrale vervanging. */
export function geverNamen(
  gevers: readonly string[],
  namen: ReadonlyMap<string, string>,
  onbekend: string,
): readonly string[] {
  return gevers.map((id) => {
    const naam = (namen.get(id) ?? '').trim();
    return naam === '' ? onbekend : naam;
  });
}
