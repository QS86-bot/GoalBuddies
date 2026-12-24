/**
 * Vier routes scheiden een wachtende week van zijn beoordelaars — migratie 0109.
 *
 * ⚠️ **De bevinding van 27-08 telde er twee en het zijn er vier.** Hij noemde
 *    `verlaat_groep()` en het ontkoppelen van een doel, en schreef als
 *    voorwaarde op: *"wordt zwaarder als er een tweede route bijkomt die een
 *    doel van zijn beoordelaars scheidt"*. Die waren er toen al, en één ervan
 *    (`archiveer_groep()`, 0092) was twee dagen éérder gebouwd.
 *
 * ⚠️ **Elke route krijgt een eigen groep én een eigen gebruikerspaar.** Dat is
 *    de les uit `hulpfuncties.test.ts`: een gedeelde fixture hield daar een
 *    antwoord overeind dat allang veranderd was, omdat een ánder geval het lid
 *    nog in een groep had. Een suite over "er is niemand meer die kan
 *    goedkeuren" is precies het soort suite waar dat stil misgaat.
 *
 * ⚠️ **De belofte is niet "0109 geeft een rij terug".** Dat zou zichzelf
 *    toetsen. De belofte is dat élke route waarlangs een week zijn beoordelaars
 *    kwijtraakt, zichtbaar wordt — en dat een gezonde week dat niet is. Zonder
 *    die tweede helft bewijst een gevulde uitkomst alleen dat er íets misgaat.
 *
 * ⚠️ **0109 repareerde de vastloper niet; migratie 0135 doet dat wél.** De
 *    productbeslissing waar die eerste kop op wachtte is op 31-08-2026 genomen
 *    (QS8-178): een vastgelopen week wordt na de goedkeuringstermijn alsnog
 *    góédgekeurd, niet als gemist geboekt. Alle vier de routes zijn handelingen
 *    van een ánder, en iemand een minpunt geven omdat zijn buddy vertrok, straft
 *    hem voor iets buiten zijn macht.
 *
 *    Deze suite bewaakt daarom nu twee dingen: dat elke route zíchtbaar wordt
 *    (0109, zodat route vijf opvalt) én dat elke route ook daadwerkelijk
 *    afgehandeld wordt (0135). Het laatste blok hieronder is dat tweede.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, localDateIn, now, type IsoDate, type TimeZone } from '../../src/shared/time';
import {
  koppelDoel,
  adminDb,
  createTestUser,
  eigenGebruikers,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

interface Opstelling {
  /** De eigenaar van het doel — degene wiens week op goedkeuring wacht. */
  eigenaar: TestUser;
  /** Het enige lid dat die week zou mógen beoordelen. */
  beoordelaar: TestUser;
  groupId: string;
  goalId: string;
  weeklyGoalId: string;
  /** De cyclusdag waarop het weekdoel staat — `rondAf()` heeft hem nodig. */
  cycleStart: IsoDate;
  completionId: string;
}

/** Wat 0109 over dit doel meldt: de reden, of `null` als er niets vastligt. */
async function vastgelopenReden(goalId: string): Promise<string | null> {
  const { data, error } = await adminDb().rpc('vastgelopen_goedkeuringen');
  if (error) throw new Error(`vastgelopen_goedkeuringen: ${error.message}`);

  const rijen = (data ?? []) as { goal_id: string; reden: string }[];
  return rijen.find((r) => r.goal_id === goalId)?.reden ?? null;
}

/**
 * Zet het indienen ver genoeg terug om de termijn te laten verstrijken.
 *
 * ⚠️ Dit gaat via de beheerdersclient omdat het móet: sinds 0147 heeft
 *    `authenticated` geen INSERT-recht meer op `submitted_at` en al helemaal geen
 *    UPDATE-recht. Dat is precies wat `route 3` hieronder toetst.
 */
async function verouder(completionId: string, dagen: number): Promise<void> {
  const ms = dagen * 24 * 60 * 60 * 1000;
  const admin = adminDb();
  const terug = (t: string | null): string | null =>
    t === null ? null : new Date(new Date(t).getTime() - ms).toISOString();

  const voltooiing = await admin
    .from('completions')
    .select('submitted_at, weekly_goal_id')
    .eq('id', completionId)
    .single();
  if (voltooiing.error || voltooiing.data === null) {
    throw new Error(`verouderen: ${voltooiing.error?.message}`);
  }

  const weekdoel = await admin
    .from('weekly_goals')
    .select('goal_id')
    .eq('id', voltooiing.data.weekly_goal_id)
    .single();
  if (weekdoel.error || weekdoel.data === null) {
    throw new Error(`verouderen: ${weekdoel.error?.message}`);
  }

  const doel = await admin
    .from('goals')
    .select('beoordelaar_weggehaald_op')
    .eq('id', weekdoel.data.goal_id)
    .single();
  if (doel.error || doel.data === null) throw new Error(`verouderen: ${doel.error?.message}`);

  const ingediend = await admin
    .from('completions')
    .update({ submitted_at: terug(voltooiing.data.submitted_at) ?? new Date().toISOString() })
    .eq('id', completionId);
  if (ingediend.error) throw new Error(`verouderen: ${ingediend.error.message}`);

  // ⚠️ **Ook de eerdere indieningen van deze week.** Sinds 0393 leest de conditie de
  //    eerste ervan. Bleef die staan terwijl de rest terugschoof, dan lag hij ineens
  //    ná de stempel: een tijdlijn die niet bestaat, en gemeten een valse uitkomst.
  const eerdere = await admin
    .from('completions')
    .select('id, submitted_at')
    .eq('weekly_goal_id', voltooiing.data.weekly_goal_id)
    .neq('id', completionId);
  if (eerdere.error) throw new Error(`verouderen: ${eerdere.error.message}`);
  for (const rij of eerdere.data ?? []) {
    const { error } = await admin
      .from('completions')
      .update({ submitted_at: terug(rij.submitted_at) ?? new Date().toISOString() })
      .eq('id', rij.id);
    if (error) throw new Error(`verouderen: ${error.message}`);
  }

  // ⚠️ **De stempel schuift mee, en dat is het verschil tussen terugspoelen en
  //    herschrijven.** Zette deze helper `submitted_at` op een absolute datum
  //    en liet hij `beoordelaar_weggehaald_op` staan, dan lag de stempel na de
  //    verplaatsing altijd twintig dagen ná het indienen — welke volgorde de
  //    route in het echt ook had. De conditie van 0147 was dan bij elke route
  //    waar om dezelfde reden, en de speling van zeven dagen toetste niets.
  //    Beide klokken evenveel terugzetten laat de volgorde staan.
  const stempel = terug(doel.data.beoordelaar_weggehaald_op);
  if (stempel !== null) {
    const verzet = await admin
      .from('goals')
      .update({ beoordelaar_weggehaald_op: stempel })
      .eq('id', weekdoel.data.goal_id);
    if (verzet.error) throw new Error(`verouderen: ${verzet.error.message}`);
  }
}

/**
 * Zet de stempel een vast aantal dagen **vóór** het indienen.
 *
 * ⚠️ **Dit is de enige plek in dit bestand die naar een toestand grijpt in plaats
 *    van naar een handeling, en dat is met reden.** Wat hier getoetst wordt is
 *    het gétal zeven, en die afstand is met echte handelingen niet te maken
 *    zonder acht dagen te wachten. De handeling zélf is elders al zeven keer
 *    getoetst.
 *
 * ⚠️ **Zonder deze twee gevallen bewaakt niets het getal.** De her-review mat
 *    het: `- interval '7 days'` vervangen door `- interval '1 second'` liet alle
 *    drieëntwintig tests groen. Elke route zette handeling en indiening binnen
 *    milliseconden na elkaar, dus de afstand in de suite was ofwel ~0 ofwel 180
 *    dagen en nooit iets ertussenin. De oude ijking bewees dát er speling was,
 *    niet hoevéél.
 */
