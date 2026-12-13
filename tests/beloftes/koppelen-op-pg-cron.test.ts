import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CRON_HEADER } from '../../src/shared/aanroeper';
import { PG_CRON_JOBS } from '../../scripts/uurjobs-controle.mjs';

/**
 * De belofte: **het cron-geheim start de koppelpas hooguit één keer per 50
 * minuten, en nooit zonder slot** — QS8-839, migratie 0351.
 *
 * ⚠️⚠️ **Waarom de koppelpas een rem nodig heeft die rollover niet heeft.**
 *    `vorm_buddygroepen()` (0302) vormt een groep zodra er drie mensen in een bak
 *    zitten. Hoe vaak de pas draait, bepaalt dus hoe groot de groepen van
 *    onbekenden worden. Het cron-geheim staat in Vault; wie het ooit uit de
 *    database haalt, mag de groepen niet naar drie duwen door de pas elke minuut
 *    te starten. De rem is het slot (50 minuten, `tests/rls/uurjob-hartslag.test.ts`);
 *    deze test toetst de naad ertussen: dat de **échte** handler het slot neemt
 *    vóór het werk, dat een bezet slot geen werk doet, en dat een slot dat niet
 *    te nemen is de cron-weg dicht houdt.
 *
 * ⚠️ De nagemaakte client is een opname, geen gedrag: hij onthoudt welke rpc's
 *    gevraagd zijn. Of de PostgREST-aanroepen kloppen, toetst `tests/rls/`.
 */

type Afhandelaar = (req: Request) => Response | Promise<Response>;
type Slot = 'genomen' | 'bezet' | 'fout' | 'ontbreekt';

const GEHEIM = 'c'.repeat(64);
const db = { rpcs: [] as string[], slot: 'genomen' as Slot };

async function rpc(naam: string): Promise<{ data: unknown; error: unknown }> {
  db.rpcs.push(naam);
  if (naam === 'neem_uurjob_slot') {
    if (db.slot === 'fout') return { data: null, error: { code: '22023', message: 'onbekende uurjob: koppelen' } };
    if (db.slot === 'ontbreekt') {
      return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.neem_uurjob_slot' } };
    }
    return { data: db.slot === 'genomen', error: null };
  }
  if (naam === 'verloop_buddyzoekopdrachten') return { data: 0, error: null };
  if (naam === 'sluit_uurjob_venster') return { data: true, error: null };
  return { data: { bakken: 0, gevormd: 0, leden: 0 }, error: null };
}

vi.mock('jsr:@supabase/supabase-js@2', () => ({ createClient: () => ({ rpc }) }));

function token(rol: string): string {
  const deel = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${deel({ alg: 'HS256' })}.${deel({ role: rol })}.x`;
}

const OMGEVING: Record<string, string> = {
  SUPABASE_URL: 'https://proef.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'systeemsleutel',
  CRON_SECRET: GEHEIM,
};

async function handler(): Promise<Afhandelaar> {
  // Een verse module per verzoek: `Deno.serve()` draait op moduleniveau.
  vi.resetModules();
  let gevangen: Afhandelaar | undefined;
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (k: string) => OMGEVING[k] },
    serve: (a: Afhandelaar) => {
      gevangen = a;
      return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
    },
  };
  // ⚠️ Een template en geen letterlijk pad, zoals in `rollover-werk-na-de-lus.test.ts`:
  //    anders trekt `tsc` de Deno-code de webtypecheck in.
  const naam = 'koppelen';
  await import(`../../supabase/functions/${naam}/index.ts`);
  if (gevangen === undefined) throw new Error('koppelen gaf geen handler aan Deno.serve');
  return gevangen;
}

/** Zoals `roep_uurjob_aan()` (0345/0351) hem stuurt: de anon-key als Bearer, het geheim in de header. */
function cronVerzoek(geheim = GEHEIM): Request {
  return new Request('https://proef.supabase.co/functions/v1/koppelen', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token('anon')}`, [CRON_HEADER]: geheim },
  });
}

