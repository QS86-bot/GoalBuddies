import type { Dataset } from './nepserver';
import { kern } from './wereld/kern';
import { deel as groepMensen } from './wereld/groep-mensen';
import { deel as profielOverig } from './wereld/profiel-overig';
import { deel as vandaagDoelen } from './wereld/vandaag-doelen';

/**
 * De wereld van een actieve gebruiker — QS8-1043: de kern (`./wereld/kern.ts`) plus wat de schermen per deel nodig
 * hebben. Een tabel die in meer delen staat, krijgt de rijen van alle delen; een RPC die in meer delen staat, het
 * antwoord van het laatste deel.
 */
function voegSamen(...delen: Dataset[]): Dataset {
  const tabellen: Record<string, Dataset['tabellen'][string]> = {};
  const rpc: Record<string, unknown> = {};
  for (const d of delen) {
    for (const [naam, rijen] of Object.entries(d.tabellen)) tabellen[naam] = [...(tabellen[naam] ?? []), ...rijen];
    Object.assign(rpc, d.rpc);
  }
  return { tabellen, rpc };
}

export function actieveWereld(): Dataset {
  return voegSamen(kern(), vandaagDoelen(), groepMensen(), profielOverig());
}
