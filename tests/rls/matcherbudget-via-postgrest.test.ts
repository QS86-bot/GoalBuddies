import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, doelsoort, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql } from './psql-stack';

/**
 * De matcher stopt vóór PostgREST hem afbreekt, en een run die op zijn budget stopt laat niemand half gekoppeld
 * achter — QS8-862.
 *
 * ⚠️⚠️ **Waarom via PostgREST en niet via `psql`.** `koppelen` roept `vorm_buddygroepen()` aan met de
 *    service_role-sleutel, dus via PostgREST. 📏 Daar geldt de `statement_timeout` van `authenticator` (8 s op
 *    productie, B28; lokaal nagemeten: een service_role-RPC krijgt `"8s"`). `psql` als eigenaar heeft die grens niet,
 *    en `tests/rls/buddymatcher-begrensd.test.ts` kon daarom niet zien dat de eerste vorm van 0352 (budget 60 s) elke
 *    lange run liet sneuvelen.
 *
 * ⚠️⚠️ **De 8 s staat alleen tijdens dit bestand, en op `service_role`.** De lokale stack heeft geen time-out. Deze
 *    suite zet `alter role service_role set statement_timeout = '8s'` en laat PostgREST zijn schema herladen; 📏
 *    lokaal nagemeten: een service_role-RPC krijgt dan binnen 0,2 s `"8s"`, en na de reset weer `"0"`. Dat is de
 *    waarde die een service_role-RPC op productie effectief heeft, alleen langs een andere rol.
 *    Een eerste versie zette de 8 s op `authenticator` in de shim, voor de hele suite. 📏 In CI viel daardoor
 *    `tests/rls/dagplafond-batch-tien.test.ts` om (201 goedkeuringen in één POST: 57014 na 8,0 s in plaats van 23514),
 *    terwijl hij lokaal groen bleef. Die test hoort niet van de snelheid van een runner af te hangen, dus de grens
 *    staat hier, waar hij getoetst wordt.
 *
 * ⚠️ **Hoe een run hier lang wordt zonder duizenden rijen.** `blokkade_tussen()` slaapt tijdens de test 0,1 s per
 *    aanroep (zijn eigen definitie met een `pg_sleep` ervoor, zie `trageVersie()`). Een onvormbare bak van drie mensen die elkaar allemaal blokkeren kost zo zes aanroepen, 0,6 s; zestien van
 *    die bakken zijn samen 9,6 s, boven de 8 s. Daarachter, als jongste, staat één bak die wél vormt. De echte functie
 *    komt in `afterAll` en na elke test woordelijk terug (`pg_get_functiondef`); de RLS-suite draait bestand voor
 *    bestand (`fileParallelism: false`), dus er is geen andere test die de trage versie ziet.
 *
 * De twee beloftes:
 *   1. **Onder de grens:** de run geeft `200` met `tijd_op: true`, geen `57014`.
 *   2. **De naad, herkansbaar:** na die run staat niemand in een automatische groep en staan alle rijen nog op
 *      `wachtend`; de volgende run (wat het volgende uur doet) vormt de bak die de eerste niet bereikte. Dat het uur
 *      zelf openblijft bij `tijd_op` toetst `tests/beloftes/koppelen-tijd-op-blijft-zichtbaar.test.ts`.
 *
 * IJKING (14-12-2026), met de hand tegen de lokale stack, mutatie per grendel:
 *   - budget `least(6, …6)` → `least(60, …60)` in `vorm_buddygroepen()`: precies "stopt onder de time-out" valt om,
 *     met 57014 na 8,0 s.
 *   - geen time-out op de rol én de 60 s: dan valt níét "PostgREST brak de matcher af" om, maar de `toMatchObject`
 *     erna (17 bakken, `tijd_op: false`, de run liep gewoon af). Zonder de 8 s bewaakt de eerste toets dus niets. Dát
 *     is waarom `zetTimeOut()` er staat. Wordt de 8 s ooit niet opgepikt, dan kan de test daardoor niet vals rood
 *     worden: het budget stopt de run op 6 s hoe dan ook.
 *   - de budgettoets `exit` vervangen door `raise exception using errcode = '57014'`: dezelfde toets valt om. De
 *     melding noemt het budget, de oorzaak is hier de `raise`: wat de toets bewaakt is "geen 57014".
 *   - `v_tijd_op := true` weggehaald: precies "stopt onder de time-out" valt om (`tijd_op` is dan false).
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 120_000;

const CATEGORIEEN = ['fitness', 'nutrition', 'self_care', 'mindfulness', 'creativity', 'productivity'] as const;
const DAGEN_PER_BAND = [40, 120, 300, 500] as const;
/** Zestien onvormbare bakken van 0,6 s: 9,6 s zonder budget, boven de 8 s van PostgREST. */
const ONVORMBAAR = 16;

