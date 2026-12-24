import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { datumOver } from './datums';
import {
  createTestUser,
  koppelDoel,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Sluit een week als gemist, dan verschuift het doel niet in de lijst van een groepsgenoot — QS8-1022 (0424) en
 * QS8-1040 (0433): sinds 0433 schrijft een wijziging van een weekdoel het doel helemaal niet meer.
 *
 * ⚠️⚠️ **De naad.** `sluit_verstreken_weken_af()` zet een weekdoel op `missed`, de trigger roept
 *    `recalc_goal_max_points()` aan, en die schreef het doel ook als de som gelijk bleef. Een UPDATE zet een nieuwe
 *    rijversie achteraan, en een groepsgenoot die zonder `order` leest (en dat kan hij met één API-verzoek, buiten de
 *    app om) zag het doel met de gemiste week naar het eind springen. Elk onderdeel klopt: de sluiting, de trigger, de
 *    som, de policy. Het geheel lekte. Daarom leest deze toets als Bram, met zijn eigen JWT, langs PostgREST, en
 *    vergelijkt hij de volgorde vóór en na de echte sluiting.
 *
 * ⚠️ **De volgorde is hier het bewijs, en daarom staat er nergens een `order`.** Wie er een toevoegt, toetst niets meer.
 *
 * ⚠️ **Het slot is de andere helft.** QS8-981 rekent erop dat een wijziging van een weekdoel het doel vergrendelt. De
 *    tweede toets kijkt in één transactie of het doel na zo'n wijziging door die transactie vastgehouden wordt.
 */

const TIJD = 60_000;
const beschikbaar =
  stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'sluit_verstreken_weken_af'", import.meta.url) &&
  rlsTestsConfigured;

interface Uitslag {
  data: { id: string }[] | null;
  error: { code: string } | null;
}
interface LosDb {
  from(tabel: string): { select(kolommen: string): PromiseLike<Uitslag> };
}

let anna: TestUser;
let bram: TestUser;
let groep: string;
let doelen: string[] = [];
let week: string;
let doelwit: string;

/**
 * De week van het doelwit, zonder triggers ingevoegd.
 *
 * ⚠️ **Zonder triggers, en het doelwit pas gekozen als Bram leest.** 📏 In de volle suite viel het anker om: andere
 *    tests laten vrije ruimte achter in de heap, dus een nieuw doel landt niet vanzelf achteraan, en het doel dat als
 *    eerste aangemaakt werd stond soms al als laatste. Het eerste doel in Brams lijst is per constructie niet het
 *    laatste. En een invoeging die het doel schrijft (zoals vóór 0433) zou het verplaatsen vóór de meting; zonder
 *    triggers kan dat niet, en de mutatie valt dan op bij de sluiting.
 */
function maakWeek(goalId: string): string {
  const uit = psql(`set session_replication_role = replica;
    insert into weekly_goals (goal_id, title, cycle_start_date, status) values ('${goalId}', 'ZZ week', '2026-08-03', 'todo') returning id;`);
  const id = uit.split('\n').find((r) => /^[0-9a-f-]{36}$/.test(r.trim()));
  if (!id) throw new Error(`week: ${uit}`);
  return id.trim();
}

/**
 * Wat Bram ziet, in de volgorde waarin PostgREST het geeft: zonder `order` en zonder filter, met opzet.
 *
 * ⚠️ **Zonder filter, en dat is gemeten.** Met `id=in.(…)` of `owner_id=eq.…` kiest Postgres een indexscan, en na een
 *    HOT-update wijst de index nog naar de oude plek: de volgorde blijft dan gelijk, ook met de grendel eruit. 📏 Zo
 *    gaf de eerste versie van deze toets groen op de mutatie. Een kale select loopt langs de policy, die niet te
 *    indexeren is, dus een seq scan, en dáár verschuift de rij. Dat is precies het verzoek dat een groepsgenoot doet.
 */
async function volgordeVoorBram(): Promise<string[]> {
  const db = bram.db as unknown as LosDb;
  const { data, error } = await db.from('goals').select('id');
  if (error) throw new Error(`goals: ${error.code}`);
  return (data ?? []).map((r) => r.id).filter((id) => doelen.includes(id));
}

describe.skipIf(!beschikbaar)('een gemiste week verschuift het doel niet in de lijst van een groepsgenoot', () => {
  beforeAll(async () => {
    [anna, bram] = await Promise.all([createTestUser('volgorde-anna'), createTestUser('volgorde-bram')]);

    const gemaakt = await anna.db.rpc('create_group', { group_name: 'Vaste volgorde' });
    const g = (gemaakt.data as { group?: { id: string; invite_code: string } } | null)?.group;
    if (!g) throw new Error(`groep: ${JSON.stringify(gemaakt)}`);
    groep = g.id;
    registreerGroep(groep);
    const mee = await bram.db.rpc('join_group_with_code', { code: g.invite_code });
    if (mee.error) throw new Error(`meedoen: ${mee.error.message}`);

    // Na elkaar en niet tegelijk: de fysieke volgorde is hier precies de toestand die getoetst wordt.
    doelen = [];
    for (const titel of ['ZZ1', 'ZZ2', 'ZZ3']) {
      const d = await anna.db
        .from('goals')
        .insert({ owner_id: anna.id, title: titel, category: 'fitness', target_date: datumOver(60) })
        .select('id')
        .single();
      if (d.error) throw new Error(`doel: ${d.error.message}`);
      const koppel = await koppelDoel(anna.db, { goal_id: d.data.id, group_id: groep });
      if (koppel.error) throw new Error(`koppelen: ${koppel.error.message}`);
      doelen.push(d.data.id);

    }
  }, 180_000);

  afterAll(removeTestUsers, 180_000);

  it('Bram leest de doelen na de sluiting in dezelfde volgorde', async () => {
    expect(psql(`select zichtbaarheid from groups where id = '${groep}'`), 'de groep is beschermd').toBe('beschermd');

    const voor = await volgordeVoorBram();
    expect([...voor].sort(), 'MUST-ALLOW: Bram ziet alle drie de doelen').toEqual([...doelen].sort());
    // Het doelwit is het eerste in Brams lijst, dus een verschuiving naar achteren valt op.
    doelwit = voor[0] ?? '';
    week = maakWeek(doelwit);
    expect(await volgordeVoorBram(), 'het invoegen van de week verplaatst niets').toEqual(voor);
    // ⚠️ **Het tweede anker is de rijversie, niet de plek.** Of het doelwit ergens kan verschuiven, hangt aan de vrije
    //    ruimte die eerdere testbestanden achterlieten: 📏 in CI stond ZZ1 al achteraan (batch ronde 2, run
    //    51404561634), lokaal niet. Een rij die niet geschreven wordt, houdt zijn `xmin`, en zonder schrijven kan hij
    //    niet verschuiven. Dat bewijst de belofte, waar het doelwit ook staat.
    const versie = () => psql(`select xmin::text || ' ' || ctid::text from goals where id = '${doelwit}'`);
    const versieVoor = versie();

    psql(`select * from sluit_verstreken_weken_af('${anna.id}', date '2026-09-01')`);
    psql(`select herbereken_reeks('${anna.id}', '${doelwit}')`); // zoals de rollover daarna doet

    // Zonder dit bewijst de vergelijking niets: de week is echt gemist.
    expect(psql(`select status from weekly_goals where id = '${week}'`)).toBe('missed');

    expect(versie(), 'de sluiting schrijft het doel niet: dezelfde rijversie').toBe(versieVoor);
    expect(await volgordeVoorBram()).toEqual(voor);
  }, TIJD);

  it('een wijziging van een weekdoel houdt het doel vast, ook als de som gelijk blijft (QS8-981)', () => {
    const w = psql(
      `insert into weekly_goals (goal_id, title, cycle_start_date, status) values ('${doelen[1]}', 'ZZ2 week', '2026-08-03', 'todo') returning id`,
    ).split('\n')[0];

    // Eén `-c` is één transactie: het slot staat nog als de laatste select draait.
    const vast = psql(
      `update weekly_goals set status = 'missed' where id = '${w}';
       select (xmax::text = pg_current_xact_id()::xid::text or xmin::text = pg_current_xact_id()::xid::text)
         from goals where id = '${doelen[1]}'`,
    );
    expect(vast).toBe('t');
  }, TIJD);

  /**
   * ⚠️⚠️ **Sinds 0433 (QS8-1040, besluit C) schrijft niets het doel nog, ook niet als de som verandert.** Tot dan
   *    schreef `recalc_goal_max_points()` het doel bij een andere som, en dat was precies het pad van de adempauze met
   *    terugwerkende kracht: `missed` naar `excused` laat de som dalen. Het plafond wordt nu bij het lezen geteld, in
   *    `mijn_doelvelden`. De ctid is het bewijs: een rijslot maakt geen nieuwe rijversie, een UPDATE wel.
   */
  it('verandert de som, dan blijft het doel staan, en de eigenaar leest de nieuwe som', () => {
    const plafond = () =>
      psql(
        `select set_config('request.jwt.claims', json_build_object('sub', '${anna.id}')::text, true);
         select max_points from mijn_doelvelden where id = '${doelen[2]}'`,
      ).split('\n').at(-1);
    const rij = () => psql(`select ctid::text || '|' || updated_at::text from goals where id = '${doelen[2]}'`);

    const voorPlafond = Number(plafond());
    const voorRij = rij();
    psql(
      `insert into weekly_goals (goal_id, title, cycle_start_date, status, points_ceiling) values ('${doelen[2]}', 'ZZ3 week', '2026-08-10', 'todo', 2)`,
    );
    expect(Number(plafond()), 'MUST-ALLOW: de eigenaar leest het nieuwe plafond').toBe(voorPlafond + 2);
    expect(rij(), 'het doel is niet geschreven: zelfde ctid en zelfde updated_at').toBe(voorRij);
  }, TIJD);
});
