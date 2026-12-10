import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { nachtjobsUit } from '../../scripts/uurjobs-controle.mjs';

import {
  beoordeelInstelling,
  beoordeelProef,
  draai,
  schemasUit,
} from '../../scripts/netblootstelling-controle.mjs';

/**
 * `netblootstelling:controle` — QS8-893, optie 1.
 *
 * ⚠️ **De belofte is "`net` is via de Data API niet bereikbaar", en "ongemeten" is
 *    daar geen antwoord op.** Daarom staan hier naast de open en dichte vormen
 *    vooral de vormen die géén van beide zijn: een veld dat ontbreekt, een 401,
 *    een antwoord zonder JSON. Die moeten rood zijn, nooit groen.
 */

describe('schemasUit', () => {
  it.each([
    ['public, graphql_public', ['public', 'graphql_public']],
    ['public,net', ['public', 'net']],
    [' public ,  "Net" ', ['public', 'net']],
    ['', []],
    [null, []],
    [undefined, []],
  ])('%j', (invoer, verwacht) => {
    expect(schemasUit(invoer)).toEqual(verwacht);
  });
});

describe('beoordeelInstelling — open', () => {
  it.each([
    ['net in de exposed schemas', { db_schema: 'public, net', db_extra_search_path: 'public, extensions' }],
    ['net met hoofdletter en aanhalingstekens', { db_schema: 'public,"NET"', db_extra_search_path: '' }],
    ['net alleen in het extra zoekpad', { db_schema: 'public', db_extra_search_path: 'public, extensions, net' }],
  ])('%s', (_naam, cfg) => {
    expect(beoordeelInstelling(cfg).oordeel).toBe('open');
  });
});

describe('beoordeelInstelling — dicht', () => {
  it.each([
    ['de standaard van Supabase', { db_schema: 'public, graphql_public', db_extra_search_path: 'public, extensions' }],
    ['een schema dat op net lijkt', { db_schema: 'public, network, internet', db_extra_search_path: 'netto' }],
    ['geen extra zoekpad', { db_schema: 'public' }],
  ])('%s', (_naam, cfg) => {
    expect(beoordeelInstelling(cfg).oordeel).toBe('dicht');
  });
});

describe('beoordeelInstelling — onbekend, en dus nooit dicht', () => {
  it.each([
    ['geen object', null],
    ['een lege configuratie', {}],
    ['db_schema geen tekst', { db_schema: ['public'] }],
  ])('%s', (_naam, cfg) => {
    expect(beoordeelInstelling(cfg).oordeel).toBe('onbekend');
  });
});

describe('beoordeelProef', () => {
  it('is dicht bij PGRST106', () => {
    expect(beoordeelProef({ status: 406, body: { code: 'PGRST106' } }).oordeel).toBe('dicht');
  });

  it('is open bij een 200', () => {
    expect(beoordeelProef({ status: 200, body: [] }).oordeel).toBe('open');
  });

  it('is open bij een 206, ook met een code in het antwoord', () => {
    expect(beoordeelProef({ status: 206, body: { code: 'PGRST106' } }).oordeel).toBe('open');
  });

  it.each([
    ['een 401 met een andere code', { status: 401, body: { code: 'PGRST301' } }],
    ['een 406 zonder code', { status: 406, body: { message: 'x' } }],
    ['een 404 zonder JSON', { status: 404, body: null }],
    ['een 500', { status: 500, body: {} }],
  ])('is onbekend bij %s', (_naam, antwoord) => {
    expect(beoordeelProef(antwoord).oordeel).toBe('onbekend');
  });
});

