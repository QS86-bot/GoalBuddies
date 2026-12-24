import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * /beoordelen bladert: "Vorige" en "Volgende" zijn een paar en wijzen elk een kant op — QS8-1061 (aanvulling van
 * Orchestrator B op punt 11).
 *
 * ⚠️ Punt 11 hernoemde "Meer laden" naar "Volgende", want de knop vervangt de pagina en voegt niets toe. De pijl omlaag
 *    hoorde bij de oude naam: die belooft meer eronder. Het spiegelbeeld van `arrow-left` bij "Vorige" is `arrow-right`.
 *    Zelfde vorm als `pictogramknoppen-qs8-912.test.ts`: de naad is waar het scherm de knop aanroept.
 */
const BRON = readFileSync(join(__dirname, '../../app/beoordelen.tsx'), 'utf8');

/** Het symbool van de `<Button …>` waarvan de tekst deze sleutel is. */
function symboolBij(sleutel: string): string | null {
  const blokken = BRON.split('<Button ').slice(1).map((b) => b.slice(0, b.indexOf('</Button>')));
  const blok = blokken.find((b) => b.includes(`t('${sleutel}')`));
  return /symbool="([^"]+)"/.exec(blok ?? '')?.[1] ?? null;
}

describe('/beoordelen: de bladerknoppen', () => {
  it('"Vorige" wijst naar links en "Volgende" naar rechts', () => {
    expect(symboolBij('beoordelen.vorige')).toBe('arrow-left');
    expect(symboolBij('beoordelen.meer_laden')).toBe('arrow-right');
  });
});
