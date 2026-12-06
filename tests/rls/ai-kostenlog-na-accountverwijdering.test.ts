import { describe, expect, it } from 'vitest';

import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * QS8-830 — een accountverwijdering laat van het AI-kostenlog alleen het bedrag
 * staan (migratie 0344, besluit Quinten 06-12-2026, optie A).
 *
 * ⚠️ **De naad is de echte route**: `verwijder_mijn_account()` als de gebruiker
 *    zelf, via de cascade `auth.users` → `profiles` → `ai_jobs`. Een test die
 *    alleen `update ai_jobs set user_id = null` doet, toetst de trigger en niet
 *    de belofte: hij blijft groen als de vreemde sleutel nog op `cascade` staat.
 *
 * ⚠️ Elke toets draait in één transactie die eindigt op `rollback`. De ids gaan
 *    via `set_config` en niet via een tijdelijke tabel, zodat ze ook leesbaar
 *    zijn ná `set local role authenticated`.
 */

const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'ai_job_zonder_persoon'",
  import.meta.url,
);

/** Zoals de app: storage weigert een kale delete (zie QS8-692). */
const ALS_DE_APP = `set local storage.allow_delete_query = 'false';`;

const ALS = (wie: 'weg' | 'blijft'): string => `
  select set_config('request.jwt.claims',
    json_build_object('sub', current_setting('t.${wie}'), 'role', 'authenticated')::text, true);
  set local role authenticated;
`;

/**
 * Twee gebruikers. `weg` heeft een afgeronde job met tekst en kosten, en een job
 * die nog loopt aan een doel. `blijft` heeft één afgeronde job.
 */
const OPZET = `
  ${ALS_DE_APP}
  select set_config('t.weg',    shim_maak_gebruiker('ai-weg@proef.test', 'Weg')::text, true);
  select set_config('t.blijft', shim_maak_gebruiker('ai-blijft@proef.test', 'Blijft')::text, true);
  insert into goals (owner_id, title, target_date)
    values (current_setting('t.weg')::uuid, 'Geheime doeltitel', current_date + 100);
  select set_config('t.doel',
    (select id from goals where owner_id = current_setting('t.weg')::uuid)::text, true);
  select set_config('t.klaar', gen_random_uuid()::text, true);
  select set_config('t.loopt', gen_random_uuid()::text, true);
  select set_config('t.ander', gen_random_uuid()::text, true);
  insert into ai_jobs (id, user_id, goal_id, kind, status, input, input_hash, output, error,
                       model, input_tokens, output_tokens, cost_cents, finished_at)
  values
    (current_setting('t.klaar')::uuid, current_setting('t.weg')::uuid, current_setting('t.doel')::uuid,
     'milestones', 'done', '{"title":"Geheime doeltitel"}', 'hash-van-geheim',
     '{"milestones":["Geheim plan"]}', 'Unexpected token G in "Geheim"',
     'model-x', 1200, 800, 2.5, now()),
    (current_setting('t.loopt')::uuid, current_setting('t.weg')::uuid, current_setting('t.doel')::uuid,
     'weekly_goals', 'running', '{"title":"Geheime doeltitel"}', 'hash-van-geheim-2',
     null, null, null, null, null, null, null),
    (current_setting('t.ander')::uuid, current_setting('t.blijft')::uuid, null,
     'plan', 'done', '{"zin":"Iets van blijft"}', 'hash-blijft',
     '{"plan":1}', null, 'model-x', 100, 100, 1.25, now());
`;

/** Verwijdert `weg` langs de route die de app neemt: de RPC, als hijzelf. */
const VERWIJDER = `
  ${ALS('weg')}
  select 'V:' || (verwijder_mijn_account() ->> 'ok');
  reset role;
`;

/** Eén transactie, en alleen de regels die met `R:` beginnen. */
function rijen(sql: string): string[] {
  return psql(`begin; ${OPZET} ${sql} rollback;`)
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.startsWith('R:') || r.startsWith('V:'));
}

