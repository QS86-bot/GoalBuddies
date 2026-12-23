import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { variantNaam, type Afdruk, type Staat } from './afdrukken';

/**
 * De index van de schermatlas — QS8-1043: één overzicht en één pagina per scherm, met alle varianten naast elkaar.
 *
 * ⚠️ Gewone HTML zonder script van buiten en zonder lettertype van buiten: de map moet als geheel neer te zetten
 *    zijn, ook waar geen netwerk is. De afdrukken staan ernaast in `afdrukken/`.
 */

const STAAT_UITLEG: Readonly<Record<string, string>> = {
  actief: 'Actieve gebruiker: groepen, doelen, weken in elke stand',
  'actief-toelichting': 'Actieve gebruiker, eerste Toelichting open',
  'actief-uitklap': 'Actieve gebruiker, eerste uitklaplijst of meer-knop open',
  nieuw: 'Nieuwe gebruiker: net door de onboarding, verder leeg (lege staat)',
  laadt: 'Laadstaat: de server antwoordt niet',
  fout: 'Foutstaat: elke aanroep behalve profiel en uiterlijk geeft 500',
  'zonder-sessie': 'Niet aangemeld',
};

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const uitleg = (staat: Staat): string => STAAT_UITLEG[staat] ?? `Onboarding, stap ${staat.split('-')[1]}`;

const STIJL = `
:root{color-scheme:light dark;--bg:light-dark(#f4f4f1,#131416);--ink:light-dark(#1b1c1e,#ececea);--dim:light-dark(#5f6166,#a2a4a8);--rand:light-dark(#d8d8d3,#323438);--kaart:light-dark(#fff,#1c1d20);--let:light-dark(#b2361b,#ff8a6b)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}body{margin:0;font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--bg);color:var(--ink);overflow-x:clip}
header,main{max-width:1500px;margin:auto;padding:0 24px}header{padding-top:28px;padding-bottom:8px}main{padding-bottom:64px}
h1{font-size:34px;line-height:1.1;margin:0 0 8px}h2{font-size:20px;margin:36px 0 10px}p{margin:4px 0;color:var(--dim);max-width:80ch}
code{font:13px ui-monospace,Menlo,monospace;overflow-wrap:anywhere}a{color:inherit}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;margin-top:16px;font-size:15px}td,th{padding:8px 10px;border-bottom:1px solid var(--rand);text-align:left;vertical-align:top}
th{font-weight:600;color:var(--dim);font-size:13px}td.n{font-variant-numeric:tabular-nums;text-align:right}
.rij{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--w),1fr));gap:14px;align-items:start}
.smal{--w:min(100%,190px)}.breed{--w:min(100%,440px)}
figure{margin:0;background:var(--kaart);border:1px solid var(--rand);border-radius:10px;overflow:hidden}
figure img{display:block;width:100%;height:auto;max-height:620px;object-fit:cover;object-position:top}
figcaption{padding:6px 10px;font-size:13px;color:var(--dim)}.let{color:var(--let);font-weight:600}
nav{position:sticky;top:0;background:var(--bg);padding:10px 0;border-bottom:1px solid var(--rand);font-size:14px;z-index:1;display:flex;flex-wrap:wrap;gap:6px 16px}
a:focus-visible{outline:2px solid var(--let);outline-offset:2px}
`;

const ZOEK = 'Een schermatlas van de app GoalBuddies: elk scherm als afdruk in twee uiterlijken, licht en donker, smal en breed, met gevulde, lege, laad- en foutstaat. Een overzichtstabel per route met een pagina per scherm waar alle varianten naast elkaar staan. Ook wel een screenshot-overzicht of schermcatalogus.';

function pagina(titel: string, inhoud: string): string {
  return `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titel)}</title><meta name="claude:search" content="${esc(ZOEK)}"><style>${STIJL}</style></head><body>${inhoud}</body></html>\n`;
}

