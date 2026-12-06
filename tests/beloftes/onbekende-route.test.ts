import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * Een onbekend adres valt onder `RootLayout`, net als elke andere route — QS8-825.
 *
 * ⚠️ **De belofte is "een onbekend adres geeft geen React-fout #418".** De server
 *    geeft voor zo'n adres via de `.htaccess` de `index.html` terug: de
 *    Suspense-grens van de root-layout met de lege achtergrond van `Shell`
 *    (QS8-740). De eerste clientronde moet daar precies op passen. Dat doet hij
 *    alleen als de not-found-route ónder `RootLayout` en dus onder de
 *    hydratiepoort van `Shell` staat.
 *
 * 📏 De toestand ervóór (06-12-2026, live en op een lokale export van
 *    `origin/main` `a607bd4a`): zonder eigen `app/+not-found.tsx` gebruikt
 *    expo-router zijn systeemroute `expo-router/build/views/Unmatched.js`
 *    (`generated` en `internal`). Die tekent hij **buiten** `RootLayout` en in
 *    `NoSSR`, dus de eerste clientronde was `<div id="root"><div></div></div>`
 *    zonder Suspense-grens en zonder `Shell`. `/groepen` en `/iets/onbekends-xyz`
 *    gaven 1× #418 per lading, in nl-NL en in en-US.
 *
 * ⚠️ **Wat deze toets vraagt, vraagt hij aan expo-router zelf**, en niet aan een
 *    bestandslijst: `getRoutes()` van de geïnstalleerde versie bouwt de boom uit
 *    de bestanden in `app/`. Verandert expo-router waar een eigen `+not-found`
 *    terechtkomt, dan wordt dit rood en niet stil groen. De modules zelf worden
 *    niet geladen (dat zou `react-native` vragen, en dat draait niet onder
 *    vitest-node): elke route krijgt een lege component.
 *
 * ⚠️ **Wat dit niet bewijst:** de hydratie zelf. Die meet
 *    `tests/browser/onbekende-route.test.ts` op een echte export, in een echte
 *    Chromium.
 *
 * IJKING — met de hand gedraaid op 06-12-2026, mutatie per grendel:
 *   M1 `app/+not-found.tsx` weggehaald → beide toetsen rood; toets 1 op
 *      `expo-router/build/views/Unmatched.js`.
 *   M2 `app/+not-found.tsx` verplaatst naar `app/(tabs)/+not-found.tsx` → toets 1
 *      rood met `Received: "expo-router/build/views/Unmatched.js"`: de wortel valt
 *      weer op de systeemroute terug (toets 2 ook, het bestand staat er niet).
 *   M3 de standaardexport in `app/+not-found.tsx` hernoemd naar een benoemde
 *      export → toets 2 rood; ook als de oude regel als commentaar blijft staan
 *      (`// export default function …`), want de bron wordt eerst geknipt.
 */

const APP = join(__dirname, '..', '..', 'app');
const vraag = createRequire(__filename);

interface Routeknoop {
  readonly route: string;
  readonly contextKey: string;
  readonly generated?: boolean;
  readonly internal?: boolean;
  readonly children: readonly Routeknoop[];
}

type GetRoutes = (
  context: ((sleutel: string) => unknown) & { keys: () => string[]; resolve: (s: string) => string; id: string },
  opties: { platform: string },
) => Routeknoop | null;

function bestandenIn(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    return statSync(pad).isDirectory() ? bestandenIn(pad) : [pad];
  });
}

/** De routeboom zoals expo-router hem uit `app/` bouwt, zonder een module te laden. */
function routeboom(): Routeknoop {
  const { getRoutes } = vraag('expo-router/build/getRoutes.js') as { getRoutes: GetRoutes };
  const sleutels = bestandenIn(APP)
    .filter((pad) => /\.tsx?$/.test(pad))
    .map((pad) => `./${relative(APP, pad).split(sep).join('/')}`);
  const context = Object.assign(() => ({ default: () => null }), {
    keys: () => sleutels,
    resolve: (s: string) => s,
    id: 'app',
  });
  const boom = getRoutes(context, { platform: 'web' });
  if (boom === null) throw new Error('expo-router bouwde geen routeboom uit app/');
  return boom;
}

describe('een onbekend adres', () => {
  it('wordt getekend door app/+not-found.tsx, onder RootLayout, en niet door de systeemroute', () => {
    const boom = routeboom();
    expect(boom.contextKey).toBe('./_layout.tsx');

    const nietGevonden = boom.children.find((kind) => kind.route === '+not-found');
    expect(nietGevonden, 'de root-layout heeft geen +not-found-kind').toBeDefined();
    expect(nietGevonden?.contextKey).toBe('./+not-found.tsx');
    expect(nietGevonden?.generated).not.toBe(true);
    expect(nietGevonden?.internal).not.toBe(true);
  });

  it('app/+not-found.tsx heeft een standaardexport, anders is het geen scherm', () => {
    const bron = zonderCommentaar(readFileSync(join(APP, '+not-found.tsx'), 'utf8'));
    expect(bron).toMatch(/^export default function \w+\(/m);
  });
});
