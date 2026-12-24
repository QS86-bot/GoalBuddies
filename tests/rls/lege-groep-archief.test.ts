import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { psql, psqlParallel, stackBeschikbaarOfFaal } from './psql-stack';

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
 *     tweede archiefrij, want de groep ging al bij het eerste vertrek dicht);
 *   - de teamregel (`v_org is not null`) op `false` gezet: alleen de teamtoets valt om.
 */

const METEN = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'archiveer_lege_groep'",
  import.meta.url,
);

const als = (wie: string): string => `
  select set_config('request.jwt.claims',
    json_build_object('sub', current_setting('t.${wie}'), 'role', 'authenticated')::text, true);
  set local role authenticated;`;

/** Een organisatie met `a` als beheerder en `b` als lid, vóór de groep: de organisatie van een groep ligt vast. */
const ORGANISATIE = `
  insert into organizations (id, name, created_by) values (current_setting('t.o')::uuid, 'Org', current_setting('t.a')::uuid);
  insert into organization_members (organization_id, user_id, role) values
    (current_setting('t.o')::uuid, current_setting('t.a')::uuid, 'admin'),
    (current_setting('t.o')::uuid, current_setting('t.b')::uuid, 'member');`;

/** Een groep met twee leden; `automatisch` zonder beheerder, anders is `a` de beheerder. */
const OPZET = (automatisch: boolean, team = false): string => `
  set local storage.allow_delete_query = 'false';
  select set_config('t.a', shim_maak_gebruiker('leeg-a-' || gen_random_uuid() || '@proef.test', 'A')::text, true);
  select set_config('t.b', shim_maak_gebruiker('leeg-b-' || gen_random_uuid() || '@proef.test', 'B')::text, true);
  select set_config('t.g', gen_random_uuid()::text, true);
  select set_config('t.o', gen_random_uuid()::text, true);
  ${team ? ORGANISATIE : ''}
  insert into groups (id, name, created_by, invite_code, invite_revoked, huddle_day, tz, zichtbaarheid, ontdekbaar,
                      automatisch, organization_id)
  values (current_setting('t.g')::uuid, 'Leeg', null, generate_invite_code(), ${automatisch}, 0, 'Europe/Amsterdam',
          'beschermd', false, ${automatisch}, ${team ? "current_setting('t.o')::uuid" : 'null'});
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

  it('een teamgroep blijft levend, zoals in 0403 (QS8-659, A1): een gearchiveerd team kan niemand heropenen', () => {
    expect(
      regels(`${OPZET(false, true)}
        update group_members set status = 'inactive' where group_id = current_setting('t.g')::uuid;
        ${STAND('TEAM')}`),
    ).toEqual(['TEAM:active:0:-']);
  });
});

/**
 * Twee leden die tegelijk opzeggen lopen niet vast — securityreview van QS8-1077.
 *
 * ⚠️ Het slot van 0403 nagebootst: `verwijder_mijn_account()` houdt een `for key share` op al zijn groepen, en daarna
 *    loopt de cascade. Met `for update` in de trigger wachtten twee zulke transacties op elkaar (40P01). De slaap zorgt
 *    dat beide hun `key share` hebben voordat een van beide verwijdert. Deze toets commit en ruimt zelf op.
 *
 * IJKING (24-12-2026, met de hand): met `for update` in de functie faalt deze toets met `deadlock detected`.
 */
describe.skipIf(!METEN)('tegelijk opzeggen (QS8-1077)', () => {
  it('geeft geen deadlock, en de groep staat daarna in het archief', async () => {
    const uit = psql(`${OPZET(true).replace("set local storage.allow_delete_query = 'false';", '')}
      select 'IDS:' || current_setting('t.a') || ',' || current_setting('t.b') || ',' || current_setting('t.g');`);
    const [a, b, g] = (/IDS:(\S+)/.exec(uit)?.[1] ?? '').split(',');
    if (!a || !b || !g) throw new Error(`opzet mislukt: ${uit}`);
    try {
      const sessie = (wie: string) => `begin;
        select 1 from groups where id = '${g}' for key share;
        select pg_sleep(0.6);
        delete from group_members where group_id = '${g}' and user_id = '${wie}';
        commit;`;
      await psqlParallel([sessie(a), sessie(b)], { gelijktijdig: 2 });
      expect(psql(`select status from groups where id = '${g}'`).trim()).toBe('archived');
    } finally {
      psql(`delete from groups where id = '${g}'; delete from auth.users where id in ('${a}', '${b}');`);
    }
  });
});

/**
 * De eenmalige inhaalslag onderaan 0439: de groepen die al zonder leden stonden — besluit Quinten 24-12-2026.
 *
 * ⚠️ De toets draait het blok uit het migratiebestand zelf, niet een kopie: een kopie blijft groen als het bestand
 *    verandert. Hij draait het twee keer, want "eenmalig" moet ook bij een tweede run waar zijn.
 * ⚠️ De opzet zet de leden op `inactive` met `session_replication_role = replica`, zodat de trigger niet vuurt: zo
 *    staat er een lege groep die nog levend is, zoals 24f0af op productie.
 *
 * IJKING (24-12-2026, met de hand, één mutatie per grendel):
 *   - het blok weggehaald uit het bestand: de toets werpt (marker niet gevonden);
 *   - `g.organization_id is null` weggehaald: het team valt om (`archived`);
 *   - de telling van levende leden weggehaald: de groep met een lid valt om;
 *   - `g.status <> 'archived'` weggehaald: de tweede run schrijft een tweede spoorrij.
 */
const INHAAL = (() => {
  const bron = readFileSync(
    new URL('../../supabase/migrations/0439_een_groep_zonder_leden_gaat_in_het_archief.sql', import.meta.url),
    'utf8',
  );
  const begin = bron.indexOf('-- Eenmalige inhaalslag:');
  if (begin < 0) throw new Error('de inhaalslag staat niet meer in 0439');
  return bron.slice(begin);
})();

const LEGE_GROEP = (sleutel: string, team: boolean, nogEenLid: boolean): string => `
  select set_config('t.${sleutel}', gen_random_uuid()::text, true);
  ${team ? ORGANISATIE : ''}
  insert into groups (id, name, created_by, invite_code, invite_revoked, huddle_day, tz, zichtbaarheid, ontdekbaar,
                      automatisch, organization_id)
  values (current_setting('t.${sleutel}')::uuid, 'Leeg', null, generate_invite_code(), true, 0, 'Europe/Amsterdam',
          'beschermd', false, true, ${team ? "current_setting('t.o')::uuid" : 'null'});
  insert into group_members (group_id, user_id, role, status) values
    (current_setting('t.${sleutel}')::uuid, current_setting('t.a')::uuid, 'member', 'active'),
    (current_setting('t.${sleutel}')::uuid, current_setting('t.b')::uuid, 'member', 'active');
  set local session_replication_role = replica;
  update group_members set status = 'inactive'
   where group_id = current_setting('t.${sleutel}')::uuid
     ${nogEenLid ? "and user_id = current_setting('t.a')::uuid" : ''};
  set local session_replication_role = origin;`;

const STAND_VAN = (merk: string, sleutel: string): string => `
  select '${merk}:' || g.status || ':' || (
    select count(*) from group_events e
     where e.group_id = g.id and e.event_type = 'group_archived'
       and e.new_value ->> 'reden' = 'geen_leden_inhaal')
  from groups g where g.id = current_setting('t.${sleutel}')::uuid;`;

describe.skipIf(!METEN)('de inhaalslag voor groepen die al leeg waren (QS8-1077)', () => {
  it('archiveert een lege groep één keer, en laat een team en een groep met een lid staan', () => {
    expect(
      regels(`
        set local storage.allow_delete_query = 'false';
        select set_config('t.a', shim_maak_gebruiker('inhaal-a-' || gen_random_uuid() || '@proef.test', 'A')::text, true);
        select set_config('t.b', shim_maak_gebruiker('inhaal-b-' || gen_random_uuid() || '@proef.test', 'B')::text, true);
        select set_config('t.o', gen_random_uuid()::text, true);
        ${LEGE_GROEP('leeg', false, false)}
        ${LEGE_GROEP('team', true, false)}
        ${LEGE_GROEP('lid', false, true)}
        ${STAND_VAN('VOOR', 'leeg')}
        ${INHAAL}
        ${INHAAL}
        ${STAND_VAN('LEEG', 'leeg')}
        ${STAND_VAN('TEAM', 'team')}
        ${STAND_VAN('LID', 'lid')}`),
    ).toEqual(['VOOR:active:0', 'LEEG:archived:1', 'TEAM:active:0', 'LID:active:0']);
  });
});