describe.skipIf(!beschikbaar)('QS8-830 — het AI-kostenlog overleeft een accountverwijdering', () => {
  it('laat de rijen staan, met het bedrag, zonder persoon, doel of tekst', () => {
    const uit = rijen(`
      ${VERWIJDER}
      select 'R:' || concat_ws('|', count(*), count(user_id), count(goal_id),
               bool_and(input = '{}'::jsonb), bool_and(input_hash = ''),
               count(output), count(error))
        from ai_jobs where id in (current_setting('t.klaar')::uuid, current_setting('t.loopt')::uuid);
      select 'R:' || concat_ws('|', kind, status, model, input_tokens, output_tokens, cost_cents,
               finished_at is not null, created_at is not null)
        from ai_jobs where id = current_setting('t.klaar')::uuid;
    `);
    // De verwijdering is gelukt, en het account is echt weg.
    expect(uit[0]).toBe('V:true');
    // Twee rijen, geen persoon, geen doel, lege invoer en hash, geen uitvoer of fout.
    expect(uit[1]).toBe('R:2|0|0|t|t|0|0');
    // Wat blijft: soort, status, model, tokens, bedrag en de tijden.
    expect(uit[2]).toBe('R:milestones|done|model-x|1200|800|2.5000|t|t');
  });

  it('laat geen woord van de gebruiker achter in de rij', () => {
    const uit = rijen(`
      ${VERWIJDER}
      select 'R:' || count(*) from ai_jobs j
       where j.id in (current_setting('t.klaar')::uuid, current_setting('t.loopt')::uuid);
      select 'R:' || count(*) from ai_jobs j
       where j.id in (current_setting('t.klaar')::uuid, current_setting('t.loopt')::uuid)
         and to_jsonb(j)::text ilike '%geheim%';
    `);
    // ⚠️ Eerst dat de rijen er nog zijn: zonder die regel is "geen woord" ook
    //    waar als de cascade ze gewoon gewist heeft (met de hand gemeten).
    expect(uit.slice(1)).toEqual(['R:2', 'R:0']);
  });

  it('is voor geen enkele gebruiker leesbaar, en telt niet in een ander zijn quotum', () => {
    const uit = rijen(`
      ${VERWIJDER}
      select 'R:' || count(*) from ai_jobs
       where user_id is null
         and id in (current_setting('t.klaar')::uuid, current_setting('t.loopt')::uuid);
      ${ALS('blijft')}
      select 'R:' || count(*) from ai_jobs where user_id is null;
      select 'R:' || count(*) from ai_jobs;
      select 'R:' || (ai_verbruik() ->> 'gebruikt_cent');
    `);
    // Niets zonder persoon; alleen zijn eigen job; en alleen zijn eigen kosten
    // (1.25, met het voorschot van 3 cent als bodem uit 0182).
    // Eerst als eigenaar van de tabel: onze twee rijen zonder persoon bestaan.
    // (Andere suites laten ook rijen zonder persoon achter; vandaar het filter.)
    expect(uit.slice(1)).toEqual(['R:2', 'R:0', 'R:1', 'R:3']);
  });

  it('boekt de kosten van een job die nog liep, en wist zijn antwoord', () => {
    // De Doelcoach rondt een lopende job af ná de verwijdering, als service_role.
    const uit = rijen(`
      ${VERWIJDER}
      set local role service_role;
      update ai_jobs set status = 'done', output = '{"weekdoelen":["Geheim"]}', model = 'model-x',
             input_tokens = 900, output_tokens = 300, cost_cents = 1.7, finished_at = now()
       where id = current_setting('t.loopt')::uuid;
      reset role;
      select 'R:' || concat_ws('|', status, cost_cents, output is null, user_id is null)
        from ai_jobs where id = current_setting('t.loopt')::uuid;
    `);
    expect(uit.at(-1)).toBe('R:done|1.7000|t|t');
  });

  it('weigert een rij zonder persoon met tekst, ook als de trigger uit staat', () => {
    // De CHECK is de grendel; de trigger is maar een schrijver.
    // ⚠️ `session_replication_role` en geen `disable trigger`: die laatste geldt
    //    voor élke verbinding en houdt een tabelslot vast (QS8-481). Dit geldt
    //    alleen in deze transactie. Een CHECK blijft ook in `replica` gelden.
    expect(() =>
      psql(`begin; ${OPZET}
        set local session_replication_role = replica;
        update ai_jobs set user_id = null where id = current_setting('t.ander')::uuid;
        rollback;`),
    ).toThrow(/ai_jobs_zonder_persoon_zonder_tekst/);
  });

  it('staat op set null naar profiles', () => {
    expect(
      psql(`select pg_get_constraintdef(oid) from pg_constraint
             where conname = 'ai_jobs_user_id_fkey' and conrelid = 'public.ai_jobs'::regclass`),
    ).toBe('FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL');
  });
});
