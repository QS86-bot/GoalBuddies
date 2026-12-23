import { describe, expect, it } from 'vitest';

import { addDays, localDateIn, now, weekdayOf } from '../../src/shared/time';

import { psql, stackBeschikbaarOfFaal } from './psql-stack';

const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'zet_week_startdag'",
  import.meta.url,
);

const TZ = 'Europe/Amsterdam';
const vandaag = localDateIn(TZ, now());

/** `verschuiving` in dagen: de nieuwe cyclusstart ten opzichte van de oude. */
const RICHTINGEN = [
  { naam: 'later', oud: addDays(vandaag, -3), nieuw: addDays(vandaag, -1) },
  { naam: 'eerder', oud: addDays(vandaag, -1), nieuw: addDays(vandaag, -5) },
  { naam: 'zelfde dag', oud: addDays(vandaag, -3), nieuw: addDays(vandaag, -3) },
] as const;

describe.skipIf(!beschikbaar)('METING QS8-978', () => {
  for (const r of RICHTINGEN) {
    for (const [soort, van, tot] of [
      ['een week, loopt', 0, 0],
      ['drie weken, eerste week', 0, 2],
      ['drie weken, middelste week', -1, 1],
      ['drie weken, laatste week', -2, 0],
      ['gepland voor volgende week', 1, 1],
    ] as const) {
      it(`${r.naam}: ${soort}`, () => {
        const S = addDays(r.oud, van * 7);
        const E = addDays(r.oud, tot * 7);
        const uit = psql(`begin;
          create temp table v (uid uuid, goal uuid);
          grant select on v to authenticated;
          insert into v (uid) values (shim_maak_gebruiker('ws-978@proef.test', 'Eig'));
          update profiles set tz='${TZ}', week_start_day=${weekdayOf(r.oud)} where id=(select uid from v);
          insert into goals (owner_id, title, target_date) select uid, 'D', current_date+400 from v;
          update v set goal=(select id from goals where owner_id=(select uid from v));
          alter table v add grp uuid default gen_random_uuid(), add bud uuid;
          update v set bud = shim_maak_gebruiker('ws-978b@proef.test','Bud');
          insert into groups (id,name,created_by,invite_code,tz) select grp,'G',bud,'ZZ'||substr(md5(random()::text),1,10),'UTC' from v;
          insert into group_members (group_id,user_id,role,status) select grp,bud,'admin','active' from v union all select grp,uid,'member','active' from v;
          insert into goal_group_links (goal_id,group_id) select goal,grp from v;
          set local session_replication_role = replica;
          insert into weekly_goals (goal_id,title,cycle_start_date,status) select goal,'h'||n,'${r.oud}'::date-7*n,'approved' from v, generate_series(3,6) n;
          set local session_replication_role = origin;
          insert into weekly_goals (goal_id,title,cycle_start_date,status,points_miss) select goal,'w','${r.oud}','todo',-1 from v;
          insert into breathers (user_id,goal_id,starts_cycle,ends_cycle) select uid,goal,'${S}','${E}' from v;
          select set_config('request.jwt.claims', json_build_object('sub',(select uid from v),'role','authenticated')::text,true);
          set local role authenticated;
          select '»rpc ' || zet_week_startdag(${weekdayOf(r.nieuw)}::smallint,'${r.oud}','${r.nieuw}')::text;
          reset role;
          insert into weekly_goals (goal_id,title,cycle_start_date,status,points_miss)
            select goal,'w'||n,'${r.nieuw}'::date+7*n,'todo',-1 from v, generate_series(1,1) n;
          select sluit_verstreken_weken_af((select uid from v), '${addDays(r.nieuw, 14)}');
          update weekpas_vensters set venster_tot = now() - interval '1 minute' where goal_id=(select goal from v);
          select herbereken_reeks(uid,goal) from v;
          select '»reeks ' || current_streak from user_streaks where goal_id=(select goal from v);
          select '»' || string_agg((cycle_start_date-'${r.nieuw}'::date)/7 || '=' || status, ' ' order by cycle_start_date) from weekly_goals where title like 'w%' and goal_id=(select goal from v);
          select '»punten ' || coalesce(sum(delta),0) from points_ledger where user_id=(select uid from v);
          rollback;`).split('\n').filter((x) => x.startsWith('»'));
        console.log(r.naam, '|', soort, '|', uit.join(' | '));
        expect(uit.length).toBe(4);
      });
    }
  }
});
