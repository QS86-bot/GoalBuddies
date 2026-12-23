/**
 * QS8-1006: `domutils` en `css-what` staan in `NAGEKEKEN` als "niet in de
 * bundel". Dat klopt alleen zolang niemand `react-native-svg/css` (of het pakket
 * eronder) importeert. Zo'n import verandert geen advisory, dus
 * `audit:controle` blijft dan groen. Deze test niet.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));

const VERBODEN =
  /(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)['"](?:react-native-svg\/[^'"]*css[^'"]*|css-select|css-what|domutils)(?:\/[^'"]*)?['"]/i;

function bronnen(map: string): string[] {
  return readdirSync(join(WORTEL, map), { recursive: true, encoding: 'utf8' })
    .filter((pad) => /\.[cm]?[jt]sx?$/.test(pad))
    .map((pad) => join(map, pad));
}

describe('de SVG-CSS-route komt niet in de app', () => {
  it('herkent elke importvorm, en laat de gewone import met rust', () => {
    for (const regel of [
      "import { SvgCss } from 'react-native-svg/css';",
      "const m = await import('react-native-svg/css');",
      "const m = require('react-native-svg/src/css/css');",
      "import 'react-native-svg/css';",
      "export * from 'react-native-svg/css';",
      "import cssSelect from 'css-select';",
      "import { findAll } from 'domutils';",
    ]) {
      expect(regel).toMatch(VERBODEN);
    }
    expect("import Svg, { Path } from 'react-native-svg';").not.toMatch(VERBODEN);
  });

  it('wordt nergens in src/ of app/ geïmporteerd', () => {
    const bestanden = [...bronnen('src'), ...bronnen('app')];
    expect(bestanden.length).toBeGreaterThan(100);
    const treffers = bestanden.filter((pad) => VERBODEN.test(readFileSync(join(WORTEL, pad), 'utf8')));
    expect(treffers).toEqual([]);
  });
});
