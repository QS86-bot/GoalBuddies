import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * De naad tussen het bestand en de rij van een foto in To-do — QS8-901, migratie 0386.
 *
 * Wat hier bewaakt wordt: er blijft geen foto liggen die niemand meer ziet, het scherm krijgt nooit een kaal pad, en de
 * grenzen in de app zijn die van de emmer.
 */

const ME = '11111111-1111-4111-8111-111111111111';
const BEELD = { data: new Uint8Array(10), mime: 'image/jpeg' };

interface Antwoord {
  readonly data: unknown;
  readonly error: { readonly message: string; readonly code?: string } | null;
}
const goed = (data: unknown): Antwoord => ({ data, error: null });
const fout = (message: string): Antwoord => ({ data: null, error: { message, code: '23514' } });

/** Wat er in volgorde gebeurde, en wat de database daarop antwoordt. */
let stappen: string[] = [];
let antwoorden: Record<string, Antwoord> = {};

function antwoord(stap: string, standaard: Antwoord): Antwoord {
  stappen.push(stap);
  return antwoorden[stap] ?? standaard;
}

function keten(tabel: string) {
  let stap = `${tabel}:lees`;
  let standaard = goed([]);
  const schakel: Record<string, unknown> = {
    insert: () => {
      stap = `${tabel}:insert`;
      standaard = goed({ id: 'nieuw' });
      return schakel;
    },
    delete: () => {
      stap = `${tabel}:delete`;
      standaard = goed([{ id: 'weg' }]);
      return schakel;
    },
    then: (klaar: (a: Antwoord) => void) => klaar(antwoord(stap, standaard)),
  };
  for (const naam of ['select', 'eq', 'order', 'limit', 'single', 'maybeSingle', 'overrideTypes']) schakel[naam] = () => schakel;
  return schakel;
}

const emmer = {
  upload: async (pad: string) => antwoord('bestand:upload', goed({ path: pad })),
  remove: async () => antwoord('bestand:remove', goed([])),
  createSignedUrls: async (paden: string[]) =>
    antwoord('bestand:teken', goed(paden.map((path) => ({ path, signedUrl: `https://opslag/${path}?t`, error: null })))),
};

vi.mock('../../src/lib/supabase', () => ({
  supabase: () => ({ from: keten, storage: { from: () => emmer } }),
}));
vi.mock('../../src/lib/observability', () => ({ reportError: () => undefined }));

const {
  TODOFOTO_BUCKET,
  TODOFOTO_MAX_BYTES,
  TODOFOTO_PLAFOND,
  TODOFOTO_TYPES,
  bewaarTodofoto,
  fetchTodofotos,
  prikNieuw,
  todofotoPad,
  verwijderTodofoto,
} = await import('../../src/modules/todos/todofoto');
const { t } = await import('../../src/shared/i18n');

beforeEach(() => {
  stappen = [];
  antwoorden = {};
});

function migraties(): string {
  const map = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
  return readdirSync(map)
    .filter((naam) => naam.endsWith('.sql'))
    .sort()
    .map((naam) => readFileSync(`${map}${naam}`, 'utf8').replace(/^--.*$/gm, ''))
    .join('\n');
}

describe('een foto bewaren', () => {
  it('eerst het bestand en dan de rij', async () => {
    expect(await bewaarTodofoto(ME, BEELD)).toEqual({ ok: true, waarde: 'nieuw' });
    expect(stappen).toEqual(['bestand:upload', 'todo_fotos:insert']);
  });

  it('mislukt de rij, dan gaat het bestand meteen weer weg', async () => {
    antwoorden['todo_fotos:insert'] = fout('iets anders');
    expect(await bewaarTodofoto(ME, BEELD)).toEqual({ ok: false, melding: t('todofoto.bewaren_mislukt') });
    expect(stappen.at(-1)).toBe('bestand:remove');
  });

  it('valt alleen het antwoord weg, dan blijft het bestand staan: de rij kan er zijn', async () => {
    antwoorden['todo_fotos:insert'] = { data: null, error: { message: 'Failed to fetch', code: '' } };
    expect((await bewaarTodofoto(ME, BEELD)).ok).toBe(false);
    expect(stappen).toEqual(['bestand:upload', 'todo_fotos:insert']);
  });

  it('zegt welke van de twee grenzen bereikt is', async () => {
    antwoorden['bestand:upload'] = fout("Te veel foto's in To-do vandaag (11).");
    expect(await bewaarTodofoto(ME, BEELD)).toEqual({ ok: false, melding: t('todofoto.rem_bereikt') });
    antwoorden = { 'todo_fotos:insert': fout("Te veel foto's in To-do (plafond 10)") };
    expect(await bewaarTodofoto(ME, BEELD)).toEqual({ ok: false, melding: t('todofoto.vol', { max: 10 }) });
  });

  it('een te groot of ander bestand gaat niet de lucht in', async () => {
    const groot = { data: new Uint8Array(TODOFOTO_MAX_BYTES + 1), mime: 'image/jpeg' };
    expect((await bewaarTodofoto(ME, groot)).ok).toBe(false);
    expect((await bewaarTodofoto(ME, { ...BEELD, mime: 'image/svg+xml' })).ok).toBe(false);
    expect(stappen).toEqual([]);
  });
});

