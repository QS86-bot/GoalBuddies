import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * QS8-971 — de tekst van een AI-aanvraag blijft 30 dagen staan, het bedrag blijft
 * (migratie 0401, besluit Quinten 22-12-2026).
 *
 * ⚠️ De naden: de wisser naast de poort (`vraag_ai_job()` als gebruiker), naast de
 *    claim van de Doelcoach (als `service_role`), en naast de planning (het
 *    commando dat `cron.schedule()` krijgt, wordt hier uitgevoerd).
 *
 * ⚠️ Elke toets draait in één transactie die eindigt op `rollback`.
 */

const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'wis_oude_ai_teksten'",
  import.meta.url,
);

const MIGRATIES = join(__dirname, '..', '..', 'supabase', 'migrations');
const MIGRATIE = readFileSync(
  join(MIGRATIES, readdirSync(MIGRATIES).find((n) => n.includes('_ai_tekst_wordt_na_dertig_dagen'))!),
  'utf8',
);

const ALS_GEBRUIKER = `
  select set_config('request.jwt.claims',
    json_build_object('sub', current_setting('t.wie'), 'role', 'authenticated')::text, true);
  set local role authenticated;
`;

/** Eén gebruiker met een doel en een mijlpaal, en `job()` om er rijen onder te zetten. */
const OPZET = `
  select set_config('t.wie', shim_maak_gebruiker('ai-termijn@proef.test', 'Termijn')::text, true);
  insert into goals (owner_id, title, target_date)
    values (current_setting('t.wie')::uuid, 'Doel', current_date + 100);
  select set_config('t.doel',
    (select id from goals where owner_id = current_setting('t.wie')::uuid)::text, true);
  insert into milestones (goal_id, title, order_index) values (current_setting('t.doel')::uuid, 'Mijlpaal', 1);
  select set_config('t.mijlpaal',
    (select id from milestones where goal_id = current_setting('t.doel')::uuid)::text, true);
`;

interface Job {
  readonly naam: string;
  readonly oud: string;
  readonly kind?: string;
  readonly status?: string;
  readonly input?: string;
  readonly hash?: string;
  readonly output?: string;
  readonly fout?: string;
}

const GEHEIM = `'{"zin":"Geheime zin"}'`;
const TIP = `json_build_object('milestone_id', current_setting('t.mijlpaal'))::text`;

/** Een rij met tekst in elk veld, tenzij anders gevraagd. */
function job(j: Job): string {
  return `
    select set_config('t.${j.naam}', gen_random_uuid()::text, true);
    insert into ai_jobs (id, user_id, goal_id, kind, status, input, input_hash, output, error,
                         model, input_tokens, output_tokens, cost_cents, created_at, finished_at)
    values (current_setting('t.${j.naam}')::uuid, current_setting('t.wie')::uuid,
      current_setting('t.doel')::uuid, '${j.kind ?? 'plan'}', '${j.status ?? 'done'}',
      (${j.input ?? GEHEIM})::jsonb, ${j.hash ?? `'geheime-hash'`},
      (${j.output ?? `'{"plan":"Geheim plan"}'`})::jsonb, ${j.fout ?? `'Geheime fout'`},
      'model-x', 1200, 800, 2.5, now() - interval '${j.oud}', now() - interval '${j.oud}');
  `;
}

function rijen(sql: string): string[] {
  return psql(`begin; ${OPZET} ${sql} rollback;`)
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.startsWith('R:'));
}

const WIS = `select wis_oude_ai_teksten();`;
const RIJ = (naam: string, wat: string) =>
  `select 'R:' || concat_ws('|', ${wat}) from ai_jobs j where j.id = current_setting('t.${naam}')::uuid;`;