function figuur(a: Afdruk, pad: string): string {
  const v = a.variant;
  const waarschuwing = [a.vangnet ? 'vangnet' : '', a.landde !== a.adres.split('?')[0] ? `landde op ${a.landde}` : '', a.fouten.length > 0 ? `${a.fouten.length} fout(en)` : '']
    .filter((x) => x !== '')
    .join(' · ');
  const onderschrift = `${v.uiterlijk} · ${v.modus} · ${v.breedte}${waarschuwing === "" ? "" : ` · <span class="let">${esc(waarschuwing)}</span>`}`;
  return `<figure><a href="${pad}${a.bestand}" target="_blank"><img loading="lazy" src="${pad}${a.bestand}" alt="${esc(`${a.adres}, ${uitleg(a.staat)}, ${v.uiterlijk} ${v.modus} ${v.breedte}`)}"></a><figcaption>${onderschrift}</figcaption></figure>`;
}

function staatBlok(staat: Staat, rij: readonly Afdruk[], pad: string): string {
  const smal = rij.filter((a) => a.variant.breedte === 390).map((a) => figuur(a, pad)).join('');
  const breed = rij.filter((a) => a.variant.breedte === 1280).map((a) => figuur(a, pad)).join('');
  return `<h2 id="${esc(staat)}">${esc(uitleg(staat))}</h2><div class="rij smal">${smal}</div><div class="rij breed" style="margin-top:14px">${breed}</div>`;
}

function groepeer<T>(lijst: readonly T[], sleutel: (x: T) => string): Map<string, T[]> {
  const uit = new Map<string, T[]>();
  for (const x of lijst) uit.set(sleutel(x), [...(uit.get(sleutel(x)) ?? []), x]);
  return uit;
}

const STAAT_VOLGORDE = Object.keys(STAAT_UITLEG);
const rang = (a: Afdruk): string =>
  [String(STAAT_VOLGORDE.includes(a.staat) ? STAAT_VOLGORDE.indexOf(a.staat) + 100 : 900), a.staat.padStart(16, '0'), a.variant.uiterlijk, a.variant.modus, String(a.variant.breedte).padStart(5, '0')].join('|');
const volgorde = (a: Afdruk, b: Afdruk): number => rang(a).localeCompare(rang(b));

function schermpagina(rij: readonly Afdruk[], meta: Record<string, unknown>): string {
  const eerste = rij[0]!;
  const staten = groepeer([...rij].sort(volgorde), (a) => a.staat);
  const nav = [...staten.keys()].map((s) => `<a href="#${esc(s)}">${esc(s)}</a>`).join('');
  const kop = `<header><p><a href="../index.html">Alle schermen</a></p><h1>${esc(eerste.adres)}</h1><p>Route <code>${esc(eerste.route)}</code> · bron <code>${esc(eerste.bron)}</code> · commit <code>${esc(String(meta['commit']))}</code></p></header>`;
  const blokken = [...staten.entries()].map(([s, r]) => staatBlok(s as Staat, r, '../')).join('');
  return pagina(`${eerste.adres} · schermatlas`, `${kop}<main><nav>${nav}</nav>${blokken}</main>`);
}

function overzicht(schermen: Map<string, Afdruk[]>, meta: Record<string, unknown>): string {
  const rijen = [...schermen.entries()].map(([sleutel, rij]) => {
    const e = rij[0]!;
    const aantal = rij.filter((a) => a.vangnet || a.fouten.length > 0).length;
    return `<tr><td><a href="schermen/${esc(sleutel)}.html">${esc(e.adres)}</a></td><td><code>${esc(e.route)}</code></td><td><code>${esc(e.bron)}</code></td><td class="n">${rij.length}</td><td class="n">${aantal === 0 ? '' : `<span class="let">${aantal}</span>`}</td></tr>`;
  });
  const totaal = [...schermen.values()].reduce((n, r) => n + r.length, 0);
  const kop = `<header><h1>Schermatlas GoalBuddies</h1><p>${schermen.size} schermen, ${totaal} afdrukken. Commit <code>${esc(String(meta['commit']))}</code>, gemaakt ${esc(String(meta['gemaakt']))}. Nagebootste gegevens, geen echt account; de klok staat op woensdag 23-12-2026 09:30 (Amsterdam).</p><p>${meta['vorige_commit'] ? `<a href="wijzigingen.html">Wat er veranderde sinds commit ${esc(String(meta['vorige_commit']))}</a>. ` : ''}Elke variant: uiterlijk B en C-baai, licht en donker, 390 en 1280 breed, schaal 2. Klik een afdruk voor het volle formaat.</p></header>`;
  const tabel = `<div class="scroll"><table><thead><tr><th>Adres</th><th>Route</th><th>Bronbestand</th><th>Afdrukken</th><th>Met vangnet of fout</th></tr></thead><tbody>${rijen.join('')}</tbody></table></div>`;
  return pagina('Schermatlas GoalBuddies', `${kop}<main>${tabel}</main>`);
}