function githubVerzoek(): Request {
  return new Request('https://proef.supabase.co/functions/v1/koppelen', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token('service_role')}` },
  });
}

async function stuur(req: Request) {
  const antwoord = await (await handler())(req);
  return { status: antwoord.status, body: (await antwoord.json()) as Record<string, unknown> };
}

beforeEach(() => {
  vi.resetModules();
  db.rpcs = [];
  db.slot = 'genomen';
});

afterEach(() => {
  delete (globalThis as { Deno?: unknown }).Deno;
});

describe('de koppelpas op pg_cron (QS8-839)', () => {
  it('laat het cron-geheim binnen, neemt het slot vóór het werk en sluit het uur erna', async () => {
    const { status, body } = await stuur(cronVerzoek());
    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, gevormd: 0 });
    expect(db.rpcs).toEqual([
      'neem_uurjob_slot',
      'verloop_buddyzoekopdrachten',
      'vorm_buddygroepen',
      'sluit_uurjob_venster',
    ]);
  });

  it('doet niets binnen de pauze, en noemt dat te_vroeg met ok:true', async () => {
    db.slot = 'bezet';
    const { status, body } = await stuur(cronVerzoek());
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true, overgeslagen: 'te_vroeg' });
    expect(db.rpcs).toEqual(['neem_uurjob_slot']);
  });

  it('houdt de pauze ook voor het reservenet van GitHub', async () => {
    db.slot = 'bezet';
    const { body } = await stuur(githubVerzoek());
    expect(body).toEqual({ ok: true, overgeslagen: 'te_vroeg' });
    expect(db.rpcs).toEqual(['neem_uurjob_slot']);
  });

  it('sluit de cron-weg als het slot niet te nemen is, ook als de RPC nog niet bestaat', async () => {
    for (const slot of ['fout', 'ontbreekt'] as const) {
      db.rpcs = [];
      db.slot = slot;
      const { status, body } = await stuur(cronVerzoek());
      expect(status, slot).toBe(503);
      expect(body).toEqual({ error: 'slot_onbekend' });
      expect(db.rpcs).toEqual(['neem_uurjob_slot']);
    }
  });

  it('laat service_role alleen doorlopen als de RPC nog niet bestaat, niet bij een fout (QS8-842)', async () => {
    db.slot = 'ontbreekt';
    expect((await stuur(githubVerzoek())).status).toBe(200);
    expect(db.rpcs).toContain('vorm_buddygroepen');
    db.rpcs = [];
    db.slot = 'fout';
    expect((await stuur(githubVerzoek())).status).toBe(503);
    expect(db.rpcs).toEqual(['neem_uurjob_slot']);
  });

  it('weigert een verkeerd geheim, en raakt dan de database niet', async () => {
    const { status } = await stuur(cronVerzoek('x'.repeat(64)));
    expect(status).toBe(403);
    expect(db.rpcs).toEqual([]);
  });
});

describe('het cron-geheim hoort bij de planning (QS8-839)', () => {
  // ⚠️ De naad tussen `PG_CRON_JOBS` (wat `pg_cron` aanroept en de controle telt)
  //    en de Edge Functions die het geheim lezen. Een functie die het geheim leest
  //    zonder gepland te zijn, is een deur zonder reden (security-review QS8-835,
  //    punt 4); een geplande functie die het niet leest, krijgt elk uur 403.
  it('wordt gelezen door precies de functies die pg_cron aanroept', () => {
    const map = join(__dirname, '..', '..', 'supabase', 'functions');
    const lezers = readdirSync(map, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
      .map((d) => d.name)
      .filter((naam) => /Deno\.env\.get\(\s*['"]CRON_SECRET['"]\s*\)/.test(readFileSync(join(map, naam, 'index.ts'), 'utf8')))
      .sort();
    expect(lezers).toEqual([...PG_CRON_JOBS].sort());
  });

  // ⚠️ QS8-871: het slot staat sinds dan in `neemUurjobSlot()`, met de job als
  //    argument. Een functie die het slot van een ándere job neemt, draait naast
  //    zijn eigen lopende run en blokkeert die van de ander. 📏 Geijkt: rollover
  //    met 'notificaties' bleef groen in elke andere toets.
  it('neemt in elke functie het slot van zijn eigen job, en van geen andere', () => {
    const map = join(__dirname, '..', '..', 'supabase', 'functions');
    for (const job of PG_CRON_JOBS) {
      const bron = readFileSync(join(map, job, 'index.ts'), 'utf8');
      const genomen = [...bron.matchAll(/neemUurjobSlot\([^,]+,\s*'([a-z]+)'/g)].map((m) => m[1]);
      expect(genomen, job).toEqual([job]);
    }
  });
});