describe.skipIf(!beschikbaar)('QS8-971 — AI-tekst heeft een bewaartermijn', () => {
  it.each(['plan', 'milestones', 'weekly_goals'])(
    'wist bij %s de tekst na 30 dagen, laat de rest staan, en raakt een jongere rij niet aan',
    (kind) => {
      const heel = `to_jsonb(j)::text ilike '%gehei%'`;
      const rest = `to_jsonb(j) - '{input,input_hash,output,error}'::text[]`;
      const uit = rijen(`
        ${job({ naam: 'oud', oud: '30 days 1 minute', kind })}
        ${job({ naam: 'jong', oud: '29 days 23 hours', kind })}
        select set_config('t.voor', (select (${rest})::text from ai_jobs j where j.id = current_setting('t.oud')::uuid), true);
        ${WIS}
        ${RIJ('oud', `${heel}, j.input = '{}', j.input_hash = '', j.output is null, j.error is null`)}
        ${RIJ('oud', `(${rest})::text = current_setting('t.voor'), j.user_id is not null, j.goal_id is not null, j.cost_cents`)}
        ${RIJ('jong', `${heel}, j.input = ${GEHEIM}::jsonb, j.input_hash, j.output is null, j.error`)}
      `);
      expect(uit).toEqual(['R:f|t|t|t|t', 'R:t|t|t|2.5000', 'R:t|t|geheime-hash|f|Geheime fout']);
    },
  );

  it('verandert de kosten per week en per gebruiker niet', () => {
    const som = `select 'R:' || (select sum(kosten_cent) from ai_kosten_per_week(20)) || '|' ||
      (select sum(cost_cents) from ai_jobs where user_id = current_setting('t.wie')::uuid);`;
    const uit = rijen(`${job({ naam: 'oud', oud: '40 days' })} ${som} ${WIS} ${RIJ('oud', `j.input = '{}'`)} ${som}`);
    expect(uit[1]).toBe('R:t');
    expect(uit[2]).toBe(uit[0]);
    expect(uit[0]).toMatch(/\|2\.5000$/);
  });

  it('wist van een tip alleen de kopie: het mijlpaal-id, de tip zelf en de rem van drie blijven', () => {
    const tip = (naam: string) => job({ naam, oud: '31 days', kind: 'milestone_tip', input: TIP, status: 'failed' });
    const uit = rijen(`
      ${tip('a')} ${tip('b')} ${tip('c')}
      insert into milestone_tips (milestone_id, user_id, body, locale)
        values (current_setting('t.mijlpaal')::uuid, current_setting('t.wie')::uuid, 'De tip die blijft staan', 'nl');
      ${WIS}
      ${RIJ('a', `j.input = (${TIP})::jsonb, j.input_hash = '', j.output is null, j.error is null`)}
      select 'R:' || body from milestone_tips where milestone_id = current_setting('t.mijlpaal')::uuid;
      delete from milestone_tips where milestone_id = current_setting('t.mijlpaal')::uuid;
      ${ALS_GEBRUIKER}
      select 'R:' || (vraag_ai_job('milestone_tip', current_setting('t.doel')::uuid, (${TIP})::jsonb) ->> 'reason');
    `);
    expect(uit).toEqual(['R:t|t|t|t', 'R:De tip die blijft staan', 'R:opgegeven']);
  });

  it.each(['done', 'queued', 'running'])(
    'geeft na het wissen geen hit op een oude %s-rij: dezelfde zin wordt een nieuwe aanvraag',
    (status) => {
      const vraag = `select 'R:' || concat_ws('|', a->>'reason', a->>'job_id' = current_setting('t.oud'))
        from vraag_ai_job('plan', null, ${GEHEIM}::jsonb) a;`;
      const oud = job({ naam: 'oud', oud: '31 days', status, hash: `md5((${GEHEIM}::jsonb)::text)` });
      expect(rijen(`${oud} ${WIS} ${ALS_GEBRUIKER} ${vraag}
        select 'R:' || count(*) from ai_jobs where input = ${GEHEIM}::jsonb and status = 'queued';`)).toEqual([
        'R:queued|f',
        'R:1',
      ]);
    },
  );

  // De claim zoals `doelcoach/index.ts` hem doet, als dezelfde rol.
  const CLAIM = `set local role service_role;
    update ai_jobs set status = 'running' where id = current_setting('t.oud')::uuid and status = 'queued';`;

  it('laat een gewiste aanvraag niet starten, dus er is nooit een betaalde lege vraag', () => {
    const oud = job({ naam: 'oud', oud: '31 days', status: 'queued' });
    expect(() => rijen(`${oud} ${WIS} ${CLAIM}`)).toThrow(/ai_vraag_is_leeg/);
    // Dezelfde claim vóór het wissen lukt, en een oude tip draagt zijn id nog.
    // Batch M: sinds 0399 (QS8-979) start geen job die ouder is dan een uur. Wat hieronder telt is of déze poort precies
    //    is, dus de job wordt vóór de claim weer jong gemaakt; het wissen is dan al gebeurd.
    const VERS = `update ai_jobs set created_at = now() where id = current_setting('t.oud')::uuid;`;
    expect(rijen(`${oud} ${VERS} ${CLAIM} ${RIJ('oud', 'j.status')}`)).toEqual(['R:running']);
    const tip = job({ naam: 'oud', oud: '31 days', status: 'queued', kind: 'milestone_tip', input: TIP });
    expect(rijen(`${tip} ${WIS} ${VERS} ${CLAIM} ${RIJ('oud', 'j.status')}`)).toEqual(['R:running']);
  });

  it('boekt het bedrag van een laat afgeronde job, en wist zijn antwoord bij de volgende run', () => {
    const uit = rijen(`
      ${job({ naam: 'oud', oud: '31 days', status: 'running', output: 'null' })}
      ${WIS}
      set local role service_role;
      update ai_jobs set status = 'done', output = '{"plan":"Geheim"}', cost_cents = 1.7
       where id = current_setting('t.oud')::uuid;
      reset role;
      ${WIS}
      ${RIJ('oud', 'j.status, j.cost_cents, j.output is null')}
    `);
    expect(uit).toEqual(['R:done|1.7000|t']);
  });

  // ⚠️ Elk veld los: de voorwaarde staat in de index, de wisser én de telling. Mist
  //    er één een veld, dan blijft juist die tekst staan zonder dat iets het zegt.
  const LEEG = { input: `'{}'`, hash: `''`, output: 'null', fout: 'null' };
  it.each([
    ['input', { ...LEEG, input: GEHEIM }],
    ['input_hash', { ...LEEG, hash: `'h'` }],
    ['output', { ...LEEG, output: `'{"a":1}'` }],
    ['error', { ...LEEG, fout: `'f'` }],
  ])('ziet een rij met alleen %s, in de telling en in de wisser, en is daarna klaar', (_veld, velden) => {
    const tel = `select 'R:' || (ai_teksten_over_termijn() - current_setting('t.basis')::int);`;
    const uit = rijen(`
      select set_config('t.basis', ai_teksten_over_termijn()::text, true);
      ${job({ naam: 'oud', oud: '30 days 4 hours', ...velden })}
      ${tel}
      ${WIS}
      select 'R:' || ai_teksten_over_termijn();
      select 'R:' || wis_oude_ai_teksten();
    `);
    expect(uit).toEqual(['R:1', 'R:0', 'R:0']);
  });

  it('telt een rij binnen de speling van drie uur nog niet', () => {
    const uit = rijen(`
      select set_config('t.basis', ai_teksten_over_termijn()::text, true);
      ${job({ naam: 'oud', oud: '30 days 1 hour' })}
      select 'R:' || (ai_teksten_over_termijn() - current_setting('t.basis')::int);
    `);
    expect(uit).toEqual(['R:0']);
  });

  it('telt een oude tip die net is afgerond nog niet, en drie uur later wel (security-review)', () => {
    const tel = `select 'R:' || (ai_teksten_over_termijn() - current_setting('t.basis')::int);`;
    const klaar = (sinds: string) =>
      `update ai_jobs set status = 'done', output = '{"tip":"Geheim"}', finished_at = now() - interval '${sinds}'
        where id = current_setting('t.oud')::uuid;`;
    const uit = rijen(`
      select set_config('t.basis', ai_teksten_over_termijn()::text, true);
      ${job({ naam: 'oud', oud: '31 days', status: 'running', kind: 'milestone_tip', input: TIP })}
      ${WIS} ${klaar('1 minute')} ${tel} ${klaar('4 hours')} ${tel}
    `);
    expect(uit).toEqual(['R:0', 'R:1']);
  });

  it('is alleen voor de eigenaar aan te roepen; de telling ook voor service_role', () => {
    const mag = (functie: string) =>
      psql(`select string_agg(r || '=' || has_function_privilege(r, 'public.${functie}', 'execute'), ',' order by r)
              from unnest(array['anon','authenticated','service_role']) r`);
    expect(mag('wis_oude_ai_teksten(integer)')).toBe('anon=false,authenticated=false,service_role=false');
    expect(mag('ai_teksten_over_termijn()')).toBe('anon=false,authenticated=false,service_role=true');
    // Invoker: het recht op de functie alleen is niet genoeg, hij moet ook kunnen lezen.
    expect(rijen(`set local role service_role; select 'R:' || (ai_teksten_over_termijn() >= 0);`)).toEqual(['R:true']);
  });

  it('plant de wisser elk uur, en het geplande commando wist echt', () => {
    // pg_cron bestaat lokaal niet; de nep-`cron` vangt op wat de migratie plant.
    const uit = rijen(`
      create schema cron;
      create table cron.vangst (naam text, schema text, opdracht text);
      create function cron.schedule(text, text, text) returns bigint language sql
        as $f$ insert into cron.vangst values ($1, $2, $3); select 1::bigint $f$;
      ${MIGRATIE}
      select 'R:' || naam || '|' || schema from cron.vangst;
      ${job({ naam: 'oud', oud: '31 days' })}
      do $d$ declare o text; begin select opdracht into strict o from cron.vangst; execute o; end $d$;
      ${RIJ('oud', `j.input = '{}', j.output is null`)}
    `);
    expect(uit).toEqual(['R:wis-oude-ai-teksten|20 * * * *', 'R:t|t']);
  });
});