export function schrijfIndex(uit: string, afdrukken: readonly Afdruk[], meta: Record<string, unknown>): void {
  const schermen = groepeer(afdrukken, (a) => a.sleutel);
  const gesorteerd = new Map([...schermen.entries()].sort(([, a], [, b]) => a[0]!.adres.localeCompare(b[0]!.adres)));
  mkdirSync(join(uit, 'schermen'), { recursive: true });
  writeFileSync(join(uit, 'index.html'), overzicht(gesorteerd, meta));
  for (const [sleutel, rij] of gesorteerd) writeFileSync(join(uit, 'schermen', `${sleutel}.html`), schermpagina(rij, meta));
}

const kenmerk = (a: Afdruk): string => `${a.adres}|${a.staat}|${variantNaam(a.variant)}`;

export interface Verschil { readonly gewijzigd: Afdruk[]; readonly nieuw: Afdruk[]; readonly verdwenen: Afdruk[] }

/** Wat er tussen twee runs anders werd: een ander beeld, een afdruk die er niet was, of een die er niet meer is. */
export function vergelijk(vorige: readonly Afdruk[], nu: readonly Afdruk[]): Verschil {
  const oud = new Map(vorige.map((a) => [kenmerk(a), a]));
  const nieuwe = new Set(nu.map(kenmerk));
  return {
    gewijzigd: nu.filter((a) => oud.has(kenmerk(a)) && oud.get(kenmerk(a))!.bestand !== a.bestand),
    nieuw: nu.filter((a) => !oud.has(kenmerk(a))),
    verdwenen: vorige.filter((a) => !nieuwe.has(kenmerk(a))),
  };
}

function verschilRijen(titel: string, rij: readonly Afdruk[], vorige: Map<string, Afdruk>): string {
  if (rij.length === 0) return `<h2>${esc(titel)}: geen</h2>`;
  const per = groepeer(rij, (a) => a.sleutel);
  const blokken = [...per.entries()].map(([sleutel, r]) => {
    const fig = r.map((a) => {
      const oud = vorige.get(kenmerk(a));
      const voor = oud === undefined ? '' : figuur({ ...oud, staat: oud.staat }, '').replace('<figcaption>', '<figcaption>voor · ');
      return `${voor}${figuur(a, '').replace('<figcaption>', `<figcaption>${esc(a.staat)} · `)}`;
    });
    return `<h3><a href="schermen/${esc(sleutel)}.html">${esc(r[0]!.adres)}</a> (${r.length})</h3><div class="rij smal">${fig.join('')}</div>`;
  });
  return `<h2>${esc(titel)}: ${rij.length}</h2>${blokken.join('')}`;
}

/** Schrijft `wijzigingen.html`: elke afdruk die anders is dan in de vorige run, met het oude beeld ervoor. */
export function schrijfWijzigingen(uit: string, vorige: readonly Afdruk[], nu: readonly Afdruk[], meta: Record<string, unknown>): Verschil {
  const v = vergelijk(vorige, nu);
  const oud = new Map(vorige.map((a) => [kenmerk(a), a]));
  const kop = `<header><p><a href="index.html">Alle schermen</a></p><h1>Wat er veranderde sinds de vorige atlas</h1><p>Commit <code>${esc(String(meta['commit']))}</code> tegen <code>${esc(String(meta['vorige_commit'] ?? 'onbekend'))}</code>. Een afdruk telt als gewijzigd als het beeld niet pixel voor pixel gelijk is; de nagebootste wereld en de klok zijn in beide runs dezelfde.</p></header>`;
  const inhoud = [verschilRijen('Gewijzigd', v.gewijzigd, oud), verschilRijen('Nieuw', v.nieuw, oud), verschilRijen('Verdwenen', v.verdwenen, new Map())].join('');
  writeFileSync(join(uit, 'wijzigingen.html'), pagina('Wijzigingen · schermatlas', `${kop}<main>${inhoud}</main>`));
  return v;
}
