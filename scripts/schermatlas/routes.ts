import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { ONDERDEEL_IDS } from '../../src/schermen/instellingen/onderdelen';

import { ID } from './ids';

/**
 * Elke route in `app/`, met het adres waarop de atlas hem opent — QS8-1043.
 *
 * ⚠️ **De lijst komt uit de map en niet uit een opsomming.** Een nieuw scherm staat vanzelf in de atlas; een
 *    dynamisch segment dat hier geen waarde heeft, laat `routes()` werpen in plaats van het scherm stil over te
 *    slaan. Dat is dezelfde gedachte als `schermingang:controle`: een route die nergens vandaan komt, valt op.
 */

export interface Scherm {
  /** Het bronbestand, vanaf de wortel van de repo. */
  readonly bron: string;
  /** De route zoals expo-router hem schrijft, bijvoorbeeld `/doel/[id]`. */
  readonly route: string;
  /** Het adres dat de atlas opent. */
  readonly adres: string;
  /** Een naam voor bestanden: alleen letters, cijfers en streepjes. */
  readonly sleutel: string;
}

/** Bestanden in `app/` die geen scherm zijn. */
const GEEN_SCHERM = new Set(['_layout', '+html', '_sitemap']);

/** De waarde van een dynamisch segment, per route. */
const SEGMENTEN: Readonly<Record<string, string>> = {
  '/doel/[id]': ID.doel,
  '/doel/belofte/[id]': ID.doel,
  '/doel/bewerk/[id]': ID.doel,
  '/doel/coach/[id]': ID.doel,
  '/doel/weekdoelen/[id]': ID.doel,
  '/groep/[id]': ID.groep,
  '/groep/beheer/[id]': ID.groep,
  '/groep/chat/[id]': ID.groep,
  '/groep/leden/[id]': ID.groep,
  '/groep/taken/[id]': ID.groep,
  '/groep/teamdoelen/[id]': ID.teamgroep,
  '/groep/weekafsluiting/[id]': ID.groep,
  '/mensen/[id]': ID.buddy,
  '/organisatie/[id]': ID.organisatie,
  '/teamdoel/[id]': ID.teamdoel,
  '/uitnodiging/[code]': 'ABCD2345',
  // Nieuw op main (QS8-1013 e.a.): de wereld heeft nog geen to-dofoto, dus dit scherm toont zijn lege of foutstand.
  '/todofoto/[id]': '99999999-9999-4999-8999-999999999991',
};

/**
 * De zoekparameters die een scherm nodig heeft om iets te tonen: zo openen de knoppen in de app het ook. Zonder
 * `?mijlpaal=` toont de weekstappenpagina "Geen mijlpaal gekozen", en zonder `?doel=` blijft Samen laden, en
 * zonder `?groep=` zegt Nieuw teamdoel "Teamdoel niet gevonden".
 */
const ZOEK: Readonly<Record<string, string>> = {
  '/doel/weekdoelen/[id]': `?mijlpaal=aaaaaaaa-aaaa-4aaa-8aaa-000000000003`,
  '/doel/samen': `?doel=${ID.doel}`,
  '/teamdoel/nieuw': `?groep=${ID.teamgroep}`,
};

function routeVan(bestand: string): string {
  const zonder = bestand.replace(/\.tsx$/, '').split(sep).join('/');
  const delen = zonder.split('/').filter((d) => !/^\(.*\)$/.test(d));
  if (delen.at(-1) === 'index') delen.pop();
  return `/${delen.join('/')}`;
}

function adresVan(route: string): string[] {
  if (route === '/+not-found') return ['/bestaat-niet'];
  if (route === '/instellingen/[onderdeel]') return ONDERDEEL_IDS.map((o) => `/instellingen/${o}`);
  const zoek = ZOEK[route] ?? '';
  if (!route.includes('[')) return [`${route}${zoek}`];
  const waarde = SEGMENTEN[route];
  if (waarde === undefined) throw new Error(`schermatlas: geen waarde voor het dynamische segment van ${route}`);
  return [`${route.replace(/\[[^\]]+\]/, waarde)}${zoek}`];
}

const sleutelVan = (adres: string): string => (adres === '/' ? 'vandaag' : adres.slice(1).replace(/[^a-z0-9]+/gi, '-'));

/** Alle schermen, gesorteerd op route. */
export function routes(wortel: string): Scherm[] {
  const map = join(wortel, 'app');
  const bestanden = readdirSync(map, { recursive: true, encoding: 'utf8' }).filter((b) => b.endsWith('.tsx'));
  const uit: Scherm[] = [];
  for (const bestand of bestanden) {
    const naam = bestand.split(sep).at(-1)!.replace(/\.tsx$/, '');
    if (GEEN_SCHERM.has(naam)) continue;
    const route = routeVan(bestand);
    const bron = relative(wortel, join(map, bestand)).split(sep).join('/');
    for (const adres of adresVan(route)) {
      const opDezeRoute = route.includes('[') && !adres.includes('[') && route.endsWith('[onderdeel]') ? adres : route;
      uit.push({ bron, route: opDezeRoute, adres, sleutel: sleutelVan(adres.split('?')[0]!.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, 'id')) });
    }
  }
  return uit.sort((a, b) => a.adres.localeCompare(b.adres));
}