const gebruikers: TestUser[] = [];
let echteBlokkade = '';

function lijst(wie: readonly TestUser[]): string {
  return wie.map((u) => `'${u.id}'::uuid`).join(',');
}

/** Bak `i` krijgt een eigen (categorie, band); alle bakken delen week-startdag 5. */
function bakVan(i: number): { categorie: string; dagen: number } {
  return {
    categorie: CATEGORIEEN[i % CATEGORIEEN.length] ?? 'fitness',
    dagen: DAGEN_PER_BAND[Math.floor(i / CATEGORIEEN.length)] ?? 40,
  };
}

/** Drie mensen in bak `i`, ouder naarmate `i` kleiner is, zodat de matcher ze in die volgorde bekijkt. */
function zetBakOpDeWachtrij(i: number, wie: readonly TestUser[]): void {
  const { categorie, dagen } = bakVan(i);
  psql(`
    with nieuw as (
      insert into goals (owner_id, title, category, target_date)
      select u, 'budget-${i}', '${categorie}', current_date + ${dagen}
      from unnest(array[${lijst(wie)}]) u
      returning id, owner_id
    ), antwoord as (
      insert into doel_gevoeligheid (goal_id, user_id, antwoord) select id, owner_id, 'nee' from nieuw
    )
    insert into goal_match_queue (goal_id, user_id, status, created_at, expires_at)
    select n.id, n.owner_id, 'wachtend', now() - interval '10 days' + make_interval(mins => ${i}),
           now() + interval '3 days'
    from nieuw n`);
}

/**
 * ⚠️ De trage versie is de échte definitie met één `select pg_sleep(0.1);` vóór zijn eigen statement, en geen
 *    handgeschreven kopie (security-review QS8-862 L2): wordt `blokkade_tussen()` ooit strenger, dan blijft hij dat
 *    ook tijdens deze test. `volatile` zodat Postgres hem niet inlinet of de slaap overslaat.
 */
function trageVersie(echt: string): string {
  const traag = echt.replace(/\bSTABLE\b/, 'VOLATILE').replace('AS $function$', 'AS $function$ select pg_sleep(0.1);');
  if (!traag.includes('select pg_sleep(0.1);') || !traag.includes('VOLATILE')) {
    throw new Error('de definitie van blokkade_tussen() heeft een andere vorm dan deze test verwacht');
  }
  return traag;
}

function leesBlokkade(): string {
  return psql(`select pg_get_functiondef('public.blokkade_tussen(uuid, uuid)'::regprocedure)`).trim();
}

function maakBlokkadeTraag(): void {
  psql(trageVersie(echteBlokkade));
}

/** ⚠️ Terugzetten én nameten (security-review QS8-862 L1): een stil mislukte terugzetting is erger dan een rode test. */
function zetBlokkadeTerug(): void {
  if (!echteBlokkade) return;
  psql(echteBlokkade);
  if (leesBlokkade() !== echteBlokkade) throw new Error('blokkade_tussen() staat na het terugzetten niet op de echte');
}

/** Zet (of wist) de time-out van productie op `service_role` en laat PostgREST hem oppikken. */
async function zetTimeOut(aan: boolean): Promise<void> {
  psql(
    aan
      ? `alter role service_role set statement_timeout = '8s'; notify pgrst, 'reload schema'`
      : `alter role service_role reset statement_timeout; notify pgrst, 'reload schema'`,
  );
  await new Promise((klaar) => setTimeout(klaar, 1_000));
}

async function matcherViaPostgrest(): Promise<{ data: Record<string, unknown> | null; code: string | null }> {
  const vandaag = psql('select current_date::text').trim();
  const { data, error } = await adminDb().rpc('vorm_buddygroepen', { p_vandaag: vandaag, p_max_groepen: 20 });
  return { data: (data as Record<string, unknown> | null) ?? null, code: error?.code ?? null };
}

