import { en } from '../i18n/en';
import { nl } from '../i18n/nl';
import { navy, navyLight, RAAKMAAT_GROF, space, vorm, type Palette } from '../theme/tokens';

/**
 * De melding als de app niet start (QS8-949).
 *
 * ⚠️ **Dit draait zonder de bundel, want die is er dan juist niet.** `startmeldingScript()` geeft een los stuk
 *    JavaScript dat `app/+html.tsx` in de `<head>` van elke pagina zet: geen React, geen `t()`, geen thema. Alles wat
 *    het nodig heeft staat erin, en de tekst komt bij de export uit de catalogi.
 *
 * ⚠️ **De melding komt niet in de geëxporteerde `<body>`.** Het script maakt hem pas als hij nodig is, buiten `#root`.
 *    De prerender blijft dus leeg (QS8-740) en de hydratie ziet er niets van.
 *
 * ⚠️ **Twee grenzen, want er zijn twee soorten "nog niet gestart".** 📏 Gemeten op 22-12-2026, export van 884 kB
 *    gecomprimeerd, in Chromium met afgeknepen netwerk en processor:
 *
 *      | Toestand                      | Bundel uitgevoerd | Eerste tekst | Verschil |
 *      |-------------------------------|-------------------|--------------|----------|
 *      | snel                          |  0,3 s            |  0,5 s       | 0,2 s    |
 *      | 1600 kbit/s, processor 4x     |  5,3 s            |  6,4 s       | 1,1 s    |
 *      | 750 kbit/s, processor 6x      | 10,9 s            | 12,7 s       | 1,8 s    |
 *      | 400 kbit/s, processor 6x      | 19,5 s            | 21,3 s       | 1,8 s    |
 *      | processor 20x trager          |  4,3 s            |  9,8 s       | 5,5 s    |
 *
 *    - `NA_BUNDEL_MS`: na `DOMContentLoaded` is de bundel uitgevoerd of definitief mislukt (`defer`). Start de app dan
 *      niet, dan komt er niets meer: een 404, HTML in plaats van JavaScript, of een fout bij het laden. Ruim boven de
 *      5,5 s van het traagste geval.
 *    - `ZONDER_BUNDEL_MS`: er is nog geen `DOMContentLoaded`. De bundel hangt óf komt langzaam binnen, en dat verschil is
 *      van buiten niet te zien. Daarom ruim boven de 21,3 s van de traagste werkende start.
 *
 *    Eén vaste grens van een paar seconden zou op een trage verbinding een werkende start een storing noemen.
 *
 * ⚠️ Start de app alsnog, dan haalt `meldAppGestart()` de melding weg.
 */
export const NA_BUNDEL_MS = 8_000;
export const ZONDER_BUNDEL_MS = 30_000;

export const STARTMELDING_ID = 'gb-startmelding';

/** De vlag op `window` waarmee de app zegt dat hij draait. */
const GESTART = '__gbGestart';

interface Startvenster {
  [GESTART]?: boolean;
  readonly document?: { getElementById: (id: string) => { remove: () => void } | null };
}

/** De app draait: geen melding meer, en een melding die er al staat gaat weg. Op native en bij de export is dit niets. */
export function meldAppGestart(): void {
  const venster = globalThis as unknown as Startvenster;
  if (venster.document === undefined) return;
  venster[GESTART] = true;
  venster.document.getElementById(STARTMELDING_ID)?.remove();
}

/** De eerste is de terugval, zoals in `taalUitVoorkeuren()`. */
const TEKSTEN = [
  { taal: 'nl', kop: nl['startmelding.kop'], tekst: nl['startmelding.tekst'], knop: nl['startmelding.knop'] },
  { taal: 'en', kop: en['startmelding.kop'], tekst: en['startmelding.tekst'], knop: en['startmelding.knop'] },
];

function kleuren(p: Palette) {
  return { bg: p.bg, tekst: p.text, zacht: p.textSecondary, knop: p.knop, knopTekst: p.knopTekst };
}