describe('draai — de keten tot exitcode', () => {
  afterEach(() => vi.restoreAllMocks());

  const stil = () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    return vi.spyOn(console, 'error').mockImplementation(() => {});
  };

  it('slaat zich zichtbaar over zonder enige sleutel, en is dan geen groen', async () => {
    const fout = stil();
    expect(await draai({})).toBe(0);
    expect(String(fout.mock.calls[0]?.[0])).toMatch(/OVERGESLAGEN/);
  });

  it('is rood zonder sleutel als hij streng draait', async () => {
    stil();
    expect(await draai({ streng: true })).toBe(1);
  });

  it('kiest de Management API boven de proef als er een token is', async () => {
    stil();
    const proef = vi.fn();
    const code = await draai(
      { token: 't', url: 'https://x', anon: 'a' },
      { api: async () => ({ db_schema: 'public', db_extra_search_path: 'public, net' }), proef },
    );
    expect(code).toBe(1);
    expect(proef).not.toHaveBeenCalled();
  });

  it('is groen als de Management API net nergens noemt', async () => {
    stil();
    const code = await draai(
      { token: 't' },
      { api: async () => ({ db_schema: 'public, graphql_public', db_extra_search_path: 'public, extensions' }) },
    );
    expect(code).toBe(0);
  });

  it('valt terug op de REST-proef zonder token, en noemt PGRST106 half gemeten en niet groen', async () => {
    // ⚠️ Security-review QS8-893, punt 7: de proef ziet het extra zoekpad niet.
    //    Zonder deze grendel telde de poort een halve meting als groen.
    const fout = stil();
    const log = vi.spyOn(console, 'log');
    const code = await draai(
      { url: 'https://x', anon: 'a' },
      { proef: async () => ({ status: 406, body: { code: 'PGRST106' } }) },
    );
    expect(code).toBe(0);
    expect(String(fout.mock.calls[0]?.[0])).toMatch(/OVERGESLAGEN/);
    expect(log).not.toHaveBeenCalled();
  });

  it('noemt PGRST106 met --half-is-genoeg groen, maar zegt HALF in de uitvoer', async () => {
    // ⚠️ De dagelijkse workflow (`netproef.yml`, besluit Quinten 10-12-2026).
    stil();
    const log = vi.spyOn(console, 'log');
    const code = await draai(
      { url: 'https://x', anon: 'a', halfIsGenoeg: true },
      { proef: async () => ({ status: 406, body: { code: 'PGRST106' } }) },
    );
    expect(code).toBe(0);
    expect(String(log.mock.calls[0]?.[0])).toMatch(/HALF gemeten/);
    expect(String(log.mock.calls[0]?.[0])).toMatch(/extra zoekpad meet deze proef niet/);
  });

  it('is met --half-is-genoeg nog steeds rood als net open staat', async () => {
    stil();
    const code = await draai(
      { url: 'https://x', anon: 'a', halfIsGenoeg: true },
      { proef: async () => ({ status: 200, body: [] }) },
    );
    expect(code).toBe(1);
  });

  it('is met --half-is-genoeg rood zonder sleutel, en zegt welke repo-variabele je moet zetten', async () => {
    // ⚠️ Een geplande run die niets meet is geen overslag.
    const fout = stil();
    expect(await draai({ halfIsGenoeg: true })).toBe(1);
    expect(String(fout.mock.calls[0]?.[0])).toContain('repo-variabelen SUPABASE_URL en SUPABASE_ANON_KEY');
  });

  it('noemt met --half-is-genoeg de repo-variabele ook als alleen de anon-sleutel ontbreekt', async () => {
    const fout = stil();
    expect(await draai({ url: 'https://x', halfIsGenoeg: true })).toBe(1);
    expect(String(fout.mock.calls[0]?.[0])).toContain('SUPABASE_ANON_KEY');
  });

  it('is met --half-is-genoeg rood bij een onduidbaar antwoord', async () => {
    stil();
    const code = await draai(
      { url: 'https://x', anon: 'a', halfIsGenoeg: true },
      { proef: async () => ({ status: 401, body: { code: 'PGRST301' } }) },
    );
    expect(code).toBe(1);
  });

  it('is rood bij een halve meting als hij streng draait', async () => {
    stil();
    const code = await draai(
      { url: 'https://x', anon: 'a', streng: true },
      { proef: async () => ({ status: 406, body: { code: 'PGRST106' } }) },
    );
    expect(code).toBe(1);
  });

  it('is rood als de proef open is', async () => {
    stil();
    expect(await draai({ url: 'https://x', anon: 'a' }, { proef: async () => ({ status: 200, body: [] }) })).toBe(1);
  });

  it('is rood als de API faalt', async () => {
    stil();
    const code = await draai(
      { token: 't' },
      {
        api: async () => {
          throw new Error('de Management API gaf 401.');
        },
      },
    );
    expect(code).toBe(1);
  });

  it('is rood bij een onduidbaar antwoord', async () => {
    stil();
    expect(
      await draai({ token: 't' }, { api: async () => ({ db_schema: undefined, db_extra_search_path: undefined }) }),
    ).toBe(1);
  });
});

describe('netproef.yml — de dagelijkse proef (besluit Quinten 10-12-2026)', () => {
  const wf = readFileSync(join(import.meta.dirname, '..', '..', '.github', 'workflows', 'netproef.yml'), 'utf8');

  it('draait de controle met --half-is-genoeg', () => {
    // ⚠️ Zonder de vlag is PGRST106 `OVERGESLAGEN` met exitcode 0, en een
    //    geplande run die "overslaat" is in GitHub groen: ongemeten als groen.
    //    Met de vlag is een run zonder sleutel rood.
    expect(wf).toMatch(/run:\s*node scripts\/netblootstelling-controle\.mjs --half-is-genoeg\s*$/m);
  });

  it('leest alleen twee repo-variabelen, geen secret en geen token', () => {
    const genoemd = [...wf.matchAll(/\$\{\{\s*((?:vars|secrets)\.[A-Z_]+)\s*\}\}/g)].map((m) => m[1]).sort();
    // ⚠️ Een variabele en geen secret: de anon-sleutel is openbaar, en het secret
    //    van `deploy-web.yml` is een environment-secret van `productie` dat deze
    //    job niet bereikt.
    expect(genoemd).toEqual(['vars.SUPABASE_ANON_KEY', 'vars.SUPABASE_URL']);
    expect(wf).not.toMatch(/SUPABASE_ACCESS_TOKEN|SERVICE_ROLE/);
  });

  it('krijgt een hartslag van uurjobs.yml, omdat hij dagelijks draait', () => {
    expect(nachtjobsUit({ 'netproef.yml': wf })).toEqual(['netproef.yml']);
  });
});
