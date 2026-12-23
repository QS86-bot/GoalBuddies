import { nepprofiel } from '../../tests/browser/nep-app';

import type { Rij } from './nepserver';

/** Een profielrij met elke kolom van `mijn_profiel` (via `nepprofiel()`), met een naam en wat er afwijkt. */
export function profielVan(wie: string, naam: string, extra: Rij = {}): Rij {
  return { ...nepprofiel(wie), display_name: naam, ...extra };
}