/** Wat het script meekrijgt. `<` wordt ontsnapt, zodat een tekst de `<script>` nooit kan sluiten. */
function gegevens(): string {
  return JSON.stringify({
    id: STARTMELDING_ID,
    vlag: GESTART,
    naBundel: NA_BUNDEL_MS,
    zonderBundel: ZONDER_BUNDEL_MS,
    teksten: TEKSTEN,
    donker: kleuren(navy),
    licht: kleuren(navyLight),
    rand: space.shell,
    gat: space.blokGap,
    hoek: vorm.knop,
    raak: RAAKMAAT_GROF,
  }).replace(/</g, '\\u003c');
}

/*
 * Het script zelf, in drie stukken binnen één functie; `g` zijn de gegevens hierboven.
 *
 * ⚠️ Bewust oud JavaScript (`var`, geen `?.`): een browser die de bundel niet aankan, moet dit nog wel kunnen lezen.
 *
 * ⚠️ Schrijf geen index als `lijst` met een losse letter tussen blokhaken: `prerender:controle` leest dat in de
 *    `<head>` terecht als een routeparameter, en die controle houdt groepscodes uit de kop (QS8-829).
 */

/** De taal volgt het apparaat, zoals `apparaatVoorkeuren()` en `taalUitVoorkeuren()`. */
const TEKSTKEUZE = `
  function tekst() {
    var talen = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    var gevonden = null;
    talen.forEach(function (taal) {
      var basis = String(taal).toLowerCase().split('-')[0];
      g.teksten.forEach(function (t) { if (!gevonden && t.taal === basis) gevonden = t; });
    });
    return gevonden || g.teksten[0];
  }`;

/**
 * Licht of donker volgt de lokale kopie van de keuze in de app, met donker als standaard: de sleutels uit
 * `src/modules/uiterlijk/verzoenen.ts`. Het uiterlijk zelf (A, B of C) volgt hij niet; de melding is altijd B, net als de
 * achtergrond van de prerender.
 */
const WEERGAVE = `
  function licht() {
    var w = null;
    try {
      var kopie = localStorage.getItem('goalbuddies.uiterlijk');
      if (kopie) w = JSON.parse(kopie).voorkeur.weergave;
    } catch (e) { w = null; }
    try {
      if (!w) w = { 'navy-licht': 'licht', systeem: 'systeem' }[localStorage.getItem('goalbuddies.thema')];
    } catch (e) { w = null; }
    if (w === 'systeem') return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
    return w === 'licht';
  }`;

const MELDING = `
  function maak(soort, tekst, stijl) {
    var el = document.createElement(soort);
    el.textContent = tekst;
    el.style.cssText = stijl;
    return el;
  }
  function toon() {
    if (window[g.vlag] || document.getElementById(g.id) || !document.body) return;
    var t = tekst(), c = licht() ? g.licht : g.donker;
    var vlak = document.createElement('div');
    vlak.id = g.id;
    vlak.lang = t.taal;
    vlak.setAttribute('role', 'alert');
    vlak.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;overflow:auto;display:flex;' +
      'box-sizing:border-box;padding:' + g.rand + 'px;background:' + c.bg + ';color:' + c.tekst +
      ';font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
    var blok = document.createElement('div');
    blok.style.cssText = 'margin:auto;width:100%;max-width:620px';
    blok.appendChild(maak('h1', t.kop, 'margin:0;font-size:22px;line-height:1.3;font-weight:700'));
    blok.appendChild(maak('p', t.tekst, 'margin:' + g.gat + 'px 0;font-size:15px;line-height:22px;color:' + c.zacht));
    var knop = maak('button', t.knop, 'border:0;cursor:pointer;font-family:inherit;font-size:15px;line-height:22px;font-weight:600;min-height:' +
      g.raak + 'px;padding:' + g.gat + 'px ' + g.rand + 'px;border-radius:' + g.hoek + 'px;background:' + c.knop +
      ';color:' + c.knopTekst);
    knop.type = 'button';
    knop.onclick = function () { location.reload(); };
    blok.appendChild(knop);
    vlak.appendChild(blok);
    document.body.appendChild(vlak);
  }`;

/** Het script voor de `<head>`. */
export function startmeldingScript(): string {
  return `(function (g) {${TEKSTKEUZE}${WEERGAVE}${MELDING}
  setTimeout(toon, g.zonderBundel);
  document.addEventListener('DOMContentLoaded', function () { setTimeout(toon, g.naBundel); });
})(${gegevens()});`;
}
