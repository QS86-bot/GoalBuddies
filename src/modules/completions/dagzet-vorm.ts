/**
 * Welke groep een nieuwe Dagzet mag lezen, als vorm — QS8-956.
 *
 * ⚠️ Dit is het scherm en niet de grens. De database weigert een groep waar de schrijver geen ja gaf (0371) en beslist bij
 *    elke lezing opnieuw; deze functie bepaalt alleen wat er te kiezen valt.
 *
 * ⚠️ Importeert niets met een netwerk erachter, zodat de regels los te toetsen zijn.
 */
export interface Dagzetgroep {
  readonly groupId: string;
  readonly naam: string;
}

/** De opgeslagen keuze. `null` als geheel: nog nooit gekozen. `groupId: null`: gekozen voor alleen ik. */
export interface Dagzetvoorkeur {
  readonly groupId: string | null;
}

interface Groepsantwoord {
  readonly groupId: string;
  readonly groepsnaam: string;
  readonly antwoord: 'ja' | 'nee' | null;
  readonly kanVragen: boolean;
}

export type Dagzetkeuze =
  /** Er is niets te kiezen. `kanAan`: er is wel een groep waar je alsnog ja zou kunnen zeggen. */
  | { readonly stand: 'geen-groep'; readonly kanAan: boolean }
  /** Nog niet gekozen, of de gekozen groep kan het niet meer lezen: opnieuw vragen, niets voorgeselecteerd. */
  | { readonly stand: 'kiezen'; readonly groepen: readonly Dagzetgroep[] }
  | { readonly stand: 'gekozen'; readonly groepen: readonly Dagzetgroep[]; readonly groep: Dagzetgroep | null };

export function dagzetkeuze(voorkeur: Dagzetvoorkeur | null, antwoorden: readonly Groepsantwoord[]): Dagzetkeuze {
  const groepen = antwoorden
    .filter((g) => g.kanVragen && g.antwoord === 'ja')
    .map((g) => ({ groupId: g.groupId, naam: g.groepsnaam }));
  if (groepen.length === 0) {
    return { stand: 'geen-groep', kanAan: antwoorden.some((g) => g.kanVragen) };
  }
  if (voorkeur === null) return { stand: 'kiezen', groepen };
  if (voorkeur.groupId === null) return { stand: 'gekozen', groepen, groep: null };
  const groep = groepen.find((g) => g.groupId === voorkeur.groupId);
  return groep === undefined ? { stand: 'kiezen', groepen } : { stand: 'gekozen', groepen, groep };
}

interface Zetrij {
  readonly id: string;
  readonly local_date: string;
}

/**
 * De Dagzetten van deze week met de gedeelde van de laatste zeven dagen erbij, nieuwste dag eerst (M8, besluit Quinten 23-12-2026).
 *
 * ⚠️ Een rij van deze week gaat voor: die is na het terugtrekken als eerste ververst.
 */
export function metGedeelde<T extends Zetrij>(dezeWeek: readonly T[], gedeeld: readonly T[]): readonly T[] {
  const bekend = new Set(dezeWeek.map((z) => z.id));
  return [...dezeWeek, ...gedeeld.filter((z) => !bekend.has(z.id))].sort((a, b) =>
    a.local_date < b.local_date ? 1 : a.local_date > b.local_date ? -1 : 0,
  );
}
