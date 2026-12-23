import type { BrowserContext, Route } from 'playwright';

import { nepsessie } from '../../tests/browser/nep-app';

/**
 * De nagebootste Supabase van de schermatlas — QS8-1043.
 *
 * ⚠️ **Rijker dan `bootsSupabaseNa()` in `tests/browser/nep-app.ts`, en met opzet een eigen bestand.** Die geeft
 *    per account één groep en verder lege lijsten: genoeg om een sprong of een flits te meten. Een atlas wil elk
 *    scherm gevuld zien, dus hier beantwoordt een `Dataset` elke tabel, view en RPC. De sessie en de export zijn
 *    dezelfde (`nepsessie()` en `startServer()` uit dat bestand): er gaat geen verzoek de machine uit.
 *
 * ⚠️ **De eenvoudige filters van PostgREST worden toegepast** (`eq`, `neq`, `in`, `is`, `gt(e)`, `lt(e)`, `not.`)
 *    als de rij die kolom heeft. Zo krijgt `/doel/<id>` dat ene doel en niet het eerste van de lijst. `or`, `and`
 *    en filters op een ingebedde tabel worden genegeerd: de atlas toont dan meer rijen dan de echte database zou
 *    geven, nooit minder. Sorteren en pagineren doet de nagebootste server niet.
 */

export type Rij = Record<string, unknown>;

/** Hoe een verzoek beantwoord wordt: gewoon, met een fout, of nooit (de laadstaat). */
export type Stand = 'gewoon' | 'fout' | 'laadt';

export interface Dataset {
  /** De rijen van een tabel of view; ontbreekt hij, dan een lege lijst. */
  readonly tabellen: Readonly<Record<string, readonly Rij[]>>;
  /**
   * Het antwoord van een RPC; ontbreekt hij, dan `null`. Een functie krijgt de argumenten van de aanroep, voor een
   * RPC die per groep of per limiet iets anders hoort te geven.
   */
  readonly rpc: Readonly<Record<string, unknown>>;
}

/** Wat altijd beantwoord wordt, ook in de fout- en laadstaat: zonder profiel en voorkeur is er geen scherm. */
const ALTIJD = new Set(['mijn_profiel', 'gebruikersvoorkeuren']);

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };

const GEEN_FILTER = new Set(['select', 'order', 'limit', 'offset', 'or', 'and', 'on_conflict', 'columns']);

/** Of één waarde aan één PostgREST-filter voldoet; een operator die hier niet staat, laat alles door. */
function voldoet(waarde: unknown, filter: string): boolean {
  const punt = filter.indexOf('.');
  const [op, arg] = [filter.slice(0, punt), filter.slice(punt + 1)];
  const w = waarde === null || waarde === undefined ? null : String(waarde);
  const vergelijk: Record<string, () => boolean> = {
    eq: () => w === arg,
    neq: () => w !== arg,
    in: () => arg.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, '')).includes(w ?? ''),
    is: () => (arg === 'null' ? w === null : w === arg),
    gt: () => w !== null && w > arg,
    gte: () => w !== null && w >= arg,
    lt: () => w !== null && w < arg,
    lte: () => w !== null && w <= arg,
  };
  if (op === 'not') return !voldoet(waarde, arg);
  return vergelijk[op]?.() ?? true;
}

/**
 * De rijen die aan de filters van het adres voldoen. Een filter op een kolom die de rij niet heeft (of op een
 * ingebedde tabel, `goals.owner_id`) laat de rij door.
 */
function filter(rijen: readonly Rij[], url: URL): Rij[] {
  const filters = [...url.searchParams].filter(([k]) => !GEEN_FILTER.has(k) && !k.includes('.'));
  return rijen.filter((rij) => filters.every(([k, f]) => !(k in rij) || voldoet(rij[k], f)));
}

/** De naam van de tabel of RPC, en of het een RPC is; `null` voor alles wat geen PostgREST is. */
export function endpoint(url: URL): { naam: string; rpc: boolean } | null {
  const m = /\/rest\/v1\/(rpc\/)?([a-z_0-9]+)/.exec(url.pathname);
  return m ? { naam: m[2]!, rpc: m[1] !== undefined } : null;
}

function rpcAntwoord(data: Dataset, naam: string, invoer: string | null): unknown {
  const r = data.rpc[naam] ?? null;
  if (typeof r !== 'function') return r;
  const args = (invoer === null || invoer === '' ? {} : JSON.parse(invoer)) as Rij;
  return (r as (a: Rij) => unknown)(args);
}

function lichaam(data: Dataset, url: URL, methode: string, enkel: boolean, invoer: string | null): { body: unknown; totaal: number } {
  const ep = endpoint(url);
  if (ep === null) return { body: url.pathname.includes('/storage/') ? [] : {}, totaal: 0 };
  if (ep.rpc) {
    const r = rpcAntwoord(data, ep.naam, invoer);
    return { body: r, totaal: Array.isArray(r) ? r.length : 1 };
  }
  if (methode !== 'GET' && methode !== 'HEAD') return { body: [], totaal: 0 };
  const rijen = filter(data.tabellen[ep.naam] ?? [], url);
  return { body: enkel ? (rijen[0] ?? null) : rijen, totaal: rijen.length };
}

async function beantwoord(r: Route, data: Dataset, stand: Stand): Promise<void> {
  const verzoek = r.request();
  if (verzoek.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
  const url = new URL(verzoek.url());
  const ep = endpoint(url);
  const vrij = ep === null || ALTIJD.has(ep.naam);
  if (stand === 'laadt' && !vrij) return;
  const json = { ...CORS, 'content-type': 'application/json' };
  if (stand === 'fout' && !vrij) return r.fulfill({ status: 500, headers: json, body: '{"message":"nagebootste storing"}' });
  const enkel = (verzoek.headers()['accept'] ?? '').includes('pgrst.object');
  const { body, totaal } = lichaam(data, url, verzoek.method(), enkel, verzoek.postData());
  const bereik = { 'content-range': totaal === 0 ? '*/0' : `0-${totaal - 1}/${totaal}` };
  return r.fulfill({ status: 200, headers: { ...json, ...bereik }, body: JSON.stringify(body) });
}

/**
 * Zet de nagebootste Supabase op een context: elk verzoek dat niet naar de export gaat, beantwoordt `data`.
 *
 * `sessie` is het account dat aangemeld is, of `null` voor het aanmeldscherm.
 */
export async function bootsNa(context: BrowserContext, basis: string, data: Dataset, stand: Stand, sessie: string | null): Promise<void> {
  await context.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : beantwoord(r, data, stand)));
  await context.routeWebSocket(/./, () => undefined);
  await context.addInitScript((s: string | null) => {
    const lees = Storage.prototype.getItem;
    Storage.prototype.getItem = function (sleutel: string) {
      if (/^sb-.*-auth-token$/.test(sleutel)) return s;
      return lees.call(this, sleutel);
    };
  }, sessie === null ? null : nepsessie(sessie));
}
