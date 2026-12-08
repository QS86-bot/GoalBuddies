import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * De belofte: **stopt de matcher op zijn tijdsbudget, dan ziet iemand dat** —
 * QS8-865.
 *
 * ⚠️⚠️ **Waarom.** Sinds QS8-854 (#880) stopt `vorm_buddygroepen()` na zijn budget
 *    en zegt hij `tijd_op: true`. Staan er vooraan meer onvormbare bakken dan in
 *    dat budget passen, dan gebeurt dat elke run, en antwoordde `koppelen` elke
 *    run `ok: true, gevormd: 0`: de bakken erachter verhongerden zonder dat
 *    iemand het zag. Een onderdeel kon kloppen (de matcher meldt het) terwijl het
 *    geheel het wegslikte (regel 18).
 *
 * De naad loopt over drie schakels, en deze test raakt ze alle drie:
 *   1. de échte handler zet `tijd_op` door in zijn antwoord, als `volledig: false`;
 *   2. dat antwoord valt onder het patroon waarmee `oogst_uurjob_antwoorden()`
 *      (de laatste definitie in de migraties) een run als mislukt telt, zodat de
 *      hartslag en `uurjobs:controle` het zien;
 *   3. er gaat een melding uit, met alleen tellingen.
 *
 * ⚠️ De nagemaakte client is een opname, geen gedrag; zie `koppelen-op-pg-cron.test.ts`.
 */

type Afhandelaar = (req: Request) => Response | Promise<Response>;

const db = { rpcs: [] as string[], vorm: {} as Record<string, unknown> };
const meldingen: { waar: string; extra: Record<string, unknown> }[] = [];

async function rpc(naam: string): Promise<{ data: unknown; error: unknown }> {
  db.rpcs.push(naam);
  if (naam === 'neem_uurjob_slot') return { data: true, error: null };
  if (naam === 'verloop_buddyzoekopdrachten') return { data: 0, error: null };
  if (naam === 'sluit_uurjob_venster') return { data: true, error: null };
  return { data: db.vorm, error: null };
}

vi.mock('jsr:@supabase/supabase-js@2', () => ({ createClient: () => ({ rpc }) }));
vi.mock('../../supabase/functions/_shared/melden.ts', () => ({
  meld: (_fout: unknown, waar: string, extra: Record<string, unknown> = {}) => {
    meldingen.push({ waar, extra });
    return Promise.resolve('verstuurd');
  },
}));

function serviceRoleToken(): string {
  const deel = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${deel({ alg: 'HS256' })}.${deel({ role: 'service_role' })}.x`;
}

async function draai(vorm: Record<string, unknown>) {
  db.vorm = vorm;
  vi.resetModules();
  let gevangen: Afhandelaar | undefined;
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: {
      get: (k: string) =>
        ({ SUPABASE_URL: 'https://proef.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'sleutel' } as Record<string, string>)[k],
    },
    serve: (a: Afhandelaar) => {
      gevangen = a;
      return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
    },
  };
  const naam = 'koppelen';
  await import(`../../supabase/functions/${naam}/index.ts`);
  if (gevangen === undefined) throw new Error('koppelen gaf geen handler aan Deno.serve');
  const antwoord = await gevangen(
    new Request('https://proef.supabase.co/functions/v1/koppelen', {
      method: 'POST',
      headers: { Authorization: `Bearer ${serviceRoleToken()}` },
    }),
  );
  const tekst = await antwoord.text();
  return { status: antwoord.status, tekst, body: JSON.parse(tekst) as Record<string, unknown> };
}

/** Het patroon van de laatste `oogst_uurjob_antwoorden()` in de migraties. */
function oogstPatroon(): { ok: string; onvolledig: string } {
  const map = join(__dirname, '..', '..', 'supabase', 'migrations');
  const sql = readdirSync(map)
    .filter((n) => n.endsWith('.sql'))
    .sort()
    .map((n) => readFileSync(join(map, n), 'utf8'))
    .join('\n');
  const lichamen = [...sql.matchAll(/create or replace function public\.oogst_uurjob_antwoorden\(\)[\s\S]*?\n\$\$;/g)];
  const laatste = lichamen.at(-1)?.[0] ?? '';
  const ok = /r\.content like '%([^%']+)%'/.exec(laatste)?.[1] ?? '';
  const onvolledig = /r\.content not like '%([^%']+)%'/.exec(laatste)?.[1] ?? '';
  return { ok, onvolledig };
}

/** Wat de oogst met een antwoord doet: `like` op de ruwe JSON-tekst, zoals Postgres. */
function oogstTeltGeslaagd(status: number, tekst: string): boolean {
  const { ok, onvolledig } = oogstPatroon();
  return status === 200 && tekst.includes(ok) && !tekst.includes(onvolledig);
}

beforeEach(() => {
  db.rpcs = [];
  meldingen.length = 0;
});

afterEach(() => {
  delete (globalThis as { Deno?: unknown }).Deno;
});

describe('koppelen laat tijd_op niet vallen (QS8-865)', () => {
  it('leest het oogstpatroon echt uit de migraties', () => {
    const { ok, onvolledig } = oogstPatroon();
    expect(ok).toBe('"ok":true');
    expect(onvolledig).toBe('"volledig":false');
  });

  it('zegt tijd_op en volledig:false, meldt het, en de hartslag telt de run als mislukt', async () => {
    const { status, tekst, body } = await draai({ bakken: 30, gevormd: 0, leden: 0, tijd_op: true });
    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, tijd_op: true, volledig: false, gevormd: 0 });
    expect(oogstTeltGeslaagd(status, tekst)).toBe(false);
    expect(meldingen).toEqual([{ waar: 'koppelen', extra: { code: 'koppelen_tijd_op', bakken: 30, gevormd: 0 } }]);
    // Het uur blijft open, zoals na een afgekapte rollover.
    expect(db.rpcs).not.toContain('sluit_uurjob_venster');
  });

  it('is een gewone, volledige run zonder tijd_op, en ook als de sleutel ontbreekt (vóór #880)', async () => {
    for (const vorm of [{ bakken: 3, gevormd: 1, leden: 3, tijd_op: false }, { bakken: 3, gevormd: 1, leden: 3 }]) {
      db.rpcs = [];
      meldingen.length = 0;
      const { status, tekst, body } = await draai(vorm);
      expect(body).toMatchObject({ ok: true, tijd_op: false, volledig: true });
      expect(oogstTeltGeslaagd(status, tekst)).toBe(true);
      expect(meldingen).toEqual([]);
      expect(db.rpcs).toContain('sluit_uurjob_venster');
    }
  });

  // ⚠️ Domeinregel 7: het antwoord en de melding dragen alleen tellingen. Wie er
  //    met wie in een bak zit, is precies wat een logboek niet mag bewaren.
  it('noemt in het antwoord en de melding geen id of naam', async () => {
    const { tekst } = await draai({ bakken: 2, gevormd: 0, leden: 0, tijd_op: true, ids: ['x'] });
    expect(tekst).not.toContain('ids');
    expect(JSON.stringify(meldingen)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
    for (const m of meldingen) expect(Object.keys(m.extra).sort()).toEqual(['bakken', 'code', 'gevormd']);
  });
});
