import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { bestandenMetSleutel, sleutelUit, standaardDsnUit } from '../../scripts/dsn-controle.mjs';
import { bouwIsOuderDanBron } from '../../scripts/prerender-controle.mjs';

/**
 * Geen browsertest op een export met de Sentry-DSN — QS8-1057.
 *
 * ⚠️ **Waarom.** `src/lib/env.ts` heeft een standaard-DSN, dus een export zonder
 *    `EXPO_PUBLIC_SENTRY_DSN=''` draagt hem. De browsertests breken verzoeken naar buiten af, maar
 *    📏 op 23-12-2026 glipte in een van drie volle runs toch een verbinding naar de ingest van Sentry
 *    langs `context.route`. In CI is het netwerk open en heet zo'n gebeurtenis `production`.
 *    Niet op de onderschepping rekenen dus: de sleutel hoort niet in de export te staan.
 *
 * Draait als `globalSetup` van de groep `browser`, vóór de eerste browser start.
 */

const WORTEL = resolve(import.meta.dirname, '..', '..');

/** De exportmappen die een browsertest kan laden: elke `*_EXPORT`, en `dist` als die vers is. */
export function testexports(omgeving: Readonly<Record<string, string | undefined>>, wortel = WORTEL): string[] {
  const genoemd = Object.entries(omgeving)
    .filter(([naam, waarde]) => naam.endsWith('_EXPORT') && waarde)
    .map(([, waarde]) => resolve(wortel, waarde!));
  // Zonder naam pakken de tests `dist`, en slaan ze een verouderde over (`zoekExport`).
  const dist = join(wortel, 'dist');
  const vers = bestaat(join(dist, 'index.html')) && bouwIsOuderDanBron(dist) <= 0;
  return [...new Set(vers ? [...genoemd, dist] : genoemd)];
}

/** De bestanden in `mappen` waar de sleutel van de standaard-DSN letterlijk in staat. */
export function exportsMetDsn(mappen: readonly string[], envBron: string): string[] {
  const sleutel = sleutelUit(standaardDsnUit(envBron));
  // Zonder sleutel meet dit niets; een hernoemde constante mag dat niet stil doen.
  if (sleutel === null) throw new Error('STANDAARD_SENTRY_DSN niet gevonden in src/lib/env.ts');
  return mappen.filter(bestaat).flatMap((map) =>
    bestandenMetSleutel(
      sleutel,
      readdirSync(map, { recursive: true, encoding: 'utf8' })
        .filter((naam) => /\.(js|html)$/.test(naam))
        .map((naam) => ({ pad: join(map, naam), inhoud: readFileSync(join(map, naam), 'utf8') })),
    ),
  );
}

function bestaat(pad: string): boolean {
  return statSync(pad, { throwIfNoEntry: false }) !== undefined;
}

export default function setup(): void {
  const fout = exportsMetDsn(testexports(process.env), readFileSync(join(WORTEL, 'src', 'lib', 'env.ts'), 'utf8'));
  if (fout.length === 0) return;
  throw new Error(
    `De Sentry-DSN staat in een testexport:\n  ${fout.join('\n  ')}\n` +
      "Bouw opnieuw met een lege DSN: EXPO_PUBLIC_SENTRY_DSN='' npm run build",
  );
}