async function stempelVoorIndienen(goalId: string, dagenVoor: number): Promise<void> {
  const admin = adminDb();

  const doel = await admin
    .from('goals')
    .select('id')
    .eq('id', goalId)
    .single();
  if (doel.error) throw new Error(`stempel: ${doel.error.message}`);

  const week = await admin.from('weekly_goals').select('id').eq('goal_id', goalId);
  if (week.error) throw new Error(`stempel: ${week.error.message}`);

  const ids = (week.data ?? []).map((w) => w.id);
  const voltooiing = await admin
    .from('completions')
    .select('submitted_at')
    .in('weekly_goal_id', ids)
    .is('superseded_by', null)
    .single();
  if (voltooiing.error || voltooiing.data?.submitted_at === null) {
    throw new Error(`stempel: geen voltooiing met submitted_at (${voltooiing.error?.message})`);
  }

  const ingediend = new Date(voltooiing.data.submitted_at as string).getTime();
  const stempel = new Date(ingediend - dagenVoor * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await admin
    .from('goals')
    .update({ beoordelaar_weggehaald_op: stempel })
    .eq('id', goalId);
  if (error) throw new Error(`stempel: ${error.message}`);
}

/**
 * Laat de rollover zijn ronde doen.
 *
 * ⚠️ **`p_owner_ids` en niet NULL** (QS8-577). Zonder grens keurt deze job élke
 *    vastgelopen week in de database goed, ook die van een suite die hiernaast
 *    draait — en dit bestand draait niet in een transactie, dus dat is geen
 *    theorie. `eigenGebruikers()` is dezelfde boekhouding die het opruimen leest.
 */
async function draaiTermijn(termijn = 7): Promise<number> {
  const { data, error } = await adminDb().rpc('keur_vastgelopen_goedkeuringen_goed', {
    p_termijn_dagen: termijn,
    p_owner_ids: eigenGebruikers(),
  });
  if (error) throw new Error(`termijn: ${error.message}`);
  return data as unknown as number;
}

/**
 * Hoeveel buddy's deze voltooiing daadwerkelijk hebben goedgekeurd.
 *
 * ⚠️ **`status = 'approved'` én zonder intrekking, want anders telt deze helper
 *    iets anders dan zijn eigen naam.** Hij telde élke rij in
 *    `completion_approvals`, dus ook een `more_info` en een ingetrokken
 *    goedkeuring — terwijl `goedkeuringsdrempel_gehaald()` in de database
 *    allebei uitsluit. Vandaag alleen gebruikt in `toBe(0)`, waar dat
 *    conservatief uitpakt; de eerste `toBe(1)` die iemand schrijft om te
 *    bewijzen dát er goedgekeurd is, zou groen worden van een vraag om
 *    toelichting.
 */
async function goedkeuringen(completionId: string): Promise<number> {
  const admin = adminDb();

  const stemmen = await admin
    .from('completion_approvals')
    .select('id')
    .eq('completion_id', completionId)
    .eq('status', 'approved');
  if (stemmen.error) throw new Error(`goedkeuringen: ${stemmen.error.message}`);

  const ids = (stemmen.data ?? []).map((r) => r.id);
  if (ids.length === 0) return 0;

  const ingetrokken = await admin
    .from('approval_withdrawals')
    .select('approval_id')
    .in('approval_id', ids);
  if (ingetrokken.error) throw new Error(`goedkeuringen: ${ingetrokken.error.message}`);

  const weg = new Set((ingetrokken.data ?? []).map((r) => r.approval_id));
  return ids.filter((id) => !weg.has(id)).length;
}

/** De status van het weekdoel achter een voltooiing. */
async function weekstatus(completionId: string): Promise<string> {
  const c = await adminDb()
    .from('completions')
    .select('weekly_goal_id')
    .eq('id', completionId)
    .single();
  if (c.error || c.data === null) throw new Error(`voltooiing: ${c.error?.message}`);

  const w = await adminDb()
    .from('weekly_goals')
    .select('status')
    .eq('id', c.data.weekly_goal_id)
    .single();
  if (w.error || w.data === null) throw new Error(`weekdoel: ${w.error?.message}`);

  return w.data.status as string;
}

/**
 * Wat er voor dit doel in het grootboek staat.
 *
 * ⚠️ Punten zijn privé (domeinregel 10), dus dit gaat per definitie via de
 *    beheerdersclient. Dat is opstelling en niet wat hier getoetst wordt.
 */
async function punten(goalId: string): Promise<number> {
  const { data, error } = await adminDb()
    .from('points_ledger')
    .select('delta')
    .eq('goal_id', goalId);
  if (error) throw new Error(`points_ledger: ${error.message}`);

  return (data ?? []).reduce((som, r) => som + (r.delta as number), 0);
}

/**
 * Bouwt een verse groep met een eigenaar, één beoordelaar en een week die op
 * goedkeuring wacht.
 *
 * ⚠️ De `pending`-status wordt niet gezet maar verdíend: `completions_mark_pending`
 *    doet dat bij het invoegen van de voltooiing. Een fixture die de status zelf
 *    schrijft, toetst een toestand die de app misschien nooit maakt.
 */
/**
 * `weekTerug` legt de week zoveel weken in het verleden. Batch M: sinds 0418 (QS8-944) kan een eigenaar een week die
 * nog niet begonnen is niet indienen, dus een test die een vólgende week indient, begint een week eerder.
 */
async function bouwOpstelling(label: string, metVoltooiing = true, weekTerug = 0): Promise<Opstelling> {
  const eigenaar = await createTestUser(`${label}-eigenaar`);
  const beoordelaar = await createTestUser(`${label}-beoordelaar`);

  const groep = await eigenaar.db.rpc('create_group', { group_name: `Vastgelopen-${label}` });
  const groepData = groep.data as unknown as {
    ok?: boolean;
    group?: { id: string; invite_code: string };
  };
  if (groepData.ok !== true || !groepData.group) {
    throw new Error(`groep aanmaken mislukte: ${JSON.stringify(groep.data)}`);
  }

  const meedoen = await beoordelaar.db.rpc('join_group_with_code', {
    code: groepData.group.invite_code,
  });
  const mee = (meedoen.data ?? {}) as { ok?: boolean; reason?: string };
  if (mee.ok !== true) throw new Error(`beoordelaar werd geen lid: ${mee.reason ?? 'geen reden'}`);

  const admin = adminDb();
  const vandaag = addDays(localDateIn('UTC' as TimeZone, now()) as IsoDate, -7 * weekTerug);

  const doel = await eigenaar.db
    .from('goals')
    .insert({ owner_id: eigenaar.id, title: 'VASTDOEL', target_date: addDays(vandaag, 90) })
    .select('id')
    .single();
  if (doel.error || doel.data === null) throw new Error(`doel: ${doel.error?.message}`);

  const koppeling = await koppelDoel(eigenaar.db, { goal_id: doel.data.id, group_id: groepData.group.id });
  if (koppeling.error) throw new Error(`koppeling: ${koppeling.error.message}`);

  // ⚠️ Via de beheerdersclient, en de réden stond hier fout tot 02-09.
  //    `authenticated` heeft wél degelijk een INSERT-recht op `weekly_goals` en
  //    een `weekly_goals_insert`-policy. Wat hij niet mag zijn de puntenkolommen,
  //    en die zet deze opstelling. De oude tekst ("geen insert-recht, loopt via
  //    een RPC") was onwaar en zou een lezer laten denken dat deze fixture een
  //    slot omzeilt dat er niet is.
  //
  // ⚠️⚠️ **Hier stond "twaalf kolommen", en dat getal is twee keer verouderd
  //    zonder dat iemand het merkte** — het was al fout vóór QS8-352 (elf) en
  //    daarna nog een keer (negen, sinds 0195 `points_ceiling` en `points_floor`
  //    intrekt). Een geteld getal in een commentaarregel veroudert stil; het
  //    aantal staat er daarom niet meer. Wie het wil weten, meet:
  //    `select count(*) from information_schema.column_privileges where
  //     table_name='weekly_goals' and grantee='authenticated'
  //     and privilege_type='INSERT'` — en `kolomrechten:controle` bewaakt de
  //    lijst zelf, wat een getal in proza nooit doet.
  const weekdoel = await admin
    .from('weekly_goals')
    .insert({
      goal_id: doel.data.id,
      title: 'VASTWEEK',
      points_ceiling: 2,
      points_floor: 1,
      points_miss: -1,
      cycle_start_date: vandaag,
    })
    .select('id')
    .single();
  if (weekdoel.error || weekdoel.data === null) throw new Error(`weekdoel: ${weekdoel.error?.message}`);

  const opstelling: Opstelling = {
    eigenaar,
    beoordelaar,
    groupId: groepData.group.id,
    goalId: doel.data.id,
    weeklyGoalId: weekdoel.data.id,
    cycleStart: vandaag,
    completionId: '',
  };

  if (metVoltooiing) opstelling.completionId = await rondAf(opstelling);

  return opstelling;
}

/**
 * Dient de voltooiing in, als de eigenaar zelf.
 *
 * ⚠️ **Dit staat apart van `bouwOpstelling()` omdat de vólgorde de test is.**
 *    De conditie van 0147 vergelijkt `beoordelaar_weggehaald_op` met
 *    `submitted_at`, en route 1 is nu juist het geval waarin de handeling
 *    vóór het indienen ligt. Zolang de opstelling de voltooiing altijd als
 *    eerste maakte, was die tijdlijn niet te maken met echte handelingen — en
 *    dan toetst geen enkele route de speling van zeven dagen. Gemeten: met de
 *    oude opstelling bleef de suite groen als je `- interval '7 days'` uit de
 *    functie haalde. Dat is CLAUDE.md regel 18 vraag 3.
 */
async function rondAf(o: Opstelling): Promise<string> {
  const voltooiing = await o.eigenaar.db
    .from('completions')
    .insert({
      weekly_goal_id: o.weeklyGoalId,
      user_id: o.eigenaar.id,
      achieved_level: 'ceiling',
      note: 'af',
      cycle_start_date: o.cycleStart,
    })
    .select('id')
    .single();
  if (voltooiing.error || voltooiing.data === null) {
    throw new Error(`voltooiing: ${voltooiing.error?.message}`);
  }

  return voltooiing.data.id;
}

describe.skipIf(!rlsTestsConfigured)('een week die zijn beoordelaars kwijtraakt', () => {
  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  describe('de gezonde kant', () => {
    let o: Opstelling;
    beforeAll(async () => {
      o = await bouwOpstelling('gezond');
    }, SETUP_TIMEOUT);

    it(
      'meldt niets zolang er een beoordelaar is',
      async () => {
        // ⚠️ **Dit is de helft die deze suite bruikbaar houdt.** Een teller die
        //    élke wachtende week meldt, leert je hem te negeren — en dan is de
        //    dag dat er echt iets vastligt niet te onderscheiden.
        expect(await vastgelopenReden(o.goalId)).toBeNull();
      },
      TEST_TIMEOUT,
    );

    it(
      'meldt niets meer zodra de week is goedgekeurd',
      async () => {
        const { error } = await o.beoordelaar.db.from('completion_approvals').insert({
          completion_id: o.completionId,
          approver_id: o.beoordelaar.id,
          subject_id: o.eigenaar.id,
          group_id: o.groupId,
          status: 'approved',
        });
        expect(error).toBeNull();
        expect(await vastgelopenReden(o.goalId)).toBeNull();
      },
      TEST_TIMEOUT,
    );
  });

  describe('route 1 — de eigenaar ontkoppelt zijn doel van de groep', () => {
    let o: Opstelling;
    beforeAll(async () => {
      o = await bouwOpstelling('r1');
    }, SETUP_TIMEOUT);

    it(
      'laat de week achter zonder koppeling',
      async () => {
        expect(await vastgelopenReden(o.goalId)).toBeNull();

        const { error } = await o.eigenaar.db
          .from('goal_group_links')
          .delete()
          .eq('goal_id', o.goalId)
          .eq('group_id', o.groupId);
        expect(error).toBeNull();

        expect(await vastgelopenReden(o.goalId)).toBe('geen_koppeling');
      },
      TEST_TIMEOUT,
    );
  });

  describe('route 2 — de eigenaar verlaat de groep', () => {
    let o: Opstelling;
    beforeAll(async () => {
      o = await bouwOpstelling('r2');
    }, SETUP_TIMEOUT);

    it(
      'laat de week achter zonder koppeling',
      async () => {
        expect(await vastgelopenReden(o.goalId)).toBeNull();

        // ⚠️ **Drie argumenten, en de bevestiging is er één van.** Bij het meten
        //    van deze bevinding gaf een aanroep met één argument
        //    `{"ok": false, "reason": "not_confirmed"}` — en dat las als bewijs
        //    dat deze route niet bestond. Een handeling die niets deed, ziet
        //    eruit als een dichte deur. Vandaar dat de uitkomst hier getoetst
        //    wordt en niet aangenomen.
        const { data } = await o.eigenaar.db.rpc('verlaat_groep', {
          p_group_id: o.groupId,
          p_bevestigd: true,
          p_nieuwe_beheerder: o.beoordelaar.id,
        });
        expect((data as { ok?: boolean } | null)?.ok).toBe(true);

        expect(await vastgelopenReden(o.goalId)).toBe('geen_koppeling');
      },
      TEST_TIMEOUT,
    );
  });

  describe('route 3 — de beheerder zet de enige beoordelaar op inactive', () => {
    let o: Opstelling;
    beforeAll(async () => {
      o = await bouwOpstelling('r3');
    }, SETUP_TIMEOUT);

    it(
      'laat de week achter zonder iemand die mag oordelen',
      async () => {
        expect(await vastgelopenReden(o.goalId)).toBeNull();

        // ⚠️ **Door de beheerder en niet door het lid zelf.**
        //    `guard_group_member_update()` zet de `status` van een gewoon lid
        //    stilzwijgend terug; een meting die dat niet naleest, concludeert
        //    ten onrechte dat deze route dicht zit. Hier is de eigenaar de
        //    beheerder van zijn eigen groep.
        //
        // ⚠️ **Via `verwijder_lid()` sinds QS8-356.** Migratie 0199 sloot de kale
        //    PATCH-uitzetting. Dat maakt deze route niet dicht — de beheerder kan
        //    zijn enige beoordelaar nog steeds uitzetten — maar hij loopt nu langs
        //    de weg die ook opruimt. De vraag die deze test stelt, verandert er
        //    niet door: blijft de week achter zonder iemand die mag oordelen?
        const weg = await o.eigenaar.db.rpc('verwijder_lid', {
          p_group_id: o.groupId,
          p_user_id: o.beoordelaar.id,
          p_bevestigd: true,
        });
        expect(weg.error).toBeNull();
        expect((weg.data ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });

        const na = await adminDb()
          .from('group_members')
          .select('status')
          .eq('group_id', o.groupId)
          .eq('user_id', o.beoordelaar.id)
          .single();
        expect(na.data?.status).toBe('inactive');

        expect(await vastgelopenReden(o.goalId)).toBe('geen_beoordelaar');
      },
      TEST_TIMEOUT,
    );
  });

  describe('route 4 — de beheerder archiveert de groep', () => {
    let o: Opstelling;
    beforeAll(async () => {
      o = await bouwOpstelling('r4');
    }, SETUP_TIMEOUT);

    it(
      'laat de week achter in een groep die niemand meer opent',
      async () => {
        // ⚠️ **Deze route kwam met 0092 op 25-08, twee dagen vóór de bevinding
        //    werd opgeschreven, en stond er niet in.** Dat is precies wat de
        //    "wordt zwaarder als"-zin had moeten vangen.
        expect(await vastgelopenReden(o.goalId)).toBeNull();

        const { data } = await o.eigenaar.db.rpc('archiveer_groep', {
          p_group_id: o.groupId,
          p_bevestigd: true,
        });
        expect((data as { ok?: boolean } | null)?.ok).toBe(true);

        expect(await vastgelopenReden(o.goalId)).toBe('geen_actieve_groep');
      },
      TEST_TIMEOUT,
    );
  });

  /**
   * De toestand die de eigenaar zélf maakt — QS8-186, migratie 0147.
   *
   * ⚠️ **De belofte is domeinregel 3, en die is breder dan één tijdlijn.** Een
   *    eerdere versie van dit blok toetste drie handmatig gezette tijdlijnen, en
   *    de security-review vond daarna vijf routes die er groen langs liepen — met
   *    precies de diagnose uit CLAUDE.md regel 18 vraag 3: *deze test kan groen
   *    blijven terwijl de belofte breekt.* Hij gréép naar een toestand in plaats
   *    van naar de handeling.
   *
   *    Daarom staat de belofte hier nu als tabel: **geen handeling die de
   *    eigenaar alléén kan doen, levert bínnen zeven dagen een goedgekeurde week
   *    met punten op zonder goedkeuring van een buddy.** Elke route voert de
   *    échte handeling uit als de échte client, en assert daarna hetzelfde
   *    drietal.
   *
   * ⚠️ **"Binnen zeven dagen" hoort in die zin en is geen slag om de arm.** De
   *    conditie van 0147 is een afkoeling: ontkoppelen en dan zeven dagen
   *    niets doen brengt je terug bij het gedrag van 0135. Dat is bewust
   *    ontwerp — zie de kop van de migratie — maar wie de belofte zónder die
   *    voorwaarde opschrijft, laat een test iets bewaken wat er niet staat.
   *
   * ⚠️ **De must-allow-helft staat eronder en weegt even zwaar.** De
   *    auto-goedkeuring van 0135 bestaat voor wie zijn buddy búiten zijn schuld
   *    kwijtraakt. Zou deze reparatie die ook dichtzetten, dan hangt precies de
   *    gebruiker waarvoor hij gebouwd is voorgoed op `pending`.
   */
  describe('geen handeling van de eigenaar levert een goedkeuring op', () => {
    /**
     * Voert een route uit en legt de drie beloftes naast de uitkomst.
     *
     * @param voorafAfronden of de voltooiing al bestond vóór de handeling. Beide
     *   volgordes horen erin: bij QS8-186 sloot de eerste versie alleen
     *   "handeling eerst", en juist de ándere volgorde is wat iemand in het echt
     *   doet — je ontkoppelt pas als blijkt dat je buddy niet reageert.
     */
    async function routeBlijftDicht(
      label: string,
      voorafAfronden: boolean,
      handeling: (o: Opstelling) => Promise<void>,
    ): Promise<void> {
      const o = await bouwOpstelling(label, voorafAfronden);

      if (voorafAfronden) {
        await handeling(o);
      } else {
        // ⚠️ Handeling eerst, dán indienen — en de voltooiing bestaat hier nog
        //    niet, want anders ligt `submitted_at` per definitie vóór de
        //    stempel en is deze helft dezelfde tijdlijn als de andere.
        await handeling(o);
        o.completionId = await rondAf(o);
      }

      await verouder(o.completionId, 20);

      await draaiTermijn(7);

      expect(await weekstatus(o.completionId), `${label}: de week hoort te wachten`).toBe('pending');
      expect(await punten(o.goalId), `${label}: geen punten zonder buddy`).toBe(0);
      expect(await goedkeuringen(o.completionId), `${label}: er was geen beoordelaar`).toBe(0);
    }

    const ontkoppel = async (o: Opstelling): Promise<void> => {
      const { error } = await o.eigenaar.db.from('goal_group_links').delete().eq('goal_id', o.goalId);
      if (error) throw new Error(`ontkoppelen: ${error.message}`);
    };

    it(
      'route 1 — ontkoppelen en daarna afronden',
      () => routeBlijftDicht('route1', false, ontkoppel),
      SETUP_TIMEOUT,
    );

    /** ⚠️ De natuurlijkere volgorde, en degene die de eerste reparatie miste. */
    it(
      'route 2 — afronden, wachten of je buddy reageert, en dán ontkoppelen',
      () => routeBlijftDicht('route2', true, ontkoppel),
      SETUP_TIMEOUT,
    );

    /**
     * ⚠️ **Opnieuw koppelen en meteen weer ontkoppelen was de sleutel onder de
     *    eerste reparatie**, want die schoof de stempel waar zij zich op baseerde
     *    vooruit. Nu werkt diezelfde handeling tégen de eigenaar: elke nieuwe
     *    handeling legt de stempel alleen maar later.
     */
    it(
      'route 3 — opnieuw koppelen en weer ontkoppelen reset niets',
      () =>
        routeBlijftDicht('route3', true, async (o) => {
          await ontkoppel(o);
          const terug = await koppelDoel(o.eigenaar.db, { goal_id: o.goalId, group_id: o.groupId });
          if (terug.error) throw new Error(`terugkoppelen: ${terug.error.message}`);
          await ontkoppel(o);
        }),
      SETUP_TIMEOUT,
    );

    /**
     * ⚠️ **Eén koppeling laten staan zette de hele tak buiten werking** in de
     *    eerste versie, want die vroeg "is dit doel nu ontkoppeld?". Een
     *    zelfgemaakte lege groep kost één extra verzoek.
     */
    it(
      'route 4 — een tweede, lege eigen groep gekoppeld laten',
      () =>
        routeBlijftDicht('route4', true, async (o) => {
          const groep = await o.eigenaar.db.rpc('create_group', { group_name: 'Leeg-route4' });
          const data = groep.data as unknown as { ok?: boolean; group?: { id: string } };
          if (data.ok !== true || !data.group) throw new Error('lege groep aanmaken mislukte');

          const bij = await koppelDoel(o.eigenaar.db, { goal_id: o.goalId, group_id: data.group.id });
          if (bij.error) throw new Error(`bijkoppelen: ${bij.error.message}`);

          const weg = await o.eigenaar.db
            .from('goal_group_links')
            .delete()
            .eq('goal_id', o.goalId)
            .eq('group_id', o.groupId);
          if (weg.error) throw new Error(`ontkoppelen: ${weg.error.message}`);
        }),
      SETUP_TIMEOUT,
    );

    /** ⚠️ Wie een groep aanmaakt is er beheerder van — dit is één RPC. */
    it(
      'route 5 — je eigen groep archiveren',
      () =>
        routeBlijftDicht('route5', true, async (o) => {
          const { data, error } = await o.eigenaar.db.rpc('archiveer_groep', {
            p_group_id: o.groupId,
            p_bevestigd: true,
          });
          if (error) throw new Error(`archiveren: ${error.message}`);
          const uit = data as unknown as { ok?: boolean };
          if (uit.ok !== true) throw new Error(`archiveren geweigerd: ${JSON.stringify(data)}`);
        }),
      SETUP_TIMEOUT,
    );

    it(
      'route 6 — je enige beoordelaar op inactive zetten',
      () =>
        routeBlijftDicht('route6', true, async (o) => {
          // ⚠️ Via `verwijder_lid()` sinds QS8-356 — zie route 3 hierboven.
          const weg = await o.eigenaar.db.rpc('verwijder_lid', {
            p_group_id: o.groupId,
            p_user_id: o.beoordelaar.id,
            p_bevestigd: true,
          });
          if (weg.error) throw new Error(`deactiveren: ${weg.error.message}`);
          const uit = (weg.data ?? {}) as { ok?: boolean; reason?: string };
          if (uit.ok !== true) throw new Error(`deactiveren: ${uit.reason ?? '-'}`);
        }),
      SETUP_TIMEOUT,
    );

    /**
     * ⚠️ **De klok is niet van de client, en dat is een eigen route.** De termijn
     *    loopt vanaf `submitted_at`; stond die kolom in de INSERT-kolomgrant, dan
     *    is de wachttijd nul in plaats van zeven dagen.
     */
    it(
      'route 7 — `submitted_at` zelf meesturen',
      async () => {
        const o = await bouwOpstelling('route7');
        const w = await adminDb()
          .from('completions')
          .select('weekly_goal_id')
          .eq('id', o.completionId)
          .single();
        if (w.error || w.data === null) throw new Error(`weekdoel: ${w.error?.message}`);

        const poging = await o.eigenaar.db.from('completions').insert({
          weekly_goal_id: w.data.weekly_goal_id,
          user_id: o.eigenaar.id,
          achieved_level: 'ceiling',
          note: 'af',
          cycle_start_date: localDateIn('UTC' as TimeZone, now()) as IsoDate,
          submitted_at: new Date(Date.now() - 30 * 86_400_000).toISOString(),
        });

        expect(poging.error?.code, 'een client die zijn eigen indientijd zet hoort 42501 te krijgen').toBe(
          '42501',
        );
      },
      SETUP_TIMEOUT,
    );
  });

  /**
   * ⚠️ **De must-allow-helft.** 0135 bestaat voor wie zijn beoordelaar búiten zijn
   *    schuld kwijtraakt. Zou 0147 die ook dichtzetten, dan is de reparatie erger
   *    dan het gat: dan hangt precies die gebruiker voorgoed op `pending`.
   */
  describe('een verlies buiten de eigenaar om wordt nog steeds afgehandeld', () => {
    async function wordtAlsnogGoedgekeurd(
      label: string,
      handeling: (o: Opstelling) => Promise<void>,
    ): Promise<void> {
      const o = await bouwOpstelling(label);
      await verouder(o.completionId, 20);
      await handeling(o);
      await draaiTermijn(7);

      expect(await weekstatus(o.completionId), `${label}: hier hoort 0135 zijn werk te doen`).toBe(
        'approved',
      );
    }

    /**
     * ⚠️ **De zwaarste bevinding van de her-review, en het is een gewone
     *    dinsdag.** Je bent beheerder van je eigen groep met buddy B en lid C.
     *    Je zet C eruit omdat hij spamt; B kan je week nog gewoon beoordelen.
     *    De eerste versie van 0147 stempelde daarbij ál je doelen in die groep,
     *    terwijl er niets was vastgelopen. Twee weken later vertrok B **uit
     *    zichzelf** en de week kreeg nooit meer punten — precies de gebruiker
     *    waarvoor 0135 gebouwd is.
     *
     *    Gemeten vóór de reparatie: stempel `true` terwijl niets vastliep, en na
     *    het vertrek van B week `pending` met nul punten.
     */
    it(
      'een lid eruit zetten terwijl je buddy blijft, blokkeert later verlies niet',
      async () => {
        const o = await bouwOpstelling('mustallow-moderatie');

        const derde = await createTestUser('mustallow-moderatie-derde');
        const code = await adminDb()
          .from('groups')
          .select('invite_code')
          .eq('id', o.groupId)
          .single();
        if (code.error || code.data === null) throw new Error(`code: ${code.error?.message}`);

        const mee = await derde.db.rpc('join_group_with_code', {
          code: code.data.invite_code as string,
        });
        const meeUit = (mee.data ?? {}) as { ok?: boolean; reason?: string };
        if (meeUit.ok !== true) throw new Error(`derde werd geen lid: ${meeUit.reason ?? '?'}`);

        await verouder(o.completionId, 20);

        // De eigenaar modereert: het derde lid gaat eruit. De beoordelaar blijft.
        const eruit = await o.eigenaar.db.rpc('verwijder_lid', {
          p_group_id: o.groupId,
          p_user_id: derde.id,
          p_bevestigd: true,
        });
        if (eruit.error) throw new Error(`verwijderen: ${eruit.error.message}`);

        const doel = await adminDb()
          .from('goals')
          .select('beoordelaar_weggehaald_op')
          .eq('id', o.goalId)
          .single();
        if (doel.error) throw new Error(`stempel: ${doel.error.message}`);
        expect(
          doel.data?.beoordelaar_weggehaald_op,
          'er viel geen beoordelaar weg, dus er hoort geen stempel te staan',
        ).toBeNull();

        // En dán vertrekt de échte buddy uit zichzelf.
        const weg = await o.beoordelaar.db.rpc('verlaat_groep', {
          p_group_id: o.groupId,
          p_bevestigd: true,
        });
        if (weg.error) throw new Error(`verlaten: ${weg.error.message}`);

        await draaiTermijn(7);

        expect(
          await weekstatus(o.completionId),
          'dit verlies is niet van de eigenaar en hoort gewoon afgehandeld te worden',
        ).toBe('approved');
      },
      SETUP_TIMEOUT,
    );

    /**
     * ⚠️ **"De beurt ligt bij de eigenaar" klopt alleen zolang er iemand wacht.**
     *    Vroeg je buddy om toelichting en verliet hij daarna de groep uit
     *    zichzelf, dan wachtte er niemand meer — en toch bleef de vlag staan.
     *    Gemeten vóór de reparatie: geen stempel, reden `wacht_op_indiener`,
     *    week `pending` en nul punten, ook na zestig dagen.
     */
    it(
      'de buddy vroeg om toelichting en vertrok daarna zelf',
      async () => {
        const o = await bouwOpstelling('mustallow-vroeg-en-weg');

        const gevraagd = await o.beoordelaar.db.from('completion_approvals').insert({
          completion_id: o.completionId,
          approver_id: o.beoordelaar.id,
          subject_id: o.beoordelaar.id,
          group_id: o.groupId,
          status: 'more_info',
          comment: 'Hoe ver ben je gekomen?',
        });
        if (gevraagd.error) throw new Error(`toelichting: ${gevraagd.error.message}`);

        const weg = await o.beoordelaar.db.rpc('verlaat_groep', {
          p_group_id: o.groupId,
          p_bevestigd: true,
        });
        if (weg.error) throw new Error(`verlaten: ${weg.error.message}`);

        await verouder(o.completionId, 20);
        await draaiTermijn(7);

        expect(
          await weekstatus(o.completionId),
          'er wacht niemand meer op een antwoord, dus dit is een vastloper',
        ).toBe('approved');
      },
      SETUP_TIMEOUT,
    );

    it(
      'de buddy vertrekt uit zichzelf',
      () =>
        wordtAlsnogGoedgekeurd('mustallow-buddy', async (o) => {
          const { data, error } = await o.beoordelaar.db.rpc('verlaat_groep', {
            p_group_id: o.groupId,
            p_bevestigd: true,
          });
          if (error) throw new Error(`verlaten: ${error.message}`);
          const uit = data as unknown as { ok?: boolean };
          if (uit.ok !== true) throw new Error(`verlaten geweigerd: ${JSON.stringify(data)}`);
        }),
      SETUP_TIMEOUT,
    );

    /**
     * ⚠️⚠️ **Omgedraaid door 0437 (QS8-1050, besluit A van Quinten, 23-12-2026).** Tot 0437 was een groep die
     *    vanzelf in slaap viel een gewone vastloper, en deze twee tests eisten `approved`. Dat was het gat: de
     *    leden zijn er nog en de goedkeurknop werkt, dus een slapende groep kan nog keuren, en de termijn keurt de
     *    week niet meer vanzelf goed. `slaap_stille_groepen()` draait zonder JWT en stempelt niets; de week blijft
     *    open omdat ze niet vastligt, niet omdat de eigenaar iets deed. De meetscenario's en de omwegen staan in
     *    `slapende-groep-keurt.test.ts`.
     */
    async function blijftOpenInSlaap(label: string, handeling: (o: Opstelling) => Promise<void>): Promise<void> {
      const o = await bouwOpstelling(label);
      await verouder(o.completionId, 20);
      await handeling(o);
      await draaiTermijn(7);

      expect(await weekstatus(o.completionId), `${label}: een slapende groep kan nog keuren (0437)`).toBe('pending');
    }

    it(
      'het systeem legt de groep slapen, en de week blijft open (0437)',
      () =>
        blijftOpenInSlaap('slaap-blijft-open', async (o) => {
          const { error } = await adminDb()
            .from('groups')
            .update({ status: 'sleeping' })
            .eq('id', o.groupId);
          if (error) throw new Error(`slapen: ${error.message}`);
        }),
      SETUP_TIMEOUT,
    );

    it(
      'de buddy vroeg om toelichting en daarna viel de groep in slaap: de week blijft open (0437)',
      () =>
        blijftOpenInSlaap('vraag-en-slaap-blijft-open', async (o) => {
          const gevraagd = await o.beoordelaar.db.from('completion_approvals').insert({
            completion_id: o.completionId,
            approver_id: o.beoordelaar.id,
            subject_id: o.beoordelaar.id,
            group_id: o.groupId,
            status: 'more_info',
            comment: 'Hoe ver ben je gekomen?',
          });
          if (gevraagd.error) throw new Error(`toelichting: ${gevraagd.error.message}`);

          const { error } = await adminDb()
            .from('groups')
            .update({ status: 'sleeping' })
            .eq('id', o.groupId);
          if (error) throw new Error(`slapen: ${error.message}`);
        }),
      SETUP_TIMEOUT,
    );

    /**
     * ⚠️ **Wie een half jaar geleden ontkoppelde, is gewoon een solo-gebruiker.**
     *    Zonder deze afkoeling zou één ontkoppeling een doel voorgoed uitsluiten
     *    van de auto-goedkeuring — en dat is de dode keten van QS8-113 in een
     *    nieuwe jas.
     */
    it(
      'de eigenaar ontkoppelde lang geleden en werkt sindsdien solo',
      () =>
        wordtAlsnogGoedgekeurd('mustallow-oud', async (o) => {
          const weg = await o.eigenaar.db.from('goal_group_links').delete().eq('goal_id', o.goalId);
          if (weg.error) throw new Error(`ontkoppelen: ${weg.error.message}`);

          const oud = new Date(Date.now() - 180 * 86_400_000).toISOString();
          const { error } = await adminDb()
            .from('goals')
            .update({ beoordelaar_weggehaald_op: oud })
            .eq('id', o.goalId);
          if (error) throw new Error(`verouderen: ${error.message}`);
        }),
      SETUP_TIMEOUT,
    );
  });

  /**
   * ⚠️ **Het getal zeven, van onderaf en van bovenaf.** De routes hierboven
   *    bewijzen dát er een venster is; deze twee bewijzen hoe bréed het is. Zonder
   *    ze kon `- interval '7 days'` naar één seconde zonder dat er iets rood werd
   *    — en dat getal is in de kop van 0147, in de rollover en op de
   *    review-agenda de *prijs* van het weglopen bij domeinregel 3.
   */
  describe('de zeven dagen zijn een venster en geen formaliteit', () => {
    async function metAfstand(label: string, dagenVoor: number): Promise<Opstelling> {
      const o = await bouwOpstelling(label, false);
      await o.eigenaar.db.from('goal_group_links').delete().eq('goal_id', o.goalId);
      o.completionId = await rondAf(o);

      // Eerst het indienen ver genoeg terug om de termijn te laten verstrijken,
      // dán de stempel op zijn afstand — die tweede leest de eerste.
      await verouder(o.completionId, 20);
      await stempelVoorIndienen(o.goalId, dagenVoor);
      await draaiTermijn(7);
      return o;
    }

    it(
      'drie dagen vóór het indienen valt binnen het venster en blijft dicht',
      async () => {
        const o = await metAfstand('venster-drie', 3);
        expect(await weekstatus(o.completionId), 'binnen zeven dagen: geen goedkeuring').toBe(
          'pending',
        );
        expect(await punten(o.goalId)).toBe(0);
      },
      SETUP_TIMEOUT,
    );

    it(
      'acht dagen vóór het indienen valt erbuiten en gaat gewoon door',
      async () => {
        const o = await metAfstand('venster-acht', 8);
        expect(
          await weekstatus(o.completionId),
          'buiten zeven dagen is dit een solo-gebruiker en geen ontwijking',
        ).toBe('approved');
        expect(await punten(o.goalId)).toBe(2);
      },
      SETUP_TIMEOUT,
    );
  });

  /**
   * ⚠️ **Een beurt is geen vastloper, en dat verschil kostte twee lekken.**
   *    `completion_approvals_one_vote` staat één stem per beoordelaar toe en
   *    `trek_goedkeuring_in()` wist de rij niet. Ná een vraag om toelichting of
   *    een intrekking telt die buddy dus als "heeft gestemd", en dan viel de
   *    voltooiing door naar `geen_beoordelaar` — terwijl er een actieve buddy in
   *    een actieve groep zit. De termijn keurde hem daarna goed, mét punten en
   *    zonder één geldige goedkeuring.
   *
   *    De weg vooruit is `dien_opnieuw_in()`, en dat is een handeling van de
   *    **eigenaar**. Automatisch goedkeuren beloont hier dus precies het
   *    stilzitten van degene die aan zet is. Beide gevallen zijn gemeten vóór de
   *    reparatie: week `approved`, twee punten, nul geldige goedkeuringen.
   */
  describe('een beurt die bij de eigenaar ligt levert geen goedkeuring op', () => {
    async function beurtBlijftLiggen(
      label: string,
      handeling: (o: Opstelling) => Promise<void>,
    ): Promise<void> {
      const o = await bouwOpstelling(label);
      await handeling(o);

      // De eigenaar deed niets — de stempel hoort leeg te zijn. Zonder deze
      // regel zou de conditie van 0147 dit geval om de ándere reden dichthouden
      // en toetst de rest hier niets.
      const doel = await adminDb()
        .from('goals')
        .select('beoordelaar_weggehaald_op')
        .eq('id', o.goalId)
        .single();
      if (doel.error) throw new Error(`stempel: ${doel.error.message}`);
      expect(
        doel.data?.beoordelaar_weggehaald_op,
        `${label}: de eigenaar deed niets, dus er hoort geen stempel te staan`,
      ).toBeNull();

      await verouder(o.completionId, 20);
      await draaiTermijn(7);

      expect(await weekstatus(o.completionId), `${label}: de week hoort te wachten`).toBe(
        'pending',
      );
      expect(await punten(o.goalId), `${label}: geen punten zonder geldige goedkeuring`).toBe(0);
    }

    it(
      'de buddy vroeg om toelichting',
      () =>
        beurtBlijftLiggen('beurt-toelichting', async (o) => {
          const { error } = await o.beoordelaar.db.from('completion_approvals').insert({
            completion_id: o.completionId,
            approver_id: o.beoordelaar.id,
            subject_id: o.beoordelaar.id,
            group_id: o.groupId,
            status: 'more_info',
            comment: 'Hoe ver ben je gekomen?',
          });
          if (error) throw new Error(`toelichting vragen: ${error.message}`);
        }),
      SETUP_TIMEOUT,
    );

    /**
     * ⚠️ **De naad tussen deze reparatie en `dien_opnieuw_in()`.** Die functie
     *    maakt een níeuwe voltooiing, en die draagt geen enkele goedkeuring —
     *    dus de helft van de vlag die op `more_info` let, is daarna vals. Twee
     *    correcte onderdelen die aan elkaar knopen, en precies de plek waar
     *    CLAUDE.md regel 18 een test wil.
     *
     *    Gemeten: de nieuwe voltooiing wordt helemaal niet als vastgelopen
     *    gemeld, want de buddy heeft er nog niet over gestemd. Er is dus niets
     *    om automatisch goed te keuren, en dat is de goede uitkomst — de beurt
     *    ligt weer bij de beoordelaar.
     *
     * ⚠️ **De grendel die deze test bewaakt, met naam.** `vastgelopen_goedkeuringen()`
     *    telt de stem van een lid **per voltooiing** (`a.completion_id = c.id`)
     *    en niet per weekdoel. Zou dat per weekdoel gaan, dan telt de oude
     *    `more_info` mee voor de níeuwe indiening, is de week alsnog
     *    "vastgelopen" en keurt de termijn hem goed. Geijkt: die ene join
     *    verruimen maakt precies deze test rood en geen andere.
     */
    it(
      'opnieuw indienen geeft de beurt terug aan de buddy en niet aan de termijn',
      async () => {
        const o = await bouwOpstelling('beurt-opnieuw');

        const gevraagd = await o.beoordelaar.db.from('completion_approvals').insert({
          completion_id: o.completionId,
          approver_id: o.beoordelaar.id,
          subject_id: o.beoordelaar.id,
          group_id: o.groupId,
          status: 'more_info',
          comment: 'Hoe ver ben je gekomen?',
        });
        if (gevraagd.error) throw new Error(`toelichting vragen: ${gevraagd.error.message}`);

        const opnieuw = await o.eigenaar.db.rpc('dien_opnieuw_in', {
          p_weekly_goal_id: o.weeklyGoalId,
          p_achieved_level: 'ceiling',
          p_note: 'opnieuw af',
        });
        if (opnieuw.error) throw new Error(`opnieuw indienen: ${opnieuw.error.message}`);
        const uitkomst = opnieuw.data as unknown as { ok?: boolean; completion_id?: string };
        expect(uitkomst.ok, 'opnieuw indienen hoort te lukken').toBe(true);
        expect(uitkomst.completion_id, 'er hoort een nieuwe voltooiing te zijn').toBeTruthy();

        const nieuweId = uitkomst.completion_id as string;
        await verouder(nieuweId, 20);
        await draaiTermijn(7);

        expect(
          await vastgelopenReden(o.goalId),
          'de buddy heeft nog niet over de nieuwe voltooiing gestemd, dus er ligt niets vast',
        ).toBeNull();
        expect(await weekstatus(nieuweId), 'de week hoort op de buddy te wachten').toBe('pending');
        expect(await punten(o.goalId), 'geen punten zonder geldige goedkeuring').toBe(0);
      },
      SETUP_TIMEOUT,
    );

    it(
      'de buddy trok zijn goedkeuring in',
      () =>
        beurtBlijftLiggen('beurt-ingetrokken', async (o) => {
          const gegeven = await o.beoordelaar.db
            .from('completion_approvals')
            .insert({
              completion_id: o.completionId,
              approver_id: o.beoordelaar.id,
              subject_id: o.beoordelaar.id,
              group_id: o.groupId,
              status: 'approved',
            })
            .select('id')
            .single();
          if (gegeven.error || gegeven.data === null) {
            throw new Error(`goedkeuren: ${gegeven.error?.message}`);
          }

          const { error } = await o.beoordelaar.db.rpc('trek_goedkeuring_in', {
            p_approval_id: gegeven.data.id,
          });
          if (error) throw new Error(`intrekken: ${error.message}`);
        }),
      SETUP_TIMEOUT,
    );
  });

  /**
   * De naad tussen `dien_opnieuw_in()` en de termijn — QS8-1015, migratie 0393.
   *
   * ⚠️ Beide onderdelen klopten los. Opnieuw indienen geeft een nieuwe
   *    `submitted_at`, en 0147 vergeleek de handeling van de eigenaar daarmee. Zo
   *    schoof hij zijn eigen handeling het venster van zeven dagen uit.
   */
  describe('opnieuw indienen zet de klok van de eigenaar niet terug (0393)', () => {
    async function dienOpnieuwIn(o: Opstelling): Promise<void> {
      const { data, error } = await o.eigenaar.db.rpc('dien_opnieuw_in', {
        p_weekly_goal_id: o.weeklyGoalId,
        p_achieved_level: 'ceiling',
        p_note: 'opnieuw af',
      });
      if (error) throw new Error(`opnieuw indienen: ${error.message}`);
      const uit = data as unknown as { ok?: boolean; completion_id?: string; reason?: string };
      if (uit.ok !== true || !uit.completion_id) throw new Error(`opnieuw: ${uit.reason ?? '-'}`);
      o.completionId = uit.completion_id;
    }

    async function ontkoppel(o: Opstelling): Promise<void> {
      const { error } = await o.eigenaar.db.from('goal_group_links').delete().eq('goal_id', o.goalId);
      if (error) throw new Error(`ontkoppelen: ${error.message}`);
    }

    async function rpc(
      wie: TestUser,
      naam: 'archiveer_groep' | 'verwijder_lid' | 'verlaat_groep' | 'trek_goedkeuring_in',
      args: Record<string, unknown>,
    ): Promise<void> {
      const { data, error } = await wie.db.rpc(naam, args as never);
      if (error) throw new Error(`${naam}: ${error.message}`);
      const uit = (data ?? {}) as { ok?: boolean; reason?: string };
      if (uit.ok !== true) throw new Error(`${naam}: ${uit.reason ?? '-'}`);
    }

    async function stem(o: Opstelling, status: 'approved' | 'more_info'): Promise<string> {
      const { data, error } = await o.beoordelaar.db
        .from('completion_approvals')
        .insert({
          completion_id: o.completionId,
          approver_id: o.beoordelaar.id,
          subject_id: o.beoordelaar.id,
          group_id: o.groupId,
          status,
          comment: status === 'more_info' ? 'Hoe ver ben je gekomen?' : null,
        })
        .select('id')
        .single();
      if (error || data === null) throw new Error(`stemmen: ${error?.message}`);
      return data.id;
    }

    /** Indienen, de handeling, acht dagen wachten en opnieuw indienen; daarna de termijn uitzitten. */
    async function naOpnieuwIndienen(
      label: string,
      handeling: (o: Opstelling) => Promise<void>,
    ): Promise<Opstelling> {
      const o = await bouwOpstelling(label);
      await handeling(o);
      await verouder(o.completionId, 8);
      await dienOpnieuwIn(o);
      await verouder(o.completionId, 20);
      return o;
    }

    const EIGEN_HANDELING: [string, string, (o: Opstelling) => Promise<void>][] = [
      ['het doel ontkoppelen', 'opnieuw-los', ontkoppel],
      [
        'de eigen groep archiveren',
        'opnieuw-archief',
        (o) => rpc(o.eigenaar, 'archiveer_groep', { p_group_id: o.groupId, p_bevestigd: true }),
      ],
      [
        'de buddy eruit zetten',
        'opnieuw-eruit',
        (o) =>
          rpc(o.eigenaar, 'verwijder_lid', {
            p_group_id: o.groupId,
            p_user_id: o.beoordelaar.id,
            p_bevestigd: true,
          }),
      ],
      [
        'ontkoppelen nadat de buddy om toelichting vroeg',
        'opnieuw-vraag',
        async (o) => {
          await stem(o, 'more_info');
          await ontkoppel(o);
        },
      ],
      [
        'ontkoppelen nadat de buddy zijn goedkeuring introk',
        'opnieuw-ingetrokken',
        async (o) => {
          const id = await stem(o, 'approved');
          await rpc(o.beoordelaar, 'trek_goedkeuring_in', { p_approval_id: id });
          await ontkoppel(o);
        },
      ],
    ];

    it.each(EIGEN_HANDELING)(
      '%s en na acht dagen opnieuw indienen laat de week open',
      async (_naam, label, handeling) => {
        const o = await naOpnieuwIndienen(label, handeling);
        await draaiTermijn(7);

        expect(await weekstatus(o.completionId), 'zonder buddy hoort de week te wachten').toBe('pending');
        expect(await punten(o.goalId), 'geen punten zonder buddy').toBe(0);
        // 0109: overslaan is geen verzwijgen, het rapport blijft hem noemen.
        expect(await vastgelopenReden(o.goalId)).not.toBeNull();
      },
      SETUP_TIMEOUT,
    );

    it(
      'na opnieuw koppelen keurt de buddy de week alsnog goed, met punten',
      async () => {
        const o = await naOpnieuwIndienen('opnieuw-terug', ontkoppel);
        const terug = await koppelDoel(o.eigenaar.db, { goal_id: o.goalId, group_id: o.groupId });
        if (terug.error) throw new Error(`terugkoppelen: ${terug.error.message}`);

        await stem(o, 'approved');

        expect(await weekstatus(o.completionId)).toBe('approved');
        expect(await punten(o.goalId)).toBe(2);
      },
      SETUP_TIMEOUT,
    );

    /** Must-allow, domeinregel 11 pad 3: niet de eigenaar maar de buddy vertrok. */
    it(
      'vertrok de buddy zelf, dan houdt opnieuw indienen de termijn niet tegen',
      async () => {
        const o = await naOpnieuwIndienen('opnieuw-buddyweg', (x) =>
          rpc(x.beoordelaar, 'verlaat_groep', { p_group_id: x.groupId, p_bevestigd: true }),
        );
        await draaiTermijn(7);

        expect(await weekstatus(o.completionId)).toBe('approved');
        expect(await punten(o.goalId)).toBe(2);
      },
      SETUP_TIMEOUT,
    );

    /**
     * ⚠️ Must-allow, en het bewaakt "van déze week". Zou de conditie de eerste
     *    indiening van het hele dóél lezen, dan ligt die van een oude week vóór het
     *    ontkoppelen en krijgt een solo-gebruiker nooit meer punten.
     */
    it(
      'een eerdere week van hetzelfde doel telt niet mee voor wie sindsdien solo werkt',
      async () => {
        const o = await bouwOpstelling('opnieuw-solo', true, 1);
        await ontkoppel(o);
        await verouder(o.completionId, 20);

        const start = addDays(o.cycleStart, 7);
        const week = await adminDb()
          .from('weekly_goals')
          .insert({
            goal_id: o.goalId,
            title: 'VASTWEEK2',
            points_ceiling: 2,
            points_floor: 1,
            points_miss: -1,
            cycle_start_date: start,
          })
          .select('id')
          .single();
        if (week.error || week.data === null) throw new Error(`weekdoel: ${week.error?.message}`);

        const tweede: Opstelling = { ...o, weeklyGoalId: week.data.id, cycleStart: start };
        tweede.completionId = await rondAf(tweede);
        await dienOpnieuwIn(tweede);
        // Alleen de tweede week terug: de stempel ligt dan nog ruim zeven dagen eerder.
        const terug = new Date(Date.now() - 8 * 86_400_000).toISOString();
        const { error } = await adminDb()
          .from('completions')
          .update({ submitted_at: terug })
          .eq('weekly_goal_id', tweede.weeklyGoalId);
        if (error) throw new Error(`verouderen: ${error.message}`);

        await draaiTermijn(7);

        expect(await weekstatus(tweede.completionId), 'solo sinds twaalf dagen').toBe('approved');
        expect(await weekstatus(o.completionId), 'de oude week blijft wachten').toBe('pending');
      },
      SETUP_TIMEOUT,
    );

    /**
     * QS8-1021: de drie vervolggaten die de security-review van QS8-1015 vond.
     * Besluit A en B van Quinten, 23-12-2026 (reactie op QS8-1015).
     */
    describe('drie vervolggaten (QS8-1021)', () => {
      /** Spoelt élke indiening van het doel en de stempel evenveel terug: de volgorde blijft staan. */
      async function verouderDoel(goalId: string, dagen: number): Promise<void> {
        const admin = adminDb();
        const ms = dagen * 86_400_000;
        const weken = await admin.from('weekly_goals').select('id').eq('goal_id', goalId);
        if (weken.error) throw new Error(`verouderen: ${weken.error.message}`);
        const rijen = await admin
          .from('completions')
          .select('id, submitted_at')
          .in('weekly_goal_id', (weken.data ?? []).map((w) => w.id));
        if (rijen.error) throw new Error(`verouderen: ${rijen.error.message}`);
        for (const r of rijen.data ?? []) {
          if (r.submitted_at === null) continue;
          const t = new Date(new Date(r.submitted_at).getTime() - ms).toISOString();
          const { error } = await admin.from('completions').update({ submitted_at: t }).eq('id', r.id);
          if (error) throw new Error(`verouderen: ${error.message}`);
        }
        const doel = await admin.from('goals').select('beoordelaar_weggehaald_op').eq('id', goalId).single();
        if (doel.error) throw new Error(`verouderen: ${doel.error.message}`);
        const s = doel.data.beoordelaar_weggehaald_op;
        if (s === null) return;
        const t = new Date(new Date(s).getTime() - ms).toISOString();
        const { error } = await admin.from('goals').update({ beoordelaar_weggehaald_op: t }).eq('id', goalId);
        if (error) throw new Error(`verouderen: ${error.message}`);
      }

      async function stempel(goalId: string): Promise<string | null> {
        const { data, error } = await adminDb()
          .from('goals')
          .select('beoordelaar_weggehaald_op')
          .eq('id', goalId)
          .single();
        if (error) throw new Error(`stempel: ${error.message}`);
        return data.beoordelaar_weggehaald_op;
      }

      /**
       * ⚠️ Als de eigenaar zelf, met zijn JWT: dat is de route die het gat opende, en
       *    zo lopen RLS, de cyclustrigger (0198) en de dagplafonds mee.
       */
      async function nieuweWeek(o: Opstelling, start: IsoDate): Promise<Opstelling> {
        // Opstelling, geen handeling: `bouwOpstelling()` legt de week op vandaag, en de
        // cyclustrigger eist dat die op de startdag van de eigenaar valt.
        const dag = new Date(`${start}T00:00:00Z`).getUTCDay();
        const profiel = await adminDb().from('profiles').update({ week_start_day: dag }).eq('id', o.eigenaar.id);
        if (profiel.error) throw new Error(`startdag: ${profiel.error.message}`);

        const week = await o.eigenaar.db
          .from('weekly_goals')
          .insert({ goal_id: o.goalId, title: 'VASTWEEK-OPNIEUW', cycle_start_date: start })
          .select('id')
          .single();
        if (week.error || week.data === null) throw new Error(`weekdoel: ${week.error?.message}`);
        const tweede: Opstelling = { ...o, weeklyGoalId: week.data.id, cycleStart: start };
        tweede.completionId = await rondAf(tweede);
        return tweede;
      }

      it(
        'A: dezelfde week opnieuw aangemaakt telt als al ingediend en blijft open',
        async () => {
          const o = await bouwOpstelling('vervolg-a');
          await ontkoppel(o);
          expect(await stempel(o.goalId), 'zelf ontkoppeld').not.toBeNull();
          await verouderDoel(o.goalId, 8);

          const tweede = await nieuweWeek(o, o.cycleStart);
          await verouderDoel(o.goalId, 20);
          await draaiTermijn(7);

          expect(await weekstatus(tweede.completionId), 'de nieuwe kopie van de week').toBe('pending');
          expect(await weekstatus(o.completionId), 'de oorspronkelijke week').toBe('pending');
          expect(await punten(o.goalId), 'geen +2 zonder buddy').toBe(0);
        },
        SETUP_TIMEOUT,
      );

      it(
        'A, must-allow: een volgende week van een solo-doel wordt nog steeds goedgekeurd',
        async () => {
          const o = await bouwOpstelling('vervolg-a-solo', true, 1);
          await ontkoppel(o);
          await verouderDoel(o.goalId, 8);

          const volgende = await nieuweWeek(o, addDays(o.cycleStart, 7));
          await verouderDoel(o.goalId, 20);
          await draaiTermijn(7);

          expect(await weekstatus(volgende.completionId), 'solo sinds acht dagen').toBe('approved');
          expect(await weekstatus(o.completionId), 'de oude week blijft wachten').toBe('pending');
        },
        SETUP_TIMEOUT,
      );

      /**
       * ⚠️ De omweg via de startdag: `zet_week_startdag()` laat een pending week op
       *    haar oude datum staan, dus een tweede weekdoel voor dezelfde week valt dan
       *    een paar dagen verschoven. `nieuweWeek()` zet de startdag mee; de
       *    cyclustrigger (0198) staat zo'n datum dan toe.
       */
      it(
        'A: een kopie van de week op een verschoven startdag telt ook als al ingediend',
        async () => {
          const o = await bouwOpstelling('vervolg-a-schuif', true, 1);
          await ontkoppel(o);
          await verouderDoel(o.goalId, 8);

          const kopie = await nieuweWeek(o, addDays(o.cycleStart, 3));
          await verouderDoel(o.goalId, 20);
          await draaiTermijn(7);

          expect(await weekstatus(kopie.completionId)).toBe('pending');
          expect(await punten(o.goalId)).toBe(0);
        },
        SETUP_TIMEOUT,
      );

      it(
        'B: vertrok de buddy zelf, dan is daarna de lege groep archiveren geen "zelf weggehaald"',
        async () => {
          const o = await bouwOpstelling('vervolg-b-archief');
          await rpc(o.beoordelaar, 'verlaat_groep', { p_group_id: o.groupId, p_bevestigd: true });
          await rpc(o.eigenaar, 'archiveer_groep', { p_group_id: o.groupId, p_bevestigd: true });

          expect(await stempel(o.goalId)).toBeNull();
          await verouderDoel(o.goalId, 20);
          await draaiTermijn(7);
          expect(await weekstatus(o.completionId)).toBe('approved');
        },
        SETUP_TIMEOUT,
      );

      it(
        'B: vertrok de buddy zelf, dan is daarna ontkoppelen geen "zelf weggehaald"',
        async () => {
          const o = await bouwOpstelling('vervolg-b');
          await rpc(o.beoordelaar, 'verlaat_groep', { p_group_id: o.groupId, p_bevestigd: true });
          await ontkoppel(o);

          expect(await stempel(o.goalId), 'er viel bij het ontkoppelen niemand meer weg').toBeNull();
          await verouderDoel(o.goalId, 20);
          await draaiTermijn(7);

          expect(await weekstatus(o.completionId)).toBe('approved');
          expect(await punten(o.goalId)).toBe(2);
        },
        SETUP_TIMEOUT,
      );

      it(
        'B, must-block: was er vóór het ontkoppelen nog een buddy, dan blijft het een stempel',
        async () => {
          const o = await bouwOpstelling('vervolg-b-dicht');
          await ontkoppel(o);

          expect(await stempel(o.goalId)).not.toBeNull();
          await verouderDoel(o.goalId, 20);
          await draaiTermijn(7);

          expect(await weekstatus(o.completionId)).toBe('pending');
          expect(await punten(o.goalId)).toBe(0);
        },
        SETUP_TIMEOUT,
      );

      /** Een tweede groep van de eigenaar met een eigen buddy, en het doel eraan. */
      async function metTweedeGroep(o: Opstelling, label: string): Promise<string> {
        const buddy2 = await createTestUser(`${label}-buddy2`);
        const groep2 = await o.eigenaar.db.rpc('create_group', { group_name: `Vastgelopen-${label}-2` });
        const g2 = groep2.data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
        if (g2.ok !== true || !g2.group) throw new Error(`groep 2: ${JSON.stringify(groep2.data)}`);
        const mee = await buddy2.db.rpc('join_group_with_code', { code: g2.group.invite_code });
        if ((mee.data as { ok?: boolean } | null)?.ok !== true) throw new Error('buddy 2 werd geen lid');
        const k = await koppelDoel(o.eigenaar.db, { goal_id: o.goalId, group_id: g2.group.id });
        if (k.error) throw new Error(`koppeling 2: ${k.error.message}`);
        return g2.group.id;
      }

      async function blijftOpen(o: Opstelling): Promise<void> {
        await verouderDoel(o.goalId, 20);
        await draaiTermijn(7);
        expect(await weekstatus(o.completionId)).toBe('pending');
        expect(await punten(o.goalId)).toBe(0);
      }

      /**
       * ⚠️ Vijf keer, en dat is geen herhaling voor de zekerheid. Op 0393 was het
       *    vijf van de vijf keer zonder stempel; een race die één keer goed gaat,
       *    bewijst niets over het slot.
       */
      it.each([1, 2, 3, 4, 5])(
        'C: twee koppelingen tegelijk loslaten zet de stempel (ronde %i)',
        async (ronde) => {
          const o = await bouwOpstelling(`vervolg-c${ronde}`);
          const g2 = await metTweedeGroep(o, `vervolg-c${ronde}`);

          const los = (groupId: string) =>
            o.eigenaar.db.from('goal_group_links').delete().eq('goal_id', o.goalId).eq('group_id', groupId);
          const [een, twee] = await Promise.all([los(o.groupId), los(g2)]);
          if (een.error || twee.error) throw new Error(`ontkoppelen: ${een.error?.message ?? twee.error?.message}`);

          expect(await stempel(o.goalId), "beide buddy's zijn weg door de eigenaar").not.toBeNull();
          await blijftOpen(o);
        },
        SETUP_TIMEOUT,
      );

      it(
        'C: twee eigen groepen tegelijk archiveren zet de stempel',
        async () => {
          const o = await bouwOpstelling('vervolg-c-archief');
          const g2 = await metTweedeGroep(o, 'vervolg-c-archief');

          const archiveer = (groupId: string) =>
            o.eigenaar.db.rpc('archiveer_groep', { p_group_id: groupId, p_bevestigd: true } as never);
          const uit = await Promise.all([archiveer(o.groupId), archiveer(g2)]);
          for (const u of uit) {
            if (u.error || (u.data as { ok?: boolean } | null)?.ok !== true) {
              throw new Error(`archiveren: ${u.error?.message ?? JSON.stringify(u.data)}`);
            }
          }

          expect(await stempel(o.goalId)).not.toBeNull();
          await blijftOpen(o);
        },
        SETUP_TIMEOUT,
      );

      it(
        'C: twee buddy\'s in twee groepen tegelijk eruit zetten zet de stempel',
        async () => {
          const o = await bouwOpstelling('vervolg-c-lid');
          const g2 = await metTweedeGroep(o, 'vervolg-c-lid');
          const leden = await adminDb()
            .from('group_members')
            .select('user_id')
            .eq('group_id', g2)
            .neq('user_id', o.eigenaar.id)
            .single();
          if (leden.error) throw new Error(`buddy 2: ${leden.error.message}`);

          const eruit = (groupId: string, userId: string) =>
            o.eigenaar.db.rpc('verwijder_lid', { p_group_id: groupId, p_user_id: userId, p_bevestigd: true } as never);
          const uit = await Promise.all([eruit(o.groupId, o.beoordelaar.id), eruit(g2, leden.data.user_id)]);
          for (const u of uit) {
            if (u.error || (u.data as { ok?: boolean } | null)?.ok !== true) {
              throw new Error(`eruit zetten: ${u.error?.message ?? JSON.stringify(u.data)}`);
            }
          }

          expect(await stempel(o.goalId)).not.toBeNull();
          await blijftOpen(o);
        },
        SETUP_TIMEOUT,
      );

      it(
        'C, must-allow: één van twee groepen loslaten terwijl de andere een buddy houdt, stempelt niet',
        async () => {
          const o = await bouwOpstelling('vervolg-c-een');
          await metTweedeGroep(o, 'vervolg-c-een');
          const { error } = await o.eigenaar.db
            .from('goal_group_links')
            .delete()
            .eq('goal_id', o.goalId)
            .eq('group_id', o.groupId);
          if (error) throw new Error(`ontkoppelen: ${error.message}`);

          expect(await stempel(o.goalId), 'de tweede buddy kan nog beoordelen').toBeNull();
        },
        SETUP_TIMEOUT,
      );
    });
  });

  /**
   * De goedkeuringstermijn — QS8-178, migratie 0135.
   *
   * ⚠️ **De belofte is dat geen van de vier routes een week eeuwig laat hangen.**
   *    Daarom draait dit blok ze alle vier langs en niet één als steekproef: de
   *    bevinding van 27-08 telde er twee terwijl het er vier waren, en de twee
   *    die hij miste waren precies de twee die niemand verwachtte.
   *
   * ⚠️ **`submitted_at` wordt met de hand teruggezet.** De termijn loopt vanaf
   *    het indienen, dus een test die zeven dagen wacht is geen test. Dat is
   *    geen truc: het is de enige manier om een tijdgrens te toetsen zonder de
   *    klok van de database te verzetten, en het raakt precies de kolom die de
   *    functie leest.
   */
  describe('de goedkeuringstermijn handelt elke route af', () => {
    async function keurGoed(termijn = 7): Promise<number> {
      // ⚠️ Zie `draaiTermijn()` hierboven: zonder `p_owner_ids` raakt deze job
      //    de weken van elke andere suite (QS8-577).
      const { data, error } = await adminDb().rpc('keur_vastgelopen_goedkeuringen_goed', {
        p_termijn_dagen: termijn,
        p_owner_ids: eigenGebruikers(),
      });
      if (error) throw new Error(`termijn: ${error.message}`);
      return data as unknown as number;
    }

    /**
     * ⚠️ **De belangrijkste van dit blok.** Een week die nog binnen de termijn
     *    valt, hoort met rust gelaten te worden — anders is de termijn geen
     *    termijn maar een automatische goedkeuring, en dan is peer-goedkeuring
     *    afgeschaft zonder dat iemand dat besloten heeft (domeinregel 3).
     */
    it(
      'laat een vastgelopen week bínnen de termijn met rust',
      async () => {
        const o = await bouwOpstelling('termijn-vers');

        const { error } = await o.eigenaar.db
          .from('goal_group_links')
          .delete()
          .eq('goal_id', o.goalId);
        expect(error).toBeNull();
        expect(await vastgelopenReden(o.goalId)).toBe('geen_koppeling');

        await verouder(o.completionId, 3);
        await keurGoed(7);

        expect(await weekstatus(o.completionId)).toBe('pending');
      },
      TEST_TIMEOUT,
    );

    it(
      'laat een gezonde week met rust, hoe oud hij ook is',
      async () => {
        const o = await bouwOpstelling('termijn-gezond');

        // Niets ontkoppeld: er is nog een beoordelaar. Dan is er niets vastgelopen.
        expect(await vastgelopenReden(o.goalId)).toBeNull();

        await verouder(o.completionId, 60);
        await keurGoed(7);

        expect(await weekstatus(o.completionId)).toBe('pending');
      },
      TEST_TIMEOUT,
    );

    /**
     * ⚠️ Alle vier de routes, elk met een eigen opstelling. De handeling zelf
     *    wordt gecontroleerd vóór de uitkomst — dat is de les uit dit issue:
     *    twee metingen zagen er eerst uit als "geen route" terwijl in werkelijkheid
     *    de hándeling niet gelukt was.
     */
    it(
      'keurt na de termijn alsnog goed, langs elk van de vier routes',
      async () => {
        // R1 — de eigenaar ontkoppelt zijn doel.
        const r1 = await bouwOpstelling('termijn-r1');
        const ontkoppeld = await r1.eigenaar.db
          .from('goal_group_links')
          .delete()
          .eq('goal_id', r1.goalId);
        expect(ontkoppeld.error, 'R1: ontkoppelen moet lukken').toBeNull();

        // R2 — de eigenaar verlaat de groep. Drie argumenten; zie route 2 hierboven.
        const r2 = await bouwOpstelling('termijn-r2');
        const verlaten = await r2.eigenaar.db.rpc('verlaat_groep', {
          p_group_id: r2.groupId,
          p_bevestigd: true,
          p_nieuwe_beheerder: r2.beoordelaar.id,
        });
        expect(
          (verlaten.data as { ok?: boolean } | null)?.ok,
          'R2: verlaten moet lukken',
        ).toBe(true);

        // R3 — de beheerder zet de enige beoordelaar op inactive.
        const r3 = await bouwOpstelling('termijn-r3');
        const gedeactiveerd = await adminDb()
          .from('group_members')
          .update({ status: 'inactive' })
          .eq('group_id', r3.groupId)
          .eq('user_id', r3.beoordelaar.id);
        expect(gedeactiveerd.error, 'R3: deactiveren moet lukken').toBeNull();

        // R4 — de beheerder archiveert de groep.
        const r4 = await bouwOpstelling('termijn-r4');
        const gearchiveerd = await adminDb()
          .from('groups')
          .update({ status: 'archived' })
          .eq('id', r4.groupId);
        expect(gearchiveerd.error, 'R4: archiveren moet lukken').toBeNull();

        const routes = [r1, r2, r3, r4];

        // ⚠️ Alle vier blijven zíchtbaar — dat is de belofte van 0109 en die
        //    verandert niet. Zonder deze regel toetst de rest hier niets.
        for (const [i, o] of routes.entries()) {
          expect(await vastgelopenReden(o.goalId), `route ${i + 1} hoort vastgelopen te zijn`)
            .not.toBeNull();
          await verouder(o.completionId, 10);
        }

        await keurGoed(7);

        /**
         * ⚠️ **Hier is deze test op 01-09 gesplitst, en dat is een besluit en
         *    geen verzwakking.** 0135 keurde alle vier de routes goed, met als
         *    onderbouwing dat het alle vier handelingen van een ánder zijn. Die
         *    onderbouwing bleek onjuist (QS8-186): R1 en R2 doet de eigenaar
         *    zelf, en dan is de auto-goedkeuring een weg om domeinregel 3 heen.
         *    R3 en R4 lopen hier via `adminDb()` — een handeling zonder
         *    `auth.uid()`, dus niet van de eigenaar — en die horen wél door te
         *    gaan.
         */
        for (const [i, o] of [r3, r4].entries()) {
          expect(
            await weekstatus(o.completionId),
            `R${i + 3} is niet door de eigenaar veroorzaakt en hoort goedgekeurd te zijn`,
          ).toBe('approved');
        }

        for (const [i, o] of [r1, r2].entries()) {
          expect(
            await weekstatus(o.completionId),
            `R${i + 1} is een handeling van de eigenaar en hoort te blijven wachten`,
          ).toBe('pending');
          expect(await punten(o.goalId), `R${i + 1} hoort geen punten op te leveren`).toBe(0);
        }
      },
      TEST_TIMEOUT,
    );

    /**
     * ⚠️ **Append-only, dus twee keer draaien mag niets extra's boeken**
     *    (domeinregel 6). De rollover draait elk uur; zonder deze eigenschap zou
     *    één vastgelopen week elke ronde opnieuw punten opleveren.
     */
    it(
      'boekt bij een tweede ronde niets extra',
      async () => {
        const o = await bouwOpstelling('termijn-nogmaals');

        // ⚠️ Via `adminDb()` en niet via de eigenaar: sinds 0147 wordt een
        //    vastloper die de eigenaar zélf maakt niet meer afgehandeld, en dan
        //    toetst deze test niets meer over dubbel boeken. De eigenschap die
        //    hier bewaakt wordt — append-only — staat daar los van.
        const gearchiveerd = await adminDb()
          .from('groups')
          .update({ status: 'archived' })
          .eq('id', o.groupId);
        expect(gearchiveerd.error, 'archiveren moet lukken').toBeNull();
        await verouder(o.completionId, 10);

        await keurGoed(7);
        expect(await weekstatus(o.completionId)).toBe('approved');

        const punten = async (): Promise<number> => {
          const { data, error } = await adminDb()
            .from('points_ledger')
            .select('id')
            .eq('user_id', o.eigenaar.id);
          if (error) throw new Error(`punten: ${error.message}`);
          return (data ?? []).length;
        };

        const na1 = await punten();
        await keurGoed(7);
        expect(await punten(), 'een tweede ronde mag niets toevoegen').toBe(na1);
      },
      TEST_TIMEOUT,
    );
  });
  /**
   * ⚠️⚠️ **De belofte: een automatische goedkeuring is achteraf te herkennen** —
   *    QS8-453, migratie 0257. Dit is een uitzondering op een **autorisatiegrens**
   *    (domeinregel 3: alleen een groepsgenoot mag goedkeuren), en zo'n
   *    uitzondering die geen spoor nalaat is achteraf niet te reconstrueren — en
   *    dus ook niet met een correctie-record recht te zetten (domeinregel 6).
   *
   * ⚠️ **Beide routes staan hieronder, en dat is het punt.** "Er staat `true` bij
   *    de automatische route" is goedkoop te halen door de kolom altijd op `true`
   *    te zetten. De belofte is *onderscheid*, en die is pas getoetst als de
   *    normale peer-goedkeuring in dezelfde suite `false` oplevert.
   *
   * ⚠️ Punten zijn privé (domeinregel 10), dus het uitlezen gaat per definitie via
   *    de beheerdersclient. Dat is opstelling, niet wat hier getoetst wordt.
   */
  describe('een automatische goedkeuring laat een spoor na (0257)', () => {
    async function boekingen(
      userId: string,
    ): Promise<{ readonly reason: string; readonly zonder: boolean; readonly delta: number }[]> {
      const { data, error } = await adminDb()
        .from('points_ledger')
        .select('reason, zonder_beoordelaar, delta')
        .eq('user_id', userId);
      if (error) throw new Error(`points_ledger: ${error.message}`);

      return (data ?? []).map((r) => ({
        reason: r.reason as string,
        zonder: r.zonder_beoordelaar as boolean,
        delta: r.delta as number,
      }));
    }

    it(
      'markeert de boeking van een week die de termijn goedkeurde',
      async () => {
        const o = await bouwOpstelling('spoor-automatisch');
        await verouder(o.completionId, 20);

        // Route 2: de eigenaar verliest zijn enige beoordelaar doordat die vertrekt.
        const weg = await o.beoordelaar.db.rpc('verlaat_groep', {
          p_group_id: o.groupId,
          p_bevestigd: true,
        });
        if (weg.error) throw new Error(`verlaten: ${weg.error.message}`);

        await draaiTermijn(7);
        expect(await weekstatus(o.completionId)).toBe('approved');

        const rijen = await boekingen(o.eigenaar.id);
        expect(rijen, 'er hoort precies één boeking te staan').toHaveLength(1);
        expect(
          rijen[0]?.zonder,
          'de automatische goedkeuring is niet te onderscheiden van een peer-goedkeuring — ' +
            'dat is precies de uitzondering op domeinregel 3 die geen spoor nalaat',
        ).toBe(true);

        // ⚠️ De reden blíjft die van een gewone goedkeuring, en dat is het besluit
        //    van dit issue: `reason` zit in `points_ledger_dedupe_idx`.
        expect(rijen[0]?.reason).toMatch(/^completion_approved_(ceiling|floor)$/);
      },
      TEST_TIMEOUT,
    );

    it(
      'en laat de boeking van een echte peer-goedkeuring ongemarkeerd',
      async () => {
        const o = await bouwOpstelling('spoor-peer');

        const { error } = await o.beoordelaar.db.from('completion_approvals').insert({
          completion_id: o.completionId,
          approver_id: o.beoordelaar.id,
          subject_id: o.eigenaar.id,
          group_id: o.groupId,
          status: 'approved',
        });
        expect(error).toBeNull();

        const rijen = await boekingen(o.eigenaar.id);
        expect(rijen, 'de peer-goedkeuring boekte niet').toHaveLength(1);
        expect(
          rijen[0]?.zonder,
          'een gewone goedkeuring wordt gemarkeerd als automatisch — dan zegt de kolom niets',
        ).toBe(false);
      },
      TEST_TIMEOUT,
    );

    /**
     * ⚠️⚠️ **De naad die de eerste versie van 0257 miste** — gevonden door de
     *    security-review en zelf nagemeten.
     *
     *    Het pad is een gewone volgorde: je buddy keurt je week goed, bedenkt
     *    zich en trekt het in, en verlaat daarna de groep. `trek_goedkeuring_in()`
     *    boekt een `correction` en zet de week terug op `pending`, maar laat de
     *    oorspronkelijke `completion_approved_*`-rij staan — append-only,
     *    domeinregel 6. Die rij bezet de dedupe-sleutel al.
     *
     *    De termijn keurt de week daarna alsnog goed, de insert botst, en
     *    `on conflict do nothing` slikte hem — **inclusief het spoor**. Het
     *    grootboek beweerde dan dat een groepsgenoot deze week goedkeurde,
     *    terwijl de termijn dat deed zonder één geldige goedkeuring. Precies de
     *    verwisseling waar dit issue voor bestaat.
     *
     * ⚠️ De drie gevallen hierboven bouwen elk een verse opstelling zónder eerdere
     *    boeking, dus geen ervan raakte deze naad. Regel 18 vraag 3: de test kon
     *    groen blijven terwijl de belofte brak.
     *
     * ⚠️⚠️ **Stond `it.fails` tot 14-09-2026 en is nu een gewone toets** — QS8-456,
     *    migratie 0266. De reparatie die voor de hand lag — `on conflict … do
     *    update set zonder_beoordelaar = true` — was onjuist: die rij ís een echte
     *    peer-goedkeuring, en hem als automatisch stempelen maakt het grootboek
     *    onwaar in de andere richting.
     *
     *    Wat hier werkelijk stukzat was groter dan het spoor: de week stond op
     *    `approved` terwijl de eigenaar er **netto nul punten** voor had (+2 van de
     *    ingetrokken goedkeuring, −2 correctie, en de termijn boekte niets omdat de
     *    dedupe-sleutel bezet was). Domeinregel 10: de score moet iets zeggen.
     *
     *    `points_ledger.ronde` lost dat op: de termijn boekt in de volgende ronde,
     *    en binnen één ronde blijft dubbel boeken onmogelijk. Deze toets eist nu
     *    **allebei** de helften — het spoor én de punten — want alleen het spoor
     *    toetsen laat de netto-nul-week groen door.
     */
    it(
      'markeert ook een week waarvan een eerdere goedkeuring was ingetrokken (QS8-456)',
      async () => {
        const o = await bouwOpstelling('spoor-ingetrokken');

        const goedgekeurd = await o.beoordelaar.db
          .from('completion_approvals')
          .insert({
            completion_id: o.completionId,
            approver_id: o.beoordelaar.id,
            subject_id: o.eigenaar.id,
            group_id: o.groupId,
            status: 'approved',
          })
          .select('id')
          .single();
        if (goedgekeurd.error) throw new Error(`goedkeuren: ${goedgekeurd.error.message}`);

        const terug = await o.beoordelaar.db.rpc('trek_goedkeuring_in', {
          p_approval_id: goedgekeurd.data.id as string,
        });
        if (terug.error) throw new Error(`intrekken: ${terug.error.message}`);

        expect(await weekstatus(o.completionId), 'de intrekking zette de week niet terug').toBe(
          'pending',
        );

        await verouder(o.completionId, 20);
        const weg = await o.beoordelaar.db.rpc('verlaat_groep', {
          p_group_id: o.groupId,
          p_bevestigd: true,
        });
        if (weg.error) throw new Error(`verlaten: ${weg.error.message}`);

        await draaiTermijn(7);
        expect(await weekstatus(o.completionId)).toBe('approved');

        const rijen = await boekingen(o.eigenaar.id);

        // Helft 1 — het spoor. Zonder deze rij beweert het grootboek dat een
        // groepsgenoot deze week goedkeurde, terwijl de termijn dat deed zonder
        // één geldige goedkeuring.
        expect(
          rijen.some((r) => r.zonder && r.reason.startsWith('completion_approved_')),
          'de termijn boekte geen rij met `zonder_beoordelaar` — de dedupe-botsing ' +
            'slikte het spoor',
        ).toBe(true);

        // ⚠️⚠️ Helft 2 — de punten, en dít is wat QS8-456 werkelijk was. Toets je
        //    alleen het spoor, dan blijft een week die `approved` heet en netto
        //    nul oplevert gewoon groen: precies de vorm van regel 18 vraag 3.
        //    📏 Vóór 0266: +2, −2, en de boeking van de termijn geslikt = 0.
        const netto = rijen.reduce((n, r) => n + r.delta, 0);
        expect(
          netto,
          'de week staat op `approved` maar levert de eigenaar netto niets op',
        ).toBeGreaterThan(0);
      },
      TEST_TIMEOUT,
    );

    /**
     * ⚠️⚠️ **Dit is de grendel die de reviewrij zou hebben verzwakt.** Die stelde
     *    een eigen `reason` voor — `completion_auto_approved_*`. 📏 Gemeten:
     *    `points_ledger_dedupe_idx` is `UNIQUE (user_id, reason, ref_type, ref_id)`,
     *    dus twee boekingen voor dezelfde week met verschillende `reason` passen er
     *    allebei in. De automatische route deelt daarom zijn reden mét de
     *    peer-route; het spoor zit in een kolom. De toets dat die reden uit de
     *    gedeelde verzameling komt, staat hierboven in het eerste geval.
     *
     * ⚠️⚠️ **Wat deze index níet afdwingt, en dat is gemeten en niet aangenomen:**
     *    dezelfde week kan een `completion_approved_floor` **én** een
     *    `completion_approved_ceiling` dragen — 2 rijen, 3 punten voor een week met
     *    een plafond van 2. Dat gat bestond vóór dit issue en staat er nog; het
     *    hangt aan `reason` in de indexsleutel en niet aan de kolom die hier
     *    bijkomt. Losgetrokken als QS8-454, want repareren raakt het puntenmodel
     *    en niet deze feature.
     *
     *    Deze test belooft dus niet meer dan hij waarmaakt: **twee keer dezelfde
     *    reden voor dezelfde week botst.** Dat is de grendel waar
     *    `on conflict do nothing` in de functie op leunt.
     */
    it(
      'weigert een tweede boeking met dezelfde reden voor dezelfde week',
      async () => {
        const o = await bouwOpstelling('spoor-dedupe');
        await verouder(o.completionId, 20);

        const weg = await o.beoordelaar.db.rpc('verlaat_groep', {
          p_group_id: o.groupId,
          p_bevestigd: true,
        });
        if (weg.error) throw new Error(`verlaten: ${weg.error.message}`);

        await draaiTermijn(7);
        const na = await boekingen(o.eigenaar.id);
        expect(na, 'de automatische goedkeuring boekte niet').toHaveLength(1);

        const week = await adminDb()
          .from('completions')
          .select('weekly_goal_id')
          .eq('id', o.completionId)
          .single();
        if (week.error) throw new Error(`week: ${week.error.message}`);

        const nogEens = await adminDb()
          .from('points_ledger')
          .insert({
            user_id: o.eigenaar.id,
            goal_id: o.goalId,
            delta: na[0]?.delta ?? 2,
            reason: na[0]?.reason ?? 'completion_approved_ceiling',
            ref_type: 'weekly_goal',
            ref_id: week.data.weekly_goal_id as string,
            zonder_beoordelaar: true,
          });

        expect(
          nogEens.error?.code,
          'de dedupe-grendel liet een tweede boeking met dezelfde reden toe — dan ' +
            'beschermt `on conflict do nothing` in de functie niets meer',
        ).toBe('23505');

        expect(
          (await boekingen(o.eigenaar.id)).reduce((som, r) => som + r.delta, 0),
          'het totaal veranderde door een geweigerde boeking',
        ).toBe(na.reduce((som, r) => som + r.delta, 0));
      },
      TEST_TIMEOUT,
    );
  });

  /**
   * QS8-456, de tweede route — gevonden in de security-ronde op migratie 0266.
   *
   * ⚠️⚠️ **De eerste versie van 0266 repareerde alleen de termijn, en dit is de
   *    waarschijnlijkste vorm van dezelfde bug.** Hier hoeft niemand de groep te
   *    verlaten en hoeft er geen week te verstrijken: drie handelingen binnen een
   *    kwartier, en een gewoon tweede groepslid dat alsnog goedkeurt.
   *
   *    📏 Gemeten vóór de reparatie: week `approved`, punten eigenaar **0**.
   *    `award_points_on_approval()` boekte impliciet ronde 1 en botste op de rij
   *    van de ingetrokken goedkeuring.
   *
   * ⚠️ Géén enkele bestaande toets raakte deze naad — `vastgelopen.test.ts` toetste
   *    alleen de termijnroute, en `goedkeuringsdrempel.test.ts` trekt wel in maar
   *    keurt daarna niet opnieuw goed en telt geen punten. Regel 18 vraag 5: elk
   *    schakeltje af, de keten onderbroken.
   */
  describe('een tweede beoordelaar keurt goed nadat de eerste introk (QS8-456)', () => {
    it(
      'levert de eigenaar alsnog zijn punten op',
      async () => {
        const o = await bouwOpstelling('tweede-beoordelaar');

        const admin = adminDb();
        const groep = await admin
          .from('groups')
          .select('invite_code')
          .eq('id', o.groupId)
          .single();
        if (groep.error || !groep.data) throw new Error(`uitnodigingscode: ${groep.error?.message}`);

        const tweede = await createTestUser('tweede-beoordelaar-a2');
        const mee = await tweede.db.rpc('join_group_with_code', {
          code: groep.data.invite_code as string,
        });
        const meeData = (mee.data ?? {}) as { ok?: boolean; reason?: string };
        if (meeData.ok !== true) throw new Error(`a2 werd geen lid: ${meeData.reason ?? '?'}`);

        // 1. a1 keurt goed
        const eerste = await o.beoordelaar.db
          .from('completion_approvals')
          .insert({
            completion_id: o.completionId,
            approver_id: o.beoordelaar.id,
            subject_id: o.eigenaar.id,
            group_id: o.groupId,
            status: 'approved',
          })
          .select('id')
          .single();
        if (eerste.error) throw new Error(`a1 goedkeuren: ${eerste.error.message}`);
        expect(await weekstatus(o.completionId)).toBe('approved');

        // 2. a1 trekt in — binnen het kwartier, dus een misklik
        const terug = await o.beoordelaar.db.rpc('trek_goedkeuring_in', {
          p_approval_id: eerste.data.id as string,
        });
        if (terug.error) throw new Error(`intrekken: ${terug.error.message}`);
        expect(await weekstatus(o.completionId), 'de intrekking zette de week niet terug').toBe(
          'pending',
        );

        // 3. a2 keurt alsnog goed — een échte peer-goedkeuring
        const tweedeKeur = await tweede.db
          .from('completion_approvals')
          .insert({
            completion_id: o.completionId,
            approver_id: tweede.id,
            subject_id: o.eigenaar.id,
            group_id: o.groupId,
            status: 'approved',
          })
          .select('id')
          .single();
        if (tweedeKeur.error) throw new Error(`a2 goedkeuren: ${tweedeKeur.error.message}`);

        expect(await weekstatus(o.completionId)).toBe('approved');

        // ⚠️ Dít is de belofte. Vóór de reparatie stond hier 0.
        const netto = await punten(o.goalId);
        expect(
          netto,
          'de week staat op `approved` maar levert de eigenaar netto niets op — ' +
            'award_points_on_approval() botste op de rij van de ingetrokken goedkeuring',
        ).toBeGreaterThan(0);
      },
      TEST_TIMEOUT,
    );

    it(
      'laat die tweede beoordelaar zijn goedkeuring ook weer intrekken',
      async () => {
        // ⚠️ 📏 Vóór de reparatie wierp deze tweede intrekking `23505` op
        //    `points_ledger_dedupe_idx`: de correctie van a2 botste op die van a1.
        //    Een databasefout op een ongedaan-maken-knop.
        const o = await bouwOpstelling('tweede-intrekking');

        const admin = adminDb();
        const groep = await admin
          .from('groups')
          .select('invite_code')
          .eq('id', o.groupId)
          .single();
        if (groep.error || !groep.data) throw new Error(`uitnodigingscode: ${groep.error?.message}`);

        const tweede = await createTestUser('tweede-intrekking-a2');
        const mee = await tweede.db.rpc('join_group_with_code', {
          code: groep.data.invite_code as string,
        });
        if ((mee.data as { ok?: boolean })?.ok !== true) throw new Error('a2 werd geen lid');

        const keur = async (u: typeof tweede) => {
          const r = await u.db
            .from('completion_approvals')
            .insert({
              completion_id: o.completionId,
              approver_id: u.id,
              subject_id: o.eigenaar.id,
              group_id: o.groupId,
              status: 'approved',
            })
            .select('id')
            .single();
          if (r.error) throw new Error(`goedkeuren: ${r.error.message}`);
          return r.data.id as string;
        };

        const id1 = await keur(o.beoordelaar);
        const in1 = await o.beoordelaar.db.rpc('trek_goedkeuring_in', { p_approval_id: id1 });
        if (in1.error) throw new Error(`eerste intrekking: ${in1.error.message}`);

        const id2 = await keur(tweede);
        const in2 = await tweede.db.rpc('trek_goedkeuring_in', { p_approval_id: id2 });

        expect(in2.error, `tweede intrekking wierp: ${in2.error?.message ?? ''}`).toBeNull();
        expect((in2.data as { ok?: boolean })?.ok).toBe(true);
      },
      TEST_TIMEOUT,
    );
  });
});