describe('een foto verwijderen', () => {
  it('eerst de rij en dan het bestand', async () => {
    expect((await verwijderTodofoto({ id: 'f', pad: `${ME}/a.jpg` })).ok).toBe(true);
    expect(stappen).toEqual(['todo_fotos:delete', 'bestand:remove']);
  });

  it('is de rij niet geraakt, dan blijft het bestand', async () => {
    antwoorden['todo_fotos:delete'] = goed([]);
    expect((await verwijderTodofoto({ id: 'f', pad: `${ME}/a.jpg` })).ok).toBe(false);
    expect(stappen).toEqual(['todo_fotos:delete']);
  });
});

describe('een foto tonen', () => {
  it('geeft een ondertekende url, en niets als het tekenen mislukt', async () => {
    const pad = `${ME}/a.jpg`;
    antwoorden['todo_fotos:lees'] = goed([{ id: 'f', pad }]);
    expect((await fetchTodofotos(ME))[0]?.url).toBe(`https://opslag/${pad}?t`);
    antwoorden['bestand:teken'] = fout('nee');
    expect((await fetchTodofotos(ME))[0]?.url).toBeNull();
    antwoorden['bestand:teken'] = goed([{ path: pad, signedUrl: '', error: 'weg' }]);
    expect((await fetchTodofotos(ME))[0]?.url).toBeNull();
  });
});

describe('een nieuw actiepunt prikken', () => {
  it('lukt alleen de taak, dan zegt de melding dat de speld ontbreekt', async () => {
    antwoorden['todo_items:insert'] = goed({ id: 'taak', body: 'Lamp', todo_details: null, todo_omschrijvingen: null });
    antwoorden['todo_details:insert'] = fout('weg');
    const uit = await prikNieuw(ME, 'Lamp', 'f', { x: 0.5, y: 0.5 });
    expect(uit).toEqual({ ok: false, melding: t('todofoto.alleen_taak') });
  });
});

describe('de app en de database zeggen hetzelfde', () => {
  const sql = migraties();

  it('dezelfde emmer, grens en soorten', () => {
    const rij = /values \('todofotos', 'todofotos', false, (\d+),\s*array\[([^\]]+)\]/.exec(sql);
    expect(TODOFOTO_BUCKET).toBe('todofotos');
    expect(Number(rij?.[1])).toBe(TODOFOTO_MAX_BYTES);
    expect(rij?.[2]?.match(/image\/\w+/g)).toEqual([...TODOFOTO_TYPES]);
  });

  it('hetzelfde plafond', () => {
    const plafond = [...sql.matchAll(/function public\.todo_fotos_plafond\(\)[^;]*?\$\$ select (\d+)/g)].at(-1)?.[1];
    expect(Number(plafond)).toBe(TODOFOTO_PLAFOND);
  });

  it('elk pad dat de app maakt past in de CHECK', () => {
    const vorm = /pad ~ \('\^' \|\| user_id::text \|\| '([^']+)'\)/.exec(sql)?.[1] ?? 'ontbreekt';
    for (const mime of TODOFOTO_TYPES) expect(todofotoPad(ME, mime)).toMatch(new RegExp(`^${ME}${vorm}`));
  });
});
