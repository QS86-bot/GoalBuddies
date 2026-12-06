import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

/**
 * `/_sitemap` somt de routes van de app niet op — QS8-833.
 *
 * ⚠️ **De belofte is "de app publiceert geen lijst van haar eigen routes".** Zonder
 *    eigen `app/_sitemap.tsx` voegt expo-router de systeemroute
 *    `expo-router/build/views/Sitemap.js` toe aan de root-layout, en die somt elk
 *    bestand in `app/` op. 📏 Live gemeten op 06-12-2026: open, uitgelogd bereikbaar.
 *    Besluit Quinten 06-12-2026: dicht.
 *
 * ⚠️ **Wat deze toets vraagt, vraagt hij aan expo-router zelf**: `getRoutes()` van de
 *    geïnstalleerde versie bouwt de boom uit de bestanden in `app/`, zonder een module
 *    te laden (zelfde vorm als `tests/beloftes/onbekende-route.test.ts`). Wat de
 *    bezoeker werkelijk ziet, meet `tests/browser/onbekende-route.test.ts` op een
 *    echte export.
 *
 * IJKING — met de hand gedraaid op 06-12-2026, mutatie per grendel:
 *   M1 `app/_sitemap.tsx` weggehaald → toets 1 rood op
 *      `Received: "expo-router/build/views/Sitemap.js"` (toets 2 ook: het bestand
 *      staat er niet).
 *   M2 `app/_sitemap.tsx` toont een eigen tekst in plaats van die van het
 *      niet-gevonden-scherm (een extra `t('…')`) → toets 2 rood; zonder enige
 *      `t('…')` ook rood (een lege lijst is geen gelijkheid).
 *   M3 een scherm in `app/` importeert `useSitemap` uit expo-router → toets 3 rood.
 *   M4 `app/+not-found.tsx` weggehaald (de systeemroute `Unmatched` komt terug) →
 *      toets 4 rood met de gegenereerde knoop erin.
 *
 * ⚠️ **Toets 4 is er voor een upgrade van expo-router** (security-reviewer, 06-12-2026):
 *    voegt een nieuwe versie een tweede systeemroute toe (een `/_routes`), dan blijft
 *    toets 1 groen, want die vindt nog steeds ons `_sitemap`-kind. 📏 Vandaag heeft de
 *    boom geen enkele gegenereerde knoop; elke nieuwe is een besluit.
 *
 * ⚠️ **Wat dicht niet betekent:** de routelijst is geen geheim. De JS-bundel bevat de
 *    `require.context`-sleutels van elk routebestand (📏 44 op 06-12-2026), en dat is
 *    bij elke web-export van expo-router zo. Dit sluit het makkelijke pad; de
 *    bescherming van gegevens ligt bij RLS, nooit bij een onbekend adres.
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

function routebestanden(): string[] {
  return bestandenIn(APP).filter((pad) => /\.tsx?$/.test(pad));
}

function routeboom(): Routeknoop {
  const { getRoutes } = vraag('expo-router/build/getRoutes.js') as { getRoutes: GetRoutes };
  const sleutels = routebestanden().map((pad) => `./${relative(APP, pad).split(sep).join('/')}`);
  const context = Object.assign(() => ({ default: () => null }), {
    keys: () => sleutels,
    resolve: (s: string) => s,
    id: 'app',
  });
  const boom = getRoutes(context, { platform: 'web' });
  if (boom === null) throw new Error('expo-router bouwde geen routeboom uit app/');
  return boom;
}

describe('/_sitemap', () => {
  it('is ons eigen bestand onder de root-layout, en niet de systeemroute van expo-router', () => {
    const boom = routeboom();
    const sitemap = boom.children.find((kind) => kind.route === '_sitemap');
    expect(sitemap, 'de root-layout heeft geen _sitemap-kind').toBeDefined();
    expect(sitemap?.contextKey).toBe('./_sitemap.tsx');
    expect(sitemap?.generated).not.toBe(true);
    expect(sitemap?.internal).not.toBe(true);
  });

  it('toont dezelfde teksten als het niet-gevonden-scherm en verder geen', () => {
    const sleutels = (bestand: string) =>
      [...zonderCommentaar(readFileSync(join(APP, bestand), 'utf8')).matchAll(/\bt\('([^']+)'\)/g)]
        .map((m) => m[1])
        .sort();
    const vanSitemap = sleutels('_sitemap.tsx');
    expect(vanSitemap.length).toBeGreaterThan(0);
    expect(vanSitemap).toEqual(sleutels('+not-found.tsx'));
  });

  it('expo-router voegt geen enkele eigen route toe aan de boom', () => {
    const alle = (knoop: Routeknoop): Routeknoop[] => [knoop, ...knoop.children.flatMap(alle)];
    const gegenereerd = alle(routeboom())
      .filter((knoop) => knoop.generated === true || knoop.internal === true)
      .map((knoop) => `${knoop.route} (${knoop.contextKey})`);
    expect(gegenereerd).toEqual([]);
  });

  it('geen scherm in app/ haalt de routelijst van expo-router op', () => {
    const lekken = routebestanden().filter((pad) =>
      /\buseSitemap\b|views\/Sitemap/.test(zonderCommentaar(readFileSync(pad, 'utf8'))),
    );
    expect(lekken.map((pad) => relative(APP, pad))).toEqual([]);
  });
});