function ruimOp(): void {
  const iedereen = lijst(gebruikers);
  psql(`delete from groups g where g.automatisch and exists (
          select 1 from group_members m where m.group_id = g.id and m.user_id = any(array[${iedereen}]))`);
  psql(`delete from goal_match_queue where user_id = any(array[${iedereen}])`);
  psql(`delete from goals where owner_id = any(array[${iedereen}])`);
  psql(`delete from user_blocks where blocker_id = any(array[${iedereen}])`);
}

// ⚠️ Alleen lokaal (security-review QS8-862 L3): `adminDb()` wijst met `RLS_DOEL=productie` naar productie, en dan
//    zou deze test een ongeplande matcherrun op de echte wachtrij doen, buiten `koppelen` en zijn slot om.
describe.skipIf(!rlsTestsConfigured || doelsoort !== 'lokaal')('het matcherbudget via PostgREST — QS8-862', () => {
  beforeAll(async () => {
    const gelezen = leesBlokkade();
    // ⚠️ Een afgebroken eerdere run (of een tweede sessie op dezelfde database) kan de trage versie hebben laten
    //    staan. Die als "echt" opslaan en terugzetten zou hem vastzetten (security-review QS8-862 L1).
    if (gelezen.includes('pg_sleep')) {
      throw new Error('blokkade_tussen() slaapt al: een eerdere run is afgebroken. Bouw de stack opnieuw op.');
    }
    echteBlokkade = gelezen;
    await zetTimeOut(true);
    for (let i = 0; i < (ONVORMBAAR + 1) * 3; i++) gebruikers.push(await createTestUser(`budget-pgrst-${i}`));
    psql(`update profiles set week_start_day = 5 where id in (${lijst(gebruikers)})`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await zetTimeOut(false);
    zetBlokkadeTerug();
    ruimOp();
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'een lange run stopt op zijn budget onder de time-out, laat niemand half gekoppeld, en de volgende vormt alsnog',
    async () => {
      ruimOp();
      for (let i = 0; i <= ONVORMBAAR; i++) {
        const drie = gebruikers.slice(i * 3, i * 3 + 3);
        zetBakOpDeWachtrij(i, drie);
        // De eerste zestien bakken: iedereen blokkeert iedereen, dus geen enkele startrij vormt.
        if (i < ONVORMBAAR) {
          psql(`insert into user_blocks (blocker_id, blocked_id)
                select a, b from unnest(array[${lijst(drie)}]) a, unnest(array[${lijst(drie)}]) b
                where a < b on conflict do nothing`);
        }
      }
      const vormbaar = gebruikers.slice(ONVORMBAAR * 3);

      maakBlokkadeTraag();
      let eerste: Awaited<ReturnType<typeof matcherViaPostgrest>>;
      try {
        eerste = await matcherViaPostgrest();
      } finally {
        zetBlokkadeTerug();
      }

      // 1. Onder de grens: geen 57014, maar een antwoord dat zegt dat het budget op was.
      expect(eerste.code, 'PostgREST brak de matcher af: het budget ligt niet onder de time-out').toBeNull();
      expect(eerste.data).toMatchObject({ gevormd: 0, tijd_op: true });

      // 2. De naad: niemand gekoppeld, iedereen nog wachtend.
      expect(
        psql(`select count(*) from group_members m join groups g on g.id = m.group_id and g.automatisch
              where m.user_id = any(array[${lijst(gebruikers)}])`).trim(),
      ).toBe('0');
      expect(
        psql(`select count(*) from goal_match_queue
              where user_id = any(array[${lijst(gebruikers)}]) and status = 'wachtend'`).trim(),
      ).toBe(String(gebruikers.length));

      // ... en de volgende run (het volgende uur) bereikt de bak die de eerste liet liggen.
      const tweede = await matcherViaPostgrest();
      expect(tweede.code).toBeNull();
      expect(tweede.data).toMatchObject({ gevormd: 1, tijd_op: false });
      expect(
        psql(`select string_agg(m.user_id::text, ',' order by m.user_id) from group_members m
              join groups g on g.id = m.group_id and g.automatisch
              where m.user_id = any(array[${lijst(gebruikers)}])`).trim(),
      ).toBe(
        vormbaar
          .map((u) => u.id)
          .sort()
          .join(','),
      );
    },
    TEST_TIMEOUT,
  );
});
