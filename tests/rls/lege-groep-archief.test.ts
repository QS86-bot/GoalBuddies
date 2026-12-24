import { describe, expect, it } from 'vitest';

import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Zodra het laatste lid weg is, staat de groep in het archief — QS8-1077, migratie 0439.
 *
 * ⚠️ **De naad.** Het vertrek en de groepsstatus zijn elk voor zich getoetst. Wat lekte was de koppeling:
 *    `verwijder_mijn_account()` en `verlaat_groep()` archiveren via `archiveer_groep()`, en die eist een beheerder.
 *    Een automatisch gevormde groep heeft er geen, dus groep 24f0af bleef op productie `active` met nul leden.
 *
 * ⚠️ Elk geval loopt langs een andere weg naar "het laatste lid is weg", in één transactie die eindigt op `rollback`.
 *
 * IJKING (24-12-2026, met de hand, één mutatie per grendel):
 *   - de trigger uit 0439 uitgezet: de drie gevallen zonder beheerder die zelf archiveert vallen om (automatisch,
 *     gewoon lid als laatste, cascade); de beheerder en "er is nog iemand" blijven groen, want die paden bestonden al;
 *   - de telling van overgebleven leden op `false` gezet: vier vallen om, ook "er is nog iemand" en de beheerder (een
 *     tweede archiefrij, want de groep ging al bij het eerste vertrek dicht).
 */

const METEN = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'archiveer_lege_groep'",
  import.meta.url,
);

const als = (wie: string): string => `
  select set_config('request.jwt.claims',
    json_build_object('sub', current_setting('t.${wie}'), 'role', 'authenticated')::text, true);
  set local role authenticated;`;

/** Een groep met twee leden; `automatisch` zonder beheerder, anders is `a` de beheerder. */
const OPZET = (automatisch: boolean): string => `
  set local storage.allow_delete_query = 'false';
  select set_config('t.a', shim_maak_gebruiker('leeg-a-' || gen_random_uuid() || '@proef.test', 'A')::text, true);
  select set_config('t.b', shim_maak_gebruiker('leeg-b-' || gen_random_uuid() || '@proef.test', 'B')::text, true);
  select set_config('t.g', gen_random_uuid()::text, true);
  insert into groups (id, name, created_by, invite_code, invite_revoked, huddle_day, tz, zichtbaarheid, ontdekbaar,
                      automatisch)
  values (current_setting('t.g')::uuid, 'Leeg', null, generate_invite_code(), ${automatisch}, 0, 'Europe/Amsterdam',
          'beschermd', false, ${automatisch});
  insert into group_members (group_id, user_id, role, status) values
    (current_setting('t.g')::uuid, current_setting('t.a')::uuid, '${automatisch ? 'member' : 'admin'}', 'active'),
    (current_setting('t.g')::uuid, current_setting('t.b')::uuid, 'member', 'active');`;

const STAND = (merk: string): string => `
  reset role;
  select '${merk}:' || status || ':' || (
    select count(*) from group_events e
     where e.group_id = g.id and e.event_type = 'group_archived') || ':' || coalesce((
    select e.new_value ->> 'reden' from group_events e
     where e.group_id = g.id and e.event_type = 'group_archived' limit 1), '-')
  from groups g where g.id = current_setting('t.g')::uuid;`;

const regels = (sql: string): string[] =>
  psql(`begin; ${sql} rollback;`)
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => /^[A-Z_]+:/.test(r));

describe.skipIf(!METEN)('een groep zonder leden gaat in het archief (QS8-1077)', () => {
  it('automatisch gevormd, alle leden zeggen hun account op: na het laatste is de groep gearchiveerd', () => {
    expect(
      regels(`${OPZET(true)}
        ${als('a')} select verwijder_mijn_account(); ${STAND('NA_EEN')}
        ${als('b')} select verwijder_mijn_account(); ${STAND('NA_TWEE')}`),
    ).toEqual(['NA_EEN:active:0:-', 'NA_TWEE:archived:1:geen_leden']);
  });

  it('een gewoon lid vertrekt als laatste nadat de beheerder al weg was', () => {
    expect(
      regels(`${OPZET(false)}
        update group_members set status = 'inactive'
         where group_id = current_setting('t.g')::uuid and user_id = current_setting('t.a')::uuid;
        ${STAND('NA_BEHEERDER')}
        ${als('b')} select verlaat_groep(current_setting('t.g')::uuid, true, null); ${STAND('NA_LID')}`),
    ).toEqual(['NA_BEHEERDER:active:0:-', 'NA_LID:archived:1:geen_leden']);
  });

  it('een account dat buiten de app om verwijderd wordt: alleen de cascade loopt', () => {
    expect(
      regels(`${OPZET(true)}
        delete from auth.users where id in (current_setting('t.a')::uuid, current_setting('t.b')::uuid);
        ${STAND('CASCADE')}`),
    ).toEqual(['CASCADE:archived:1:geen_leden']);
  });

  it('een beheerder die als laatste vertrekt: één archiefrij, die van de beheerder', () => {
    expect(
      regels(`${OPZET(false)}
        ${als('b')} select verlaat_groep(current_setting('t.g')::uuid, true, null);
        ${als('a')} select verlaat_groep(current_setting('t.g')::uuid, true, null); ${STAND('BEHEERDER')}`),
    ).toEqual(['BEHEERDER:archived:1:-']);
  });

  it('blijft er iemand over, dan blijft de groep levend', () => {
    expect(
      regels(`${OPZET(true)}
        ${als('a')} select verwijder_mijn_account(); ${STAND('EEN_OVER')}`),
    ).toEqual(['EEN_OVER:active:0:-']);
  });
});
