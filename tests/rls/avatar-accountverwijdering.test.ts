import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { proefId } from './proefid';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De belofte: **wie zijn account verwijdert, is ook zijn profielfoto kwijt** —
 * QS8-970, 0413.
 *
 * De keten heeft twee helften: `verlopen_avatars()` wijst het pad aan en de
 * rollover wist het met `storage.remove()`. De lokale stack heeft geen
 * storage-dienst, dus het wissen van het bestand zelf is hier niet gemeten; de
 * aansluiting tussen de twee helften wel.
 */
const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'verlopen_avatars'",
  import.meta.url,
);

const WEG = proefId(1);
const BLIJFT = proefId(2);
const HALF = proefId(3);

/** Twee accounts met een foto; het eerste verwijdert zichzelf via de app-weg. */
const VOORBEREIDING = `
  begin;
  insert into auth.users (id, email) values
    ('${WEG}', '${WEG}@test.invalid'), ('${BLIJFT}', '${BLIJFT}@test.invalid'), ('${HALF}', '${HALF}@test.invalid');
  insert into storage.objects (bucket_id, name, owner) values
    ('avatars', '${WEG}/a.jpg', '${WEG}'),
    ('avatars', '${BLIJFT}/oud.jpg', '${BLIJFT}'),
    ('avatars', '${HALF}/a.jpg', '${HALF}'),
    ('avatars', 'geen-uuid/a.jpg', null);
  -- Batch M: ná de foto's. Sinds 0407 (QS8-988) weigert de dagteller een upload van een account zonder profielrij.
  delete from public.profiles where id = '${HALF}';
  set local storage.allow_delete_query = 'false';
  select set_config('request.jwt.claims', '{"sub":"${WEG}","role":"authenticated"}', true),
         set_config('request.jwt.claim.sub', '${WEG}', true);
  set local role authenticated;
  select public.verwijder_mijn_account();
  reset role;
`;

function genoemd(pad: string): string {
  const uit = psql(`${VOORBEREIDING}
    select 'uitslag=' || count(*) from public.verlopen_avatars(100000) where pad = '${pad}';
    rollback;`);
  return /uitslag=(\d+)/.exec(uit)?.[1] ?? uit;
}

describe.runIf(beschikbaar)('profielfoto na accountverwijdering', () => {
  it('wijst de foto van het verwijderde account aan', () => {
    expect(genoemd(`${WEG}/a.jpg`)).toBe('1');
  });

  it('wijst de foto van een bestaand account nooit aan, ook niet als niets ernaar verwijst', () => {
    expect(genoemd(`${BLIJFT}/oud.jpg`)).toBe('0');
  });

  it('wijst niets aan van een account dat bestaat maar geen profielrij heeft', () => {
    expect(genoemd(`${HALF}/a.jpg`)).toBe('0');
  });

  it('laat een pad zonder uuid met rust', () => {
    expect(genoemd('geen-uuid/a.jpg')).toBe('0');
  });

  it('is niet aan te roepen door een gebruiker, wel door de rollover', () => {
    const rechten = psql(
      `select has_function_privilege('authenticated', 'public.verlopen_avatars(integer)', 'execute')
          || ',' || has_function_privilege('anon', 'public.verlopen_avatars(integer)', 'execute')
          || ',' || has_function_privilege('service_role', 'public.verlopen_avatars(integer)', 'execute')`,
    );
    expect(rechten).toBe('false,false,true');
  });
});

describe('de rollover wist wat verlopen_avatars() aanwijst', () => {
  const bron = readFileSync('supabase/functions/rollover/index.ts', 'utf8');

  it('loopt de emmer avatars langs en vraagt de paden aan die functie', () => {
    expect(/const EMMERS = \[[^\]]*'avatars'[^\]]*\] as const;/.test(bron)).toBe(true);
    expect(bron).toContain("if (emmer === 'avatars') return await db.rpc('verlopen_avatars'");
  });
});
