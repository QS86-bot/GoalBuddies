import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  adminDb,
  anonDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { ANTWOORD_NEE, psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De sociale lus — QS8-1065, migraties 0439 (K07), 0440 (K48) en 0441 (K35).
 *
 * ⚠️ **Elke aanroep onder toets loopt met een echt JWT via PostgREST.** Alleen de opbouw en de controle van wat er
 *    fysiek staat gaan via psql als superuser.
 *
 * ⚠️ **De bevestigende toets staat in elk blok eerst.** Een lege uitslag is gratis groen op een functie die nooit iets
 *    teruggeeft (regel 18, vraag 3).
 */

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 30_000;

const beschikbaar =
  rlsTestsConfigured &&
  stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'groepskaart_signalen'", import.meta.url);

interface Antwoord {
  readonly data: unknown;
  readonly error: { readonly code?: string; readonly message: string } | null;
}

async function rpc(wie: TestUser, naam: string, args: Record<string, unknown> = {}): Promise<Antwoord> {
  const { data, error } = await wie.db.rpc(naam as never, args as never);
  return { data, error };
}

async function rijen<T>(wie: TestUser, naam: string, args: Record<string, unknown> = {}): Promise<T[]> {
  const a = await rpc(wie, naam, args);
  expect(a.error).toBeNull();
  return (a.data ?? []) as T[];
}

async function maakGroep(eigenaar: TestUser, naam: string): Promise<{ id: string; code: string }> {
  const uit = (await rpc(eigenaar, 'create_group', { group_name: naam })).data as {
    ok?: boolean;
    group?: { id: string; invite_code: string };
  };
  if (uit.ok !== true || !uit.group) throw new Error(`groep ${naam}: ${JSON.stringify(uit)}`);
  registreerGroep(uit.group.id);
  return { id: uit.group.id, code: uit.group.invite_code };
}

async function doeMee(wie: TestUser, code: string): Promise<void> {
  const uit = (await rpc(wie, 'join_group_with_code', { code })).data as { ok?: boolean };
  expect(uit.ok).toBe(true);
}

interface Week {
  readonly weekdoel: string;
  readonly voltooiing: string;
}

/** Een doel in deze groep met één ingediende week. */
function maakWeek(eigenaar: TestUser, groep: string, titel: string): Week {
  const doel = psql(
    `insert into public.goals (owner_id, title, target_date)
     values ('${eigenaar.id}', '${titel}', current_date + 60) returning id`,
  );
  psql(`${ANTWOORD_NEE} insert into public.goal_group_links (goal_id, group_id) values ('${doel}', '${groep}')`);
  const weekdoel = psql(
    `insert into public.weekly_goals (goal_id, title, cycle_start_date)
     values ('${doel}', 'Week van ${titel}', current_date) returning id`,
  );
  const voltooiing = psql(
    `insert into public.completions (weekly_goal_id, user_id, achieved_level, note, cycle_start_date)
     values ('${weekdoel}', '${eigenaar.id}', 'ceiling', 'gedaan', current_date) returning id`,
  );
  return { weekdoel, voltooiing };
}

/** Goedkeuren langs dezelfde insert als de app, met de eigen JWT. */
async function keurGoed(
  buddy: TestUser,
  week: Week,
  groep: string,
  zin: string | null,
): Promise<{ id: string | null; code: string | undefined }> {
  const { data, error } = await buddy.db
    .from('completion_approvals')
    .insert({
      completion_id: week.voltooiing,
      approver_id: buddy.id,
      subject_id: buddy.id,
      group_id: groep,
      status: 'approved',
      comment: zin,
    })
    .select('id')
    .single();
  return { id: data?.id ?? null, code: error?.code };
}

const stand = (week: Week): string => psql(`select status from public.weekly_goals where id = '${week.weekdoel}'`);

interface Bevestiging {
  weekly_goal_id: string;
  naam: string | null;
  avatar_url: string | null;
  zin: string | null;
  bevestigd_op: string;
}

const bevestigingen = (wie: TestUser, ...weken: Week[]): Promise<Bevestiging[]> =>
  rijen<Bevestiging>(wie, 'bevestigingen_van_mijn_weken', { p_weekly_goal_ids: weken.map((w) => w.weekdoel) });

describe.skipIf(!beschikbaar)('K07 — wie bevestigde mijn week, met een zin terug', () => {
  let a: TestUser; // eigenaar
  let b: TestUser; // keurt
  let c: TestUser; // derde lid
  let groep: { id: string; code: string };

  beforeAll(async () => {
    [a, b, c] = await Promise.all([createTestUser('lus-a'), createTestUser('lus-b'), createTestUser('lus-c')]);
    groep = await maakGroep(a, 'Lusgroep');
    await doeMee(b, groep.code);
    await doeMee(c, groep.code);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'geeft de eigenaar de naam en de zin van wie goedkeurde',
    async () => {
      const week = maakWeek(a, groep.id, 'Met zin');
      expect((await keurGoed(b, week, groep.id, 'Goed bezig')).code).toBeUndefined();
      expect(stand(week)).toBe('approved');

      const uit = await bevestigingen(a, week);
      expect(uit).toHaveLength(1);
      expect(uit[0]).toMatchObject({ weekly_goal_id: week.weekdoel, zin: 'Goed bezig' });
      expect(uit[0]?.naam).toBe(psql(`select display_name from public.profiles where id = '${b.id}'`));
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft een derde lid niets, niet via de RPC en niet via de tabel',
    async () => {
      const week = maakWeek(a, groep.id, 'Van een ander');
      await keurGoed(b, week, groep.id, 'Alleen voor jou');
      expect(await bevestigingen(a, week)).toHaveLength(1);

      expect(await bevestigingen(c, week)).toEqual([]);
      const direct = await c.db.from('completion_approvals').select('comment').eq('completion_id', week.voltooiing);
      expect(direct.error).toBeNull();
      expect(direct.data).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft zonder zin alleen de naamregel',
    async () => {
      const week = maakWeek(a, groep.id, 'Zonder zin');
      await keurGoed(b, week, groep.id, null);

      const uit = await bevestigingen(a, week);
      expect(uit).toHaveLength(1);
      expect(uit[0]?.zin).toBeNull();
      expect(uit[0]?.naam).not.toBeNull();
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft geen naam bij een week die zonder goedkeuringsrij bevestigd is',
    async () => {
      const week = maakWeek(a, groep.id, 'Vanzelf');
      psql(`update public.weekly_goals set status = 'approved' where id = '${week.weekdoel}'`);

      expect(await bevestigingen(a, week)).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft niets meer na een intrekking',
    async () => {
      const week = maakWeek(a, groep.id, 'Ingetrokken');
      const { id } = await keurGoed(b, week, groep.id, 'Toch niet');
      expect(await bevestigingen(a, week)).toHaveLength(1);

      expect((await rpc(b, 'trek_goedkeuring_in', { p_approval_id: id })).data).toMatchObject({ ok: true });
      // Ook als de week om een andere reden `approved` blijft, telt een ingetrokken goedkeuring niet mee.
      psql(`update public.weekly_goals set status = 'approved' where id = '${week.weekdoel}'`);
      expect(await bevestigingen(a, week)).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'verbergt wie ik zelf geblokkeerd heb, en niet wie mij blokkeerde',
    async () => {
      const week = maakWeek(a, groep.id, 'Blokkade');
      await keurGoed(c, week, groep.id, 'Van c');
      expect((await rpc(c, 'blokkeer', { p_user: a.id })).data).toMatchObject({ ok: true });
      expect(await bevestigingen(a, week)).toHaveLength(1);
      psql(`delete from public.user_blocks where blocker_id = '${c.id}'`);

      expect((await rpc(a, 'blokkeer', { p_user: c.id })).data).toMatchObject({ ok: true });
      expect(await bevestigingen(a, week)).toEqual([]);
      psql(`delete from public.user_blocks where blocker_id = '${a.id}'`);
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert 201 codepunten bij goedkeuren en laat 200 met een emojigezin door',
    async () => {
      const week = maakWeek(a, groep.id, 'Grens');
      // 193 letters plus een gezin van 7 codepunten.
      const tweehonderd = `${'x'.repeat(193)}👨‍👩‍👧‍👦`;

      expect((await keurGoed(b, week, groep.id, `${tweehonderd}x`)).code).toBe('23514');
      expect((await keurGoed(b, week, groep.id, tweehonderd)).code).toBeUndefined();
      expect((await bevestigingen(a, week))[0]?.zin).toBe(tweehonderd);
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft in een groep die ooit vindbaar was de naam, maar niet de zin',
    async () => {
      const vindbaar = await maakGroep(a, 'Vindbare lusgroep');
      await doeMee(b, vindbaar.code);
      const week = maakWeek(a, vindbaar.id, 'Vindbaar');
      await keurGoed(b, week, vindbaar.id, 'Een briefje');
      expect((await bevestigingen(a, week))[0]?.zin).toBe('Een briefje');

      // `toestemming_vast()` (0370) zet `ooit_vindbaar` zelf, en zet hem nooit terug.
      psql(`update public.groups set categorie = 'fitness', ontdekbaar = true where id = '${vindbaar.id}'`);
      expect(psql(`select ooit_vindbaar from public.groups where id = '${vindbaar.id}'`)).toBe('t');
      psql(`update public.groups set ontdekbaar = false where id = '${vindbaar.id}'`);

      const uit = await bevestigingen(a, week);
      expect(uit).toHaveLength(1);
      expect(uit[0]?.naam).not.toBeNull();
      expect(uit[0]?.zin).toBeNull();

      // 0443: een nieuwe zin in deze groep wordt niet eens bewaard, ook niet langs het scherm heen.
      const later = maakWeek(a, vindbaar.id, 'Vindbaar later');
      expect((await keurGoed(b, later, vindbaar.id, 'Nog een briefje')).code).toBeUndefined();
      expect(
        psql(
          `select coalesce(comment, 'null') from public.completion_approvals a join public.completions c on c.id = a.completion_id ` +
            `where c.weekly_goal_id = '${later.weekdoel}' and a.status = 'approved'`,
        ),
      ).toBe('null');
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert een zin met een richtingsteken',
    async () => {
      const week = maakWeek(a, groep.id, 'Richting');
      expect((await keurGoed(b, week, groep.id, 'goed\u202Eneztad')).code).toBe('23514');
      expect((await keurGoed(b, week, groep.id, 'goed gedaan')).code).toBeUndefined();
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft niets bij een tweedimensionale lijst, zodat de grens van twintig niet te omzeilen is',
    async () => {
      const week = maakWeek(a, groep.id, 'Twee dimensies');
      await keurGoed(b, week, groep.id, null);
      expect(await bevestigingen(a, week)).toHaveLength(1);

      const uit = await rpc(a, 'bevestigingen_van_mijn_weken', { p_weekly_goal_ids: [[week.weekdoel], [week.weekdoel]] });
      expect(uit.data ?? []).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft anon niets',
    async () => {
      const uit = await anonDb().rpc('bevestigingen_van_mijn_weken' as never, { p_weekly_goal_ids: [] } as never);
      expect(uit.error?.code).toBe('42501');
    },
    TEST_TIMEOUT,
  );
});

describe.skipIf(!beschikbaar)('K07 — een half quorum en een vertrekkende beoordelaar', () => {
  let a: TestUser;
  let b: TestUser;
  let c: TestUser;
  let groep: { id: string; code: string };

  beforeAll(async () => {
    [a, b, c] = await Promise.all([createTestUser('lus-q-a'), createTestUser('lus-q-b'), createTestUser('lus-q-c')]);
    groep = await maakGroep(a, 'Quorumlus');
    await doeMee(b, groep.code);
    await doeMee(c, groep.code);
    const gezet = await a.db.from('groups').update({ approval_rule: 'quorum', approval_quorum: 2 }).eq('id', groep.id);
    expect(gezet.error).toBeNull();
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'zegt niets zolang het quorum niet gehaald is, en daarna beide namen',
    async () => {
      const week = maakWeek(a, groep.id, 'Twee nodig');
      await keurGoed(b, week, groep.id, 'Een');
      expect(stand(week)).toBe('pending');
      expect(await bevestigingen(a, week)).toEqual([]);

      await keurGoed(c, week, groep.id, 'Twee');
      expect(stand(week)).toBe('approved');
      expect((await bevestigingen(a, week)).map((r) => r.zin)).toEqual(['Een', 'Twee']);
    },
    TEST_TIMEOUT,
  );

  it(
    'wist de zin als de beoordelaar zijn account verwijdert, en laat de goedkeuring staan',
    async () => {
      const week = maakWeek(a, groep.id, 'Vertrek');
      await keurGoed(b, week, groep.id, 'Van b, weg ermee');
      await keurGoed(c, week, groep.id, 'Van c, blijft');
      const vraag = maakWeek(a, groep.id, 'Vraag');
      const gevraagd = await b.db.from('completion_approvals').insert({
        completion_id: vraag.voltooiing,
        approver_id: b.id,
        subject_id: b.id,
        group_id: groep.id,
        status: 'more_info',
        comment: 'Wat deed je precies?',
      });
      expect(gevraagd.error).toBeNull();

      expect((await rpc(b, 'verwijder_mijn_account')).data).toMatchObject({ ok: true });

      const over = await bevestigingen(a, week);
      expect(over.map((r) => [r.naam === null, r.zin])).toEqual([
        [true, null],
        [false, 'Van c, blijft'],
      ]);
      expect(
        psql(`select comment from public.completion_approvals where completion_id = '${vraag.voltooiing}'`),
        'een vraag om meer informatie blijft zoals 0031 hem liet',
      ).toBe('Wat deed je precies?');
    },
    TEST_TIMEOUT,
  );
});

interface FeedbackRij {
  id: string;
  tekst: string;
  created_at: string;
}

const stuur = async (wie: TestUser, tekst: string): Promise<unknown> =>
  (await rpc(wie, 'stuur_feedback', { p_tekst: tekst })).data;

const telFeedback = (wie: TestUser): number =>
  Number(psql(`select count(*) from public.feedback where indiener_id = '${wie.id}'`));

const eigenRijen = async (wie: TestUser): Promise<unknown[]> => {
  const uit = await wie.db.from('feedback' as never).select('id, tekst, created_at');
  expect(uit.error).toBeNull();
  return uit.data ?? [];
};

describe.skipIf(!beschikbaar)('K48 — feedback', () => {
  let indiener: TestUser;
  let genoot: TestUser;
  let beheerder: TestUser;
  let vol: TestUser;

  beforeAll(async () => {
    [indiener, genoot, beheerder, vol] = await Promise.all([
      createTestUser('fb-indiener'),
      createTestUser('fb-genoot'),
      createTestUser('fb-beheerder'),
      createTestUser('fb-vol'),
    ]);
    const groep = await maakGroep(indiener, 'Feedbackgroep');
    await doeMee(genoot, groep.code);
    psql(`update public.profiles set platform_beheerder = true where id = '${beheerder.id}'`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'bewaart één rij die alleen de indiener leest',
    async () => {
      expect(await stuur(indiener, '  De knop doet niets.  ')).toEqual({ ok: true });

      expect(await eigenRijen(indiener)).toEqual([expect.objectContaining({ tekst: 'De knop doet niets.' })]);
      expect(await eigenRijen(genoot)).toEqual([]);
      const anon = await anonDb().from('feedback' as never).select('id');
      expect(anon.error?.code).toBe('42501');
      const anonRpc = await anonDb().rpc('stuur_feedback' as never, { p_tekst: 'x' } as never);
      expect(anonRpc.error?.code).toBe('42501');
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft de indiener-kolom niet vrij, ook niet aan de indiener',
    async () => {
      const uit = await indiener.db.from('feedback' as never).select('indiener_id');
      expect(uit.error?.code).toBe('42501');
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert rechtstreeks schrijven, wijzigen en wissen',
    async () => {
      const tabel = () => indiener.db.from('feedback' as never);
      const erin = await tabel().insert({ indiener_id: indiener.id, tekst: 'direct' } as never);
      expect(erin.error?.code).toBe('42501');
      const gewijzigd = await tabel().update({ tekst: 'anders' } as never).eq('tekst' as never, 'De knop doet niets.' as never);
      expect(gewijzigd.error?.code).toBe('42501');
      const gewist = await tabel().delete().eq('tekst' as never, 'De knop doet niets.' as never);
      expect(gewist.error?.code).toBe('42501');
      expect(telFeedback(indiener)).toBe(1);
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert leeg en te lang, en telt die niet mee voor de dag',
    async () => {
      expect(await stuur(genoot, ' \n\t ')).toEqual({ ok: false, reason: 'leeg' });
      expect(await stuur(genoot, 'x'.repeat(2001))).toEqual({ ok: false, reason: 'te_lang' });
      expect(telFeedback(genoot)).toBe(0);
      expect(await stuur(genoot, `${'x'.repeat(1993)}👨‍👩‍👧‍👦`)).toEqual({ ok: true });
      // Een richtingsteken gaat eruit in plaats van een weigering die een dagteller kost.
      expect(await stuur(genoot, 'om\u202Ekeren')).toEqual({ ok: true });
      expect(psql(`select count(*) from public.feedback where indiener_id = '${genoot.id}' and tekst = 'omkeren'`)).toBe('1');
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert de zesde van een dag zonder rij',
    async () => {
      for (let i = 0; i < 5; i += 1) expect(await stuur(vol, `nummer ${i}`)).toEqual({ ok: true });

      expect(await stuur(vol, 'nummer 6')).toEqual({ ok: false, reason: 'limiet' });
      expect(await stuur(vol, 'nummer 7')).toEqual({ ok: false, reason: 'limiet' });
      expect(telFeedback(vol)).toBe(5);
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft de beheerder tekst en datum zonder indiener, met een cursor, en een ander niets',
    async () => {
      const eerste = await rijen<FeedbackRij>(beheerder, 'feedback_voor_beheerder', { p_limit: 2 });
      expect(eerste).toHaveLength(2);
      expect(Object.keys(eerste[0] ?? {}).sort()).toEqual(['created_at', 'id', 'tekst']);

      const laatste = eerste[1] as FeedbackRij;
      const tweede = await rijen<FeedbackRij>(beheerder, 'feedback_voor_beheerder', {
        p_limit: 2,
        p_na_at: laatste.created_at,
        p_na_id: laatste.id,
      });
      expect(tweede).toHaveLength(2);
      expect(tweede.map((r) => r.id)).not.toContain(laatste.id);

      expect(await rijen(indiener, 'feedback_voor_beheerder')).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'neemt de feedback mee als het account weggaat',
    async () => {
      expect(telFeedback(vol)).toBe(5);
      expect((await rpc(vol, 'verwijder_mijn_account')).data).toMatchObject({ ok: true });
      expect(telFeedback(vol)).toBe(0);
    },
    TEST_TIMEOUT,
  );
});

interface Signaal {
  group_id: string;
  leden: { display_name: string; avatar_url: string | null }[];
  laatste_bericht_op: string | null;
  laatste_applaus_op: string | null;
}

describe.skipIf(!beschikbaar)('K35 — signalen op de groepskaart', () => {
  let ik: TestUser;
  let ander: TestUser;
  let buiten: TestUser;
  let groep: { id: string; code: string };
  let stil: { id: string; code: string };
  let week: Week;

  const signalen = (wie: TestUser, ...ids: string[]): Promise<Signaal[]> =>
    rijen<Signaal>(wie, 'groepskaart_signalen', { p_group_ids: ids });
  const mijn = async (): Promise<Signaal> => (await signalen(ik, groep.id))[0] as Signaal;

  async function zeg(wie: TestUser, tekst: string): Promise<void> {
    const uit = await wie.db.from('chat_messages').insert({ group_id: groep.id, sender_id: wie.id, body: tekst });
    expect(uit.error).toBeNull();
  }

  beforeAll(async () => {
    [ik, ander, buiten] = await Promise.all([
      createTestUser('kaart-ik'),
      createTestUser('kaart-ander'),
      createTestUser('kaart-buiten'),
    ]);
    groep = await maakGroep(ik, 'Kaartgroep');
    await doeMee(ander, groep.code);
    stil = await maakGroep(ik, 'Stille groep');
    week = maakWeek(ik, groep.id, 'Applausweek');
    await keurGoed(ander, week, groep.id, null);
    // Alleen wat de toetsen zelf zeggen telt; de systeemberichten van de opbouw gaan eruit.
    psql(`delete from public.chat_messages where group_id in ('${groep.id}', '${stil.id}')`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'geeft in één aanroep de gezichten per groep, op volgorde van binnenkomst',
    async () => {
      const uit = await signalen(ik, groep.id, stil.id);
      expect(uit.map((s) => s.group_id).sort()).toEqual([groep.id, stil.id].sort());
      const vol = uit.find((s) => s.group_id === groep.id) as Signaal;
      expect(vol.leden).toHaveLength(2);
      expect(Object.keys(vol.leden[0] ?? {}).sort()).toEqual(['avatar_url', 'display_name']);
      expect(vol.leden[0]?.display_name).toBe(psql(`select display_name from public.profiles where id = '${ik.id}'`));
      expect(vol.laatste_bericht_op).toBeNull();
      expect(vol.laatste_applaus_op).toBeNull();
    },
    TEST_TIMEOUT,
  );

  it(
    'telt mijn eigen bericht niet als nieuw, dat van een ander en een systeembericht wel',
    async () => {
      await zeg(ik, 'van mij');
      expect((await mijn()).laatste_bericht_op).toBeNull();

      await zeg(ander, 'van een ander');
      const vanAnder = (await mijn()).laatste_bericht_op;
      expect(vanAnder).not.toBeNull();

      psql(
        `insert into public.chat_messages (group_id, type, system_event, subject_id, body)
         values ('${groep.id}', 'system', 'member_joined', '${ander.id}', 'lid erbij')`,
      );
      expect(Date.parse((await mijn()).laatste_bericht_op as string)).toBeGreaterThan(Date.parse(vanAnder as string));
    },
    TEST_TIMEOUT,
  );

  it(
    'meldt applaus voor mij, niet aan de gever, en niet van wie ik blokkeerde',
    async () => {
      const gegeven = await rpc(ander, 'geef_applaus', {
        p_completion_id: week.voltooiing,
        p_group_id: groep.id,
        p_soort: 'applaus',
      });
      expect(gegeven.data).toMatchObject({ ok: true });
      expect((await mijn()).laatste_applaus_op).not.toBeNull();
      expect((await signalen(ander, groep.id))[0]?.laatste_applaus_op).toBeNull();

      expect((await rpc(ik, 'blokkeer', { p_user: ander.id })).data).toMatchObject({ ok: true });
      expect((await mijn()).laatste_applaus_op).toBeNull();
      psql(`delete from public.user_blocks where blocker_id = '${ik.id}'`);
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft een niet-lid, een vertrokken lid en anon niets',
    async () => {
      expect(await signalen(buiten, groep.id, stil.id)).toEqual([]);
      const anon = await anonDb().rpc('groepskaart_signalen' as never, { p_group_ids: [groep.id] } as never);
      expect(anon.error?.code).toBe('42501');

      expect(await signalen(ander, groep.id)).toHaveLength(1);
      const weg = await adminDb().from('group_members').update({ status: 'inactive' }).eq('group_id', groep.id).eq('user_id', ander.id);
      expect(weg.error).toBeNull();
      expect(await signalen(ander, groep.id)).toEqual([]);
      expect((await mijn()).leden).toHaveLength(1);
    },
    TEST_TIMEOUT,
  );

  it(
    'slaat een gearchiveerde groep over',
    async () => {
      expect(await signalen(ik, stil.id)).toHaveLength(1);
      psql(`update public.groups set status = 'archived' where id = '${stil.id}'`);
      expect(await signalen(ik, stil.id)).toEqual([]);
    },
    TEST_TIMEOUT,
  );
});
