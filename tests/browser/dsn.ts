import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { bestandenMetSleutel, sleutelUit, standaardDsnUit } from '../../scripts/dsn-controle.mjs';

/**
 * Draagt een export een Sentry-DSN? — QS8-1057.
 *
 * ⚠️ **Waarom.** `src/lib/env.ts` heeft een standaard-DSN, dus een export zonder
 *    `EXPO_PUBLIC_SENTRY_DSN=''` draagt hem. De browsertests breken verzoeken naar buiten af, maar
 *    📏 op 23-12-2026 glipte in een van drie volle runs toch een verbinding naar de ingest van Sentry
 *    langs `context.route`. In CI is het netwerk open en heet zo'n gebeurtenis `production`.
 *    Niet op de onderschepping rekenen dus: er hoort geen DSN in de export te staan.
 */

const WORTEL = resolve(import.meta.dirname, '..', '..');

/** Elke DSN van Sentry zelf, ook een eigen uit `.env`. Een DSN van een zelf gehoste Sentry ziet hij niet. */
const SENTRY_DSN = /https:\/\/[0-9a-f]{32}@[a-z0-9.-]*sentry\.io\/\d+/;

/** De bestanden in `map` met de sleutel van de standaard-DSN of met een andere Sentry-DSN. */
export function bestandenMetDsn(map: string, envBron = readFileSync(join(WORTEL, 'src', 'lib', 'env.ts'), 'utf8')): string[] {
  const sleutel = sleutelUit(standaardDsnUit(envBron));
  // Zonder sleutel meet dit niets; een hernoemde constante mag dat niet stil doen.
  if (sleutel === null) throw new Error('STANDAARD_SENTRY_DSN niet gevonden in src/lib/env.ts');
  if (statSync(map, { throwIfNoEntry: false })?.isDirectory() !== true) return [];
  const bestanden = readdirSync(map, { recursive: true, encoding: 'utf8' })
    .map((naam) => join(map, naam))
    .filter((pad) => /\.(js|html)$/.test(pad) && statSync(pad).isFile())
    .map((pad) => ({ pad, inhoud: readFileSync(pad, 'utf8') }));
  const standaard = bestandenMetSleutel(sleutel, bestanden);
  return bestanden.filter(({ pad, inhoud }) => standaard.includes(pad) || SENTRY_DSN.test(inhoud)).map(({ pad }) => pad);
}

/**
 * De herstelopdracht. ⚠️ `--clear` is nodig: de Metro-cache kijkt niet naar `EXPO_PUBLIC_*`
 * (QS8-837), dus een gewone herbouw houdt de oude DSN.
 */
export const HERBOUW =
  "Bouw opnieuw met een lege DSN en zonder cache: EXPO_PUBLIC_SENTRY_DSN='' npx expo export --platform web --clear && node scripts/sw-lijst.mjs dist\n" +
  '(Windows: zet een lege regel EXPO_PUBLIC_SENTRY_DSN= in .env en draai dezelfde opdracht zonder het voorvoegsel.)';

/** Waarom een browsertest deze export niet mag laden, of `null`. */
export function dsnReden(map: string): string | null {
  const [eerste] = bestandenMetDsn(map);
  return eerste === undefined ? null : `er staat een Sentry-DSN in ${eerste}, dus testfouten kunnen als productiefout in Sentry komen. ${HERBOUW}`;
}
