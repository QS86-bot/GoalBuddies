import { resolve } from 'node:path';

import { bestandenMetDsn, HERBOUW } from './dsn';

/**
 * Rood vóór de eerste browser als een genoemde testexport een Sentry-DSN draagt — QS8-1057.
 *
 * ⚠️ **Alleen genoemde mappen (`*_EXPORT`).** Een `dist` die niemand noemde kan van een gewone bouw of
 *    deploy zijn; die maakt de poort niet rood. De tests zelf laden hem dan niet en melden ONGEMETEN
 *    (`dsnReden()` in elke export-opzoeking). Draait als `globalSetup` van de groep `browser`.
 */

const WORTEL = resolve(import.meta.dirname, '..', '..');

export default function setup(): void {
  const mappen = Object.entries(process.env)
    .filter(([naam, waarde]) => naam.endsWith('_EXPORT') && waarde)
    .map(([, waarde]) => resolve(WORTEL, waarde!));
  const fout = [...new Set(mappen)].flatMap((map) => bestandenMetDsn(map));
  if (fout.length === 0) return;
  throw new Error(`Een Sentry-DSN staat in een testexport:\n  ${fout.join('\n  ')}\n${HERBOUW}`);
}
