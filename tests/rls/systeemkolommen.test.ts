import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings; TypeScript leest de JSDoc ernaast.
import { CENSUS } from '../../scripts/groepskolommen-controle.mjs';

import { createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een groepsgenoot leest geen systeemkolommen — QS8-1014, migratie 0367.
 *
 * ⚠️⚠️ `xmax` draagt ook het slot dat een insert in een ándere tabel zet, via de foreign key. Zo verraadt een
 *    leesbare rij wat er in een onleesbare gebeurt: een melding, een demping, een afvinking. RLS houdt dat niet
 *    tegen, want de rij zelf mag gelezen worden. Alleen een leesrecht per kolom doet dat.
 *
 * `groepskolommen:controle` bewaakt de grants. Dit bestand bewaakt de belofte, met een echt JWT.
 */

const TIJD = 60_000;
const beschikbaar =
  stackBeschikbaarOfFaal(
    "select count(*) from pg_class where relname = 'todo_items' and relkind = 'r'",
    import.meta.url,
  ) && rlsTestsConfigured;

/** Zonder de gegenereerde types: die kennen `xmin` niet, en dat is het punt niet. */
interface Uitslag {
  data: Record<string, unknown>[] | null;
  error: { code: string } | null;
}
interface Vraag extends PromiseLike<Uitslag> {
  eq(kolom: string, waarde: string): Vraag;
  limit(n: number): Vraag;
}
interface LosDb {
  from(tabel: string): { select(k: string): Vraag; insert(rij: object): { select(k: string): Vraag } };
  rpc(naam: string, args: object): PromiseLike<{ data: { ok?: boolean } | null; error: unknown }>;
}
const los = (wie: TestUser) => wie.db as unknown as LosDb;

const VIEWS = ['goal_dashboard', 'group_visible_streaks'];
const TABELLEN = Object.entries(CENSUS)
  .filter(([naam, t]) => t.groepszichtbaar && !VIEWS.includes(naam))
  .map(([naam, t]) => ({ naam, eerste: String(t.kolommen).split(',')[0] ?? '' }));

let bob: TestUser;
let carol: TestUser;
let groep: string;
let bericht: string;

const slot = (tabel: string, voorwaarde: string) => psql(`select xmax from ${tabel} where ${voorwaarde}`).trim();

describe.skipIf(!beschikbaar)('een groepsgenoot leest geen systeemkolommen', () => {
  beforeAll(async () => {
    [bob, carol] = await Promise.all([createTestUser('systeem-bob'), createTestUser('systeem-carol')]);
    const gemaakt = await bob.db.rpc('create_group', { group_name: 'Systeemkolommen' });
    const g = (gemaakt.data as { group?: { id: string; invite_code: string } } | null)?.group;
    if (!g) throw new Error(`groep: ${JSON.stringify(gemaakt)}`);
    groep = g.id;
    registreerGroep(groep);
    const mee = await los(carol).rpc('join_group_with_code', { code: g.invite_code });
    if (mee.data?.ok !== true) throw new Error('meedoen mislukte');
    const m = await los(bob).from('chat_messages').insert({ group_id: groep, sender_id: bob.id, body: 'hoi' }).select('id');
    bericht = String(m.data?.[0]?.id ?? '');
    if (bericht === '') throw new Error(`bericht: ${JSON.stringify(m)}`);
  }, 180_000);

  afterAll(removeTestUsers, 180_000);

  it('de lijst tabellen is niet leeg', () => {
    expect(TABELLEN.length).toBeGreaterThanOrEqual(25);
  });

  it.each(TABELLEN)('$naam weigert xmin, xmax en ctid, en geeft gewone kolommen wel', async ({ naam, eerste }) => {
    for (const kolom of ['xmin', 'xmax', 'ctid']) {
      expect((await los(bob).from(naam).select(kolom).limit(1)).error?.code, `${naam}.${kolom}`).toBe('42501');
    }
    expect((await los(bob).from(naam).select(eerste).limit(1)).error, `MUST-ALLOW ${naam}`).toBeNull();
  }, TIJD);

  it('wie gemeld wordt, ziet dat langs geen enkele weg aan zijn eigen bericht', async () => {
    const voor = slot('chat_messages', `id = '${bericht}'`);
    const melding = await los(carol).rpc('meld', { p_group_id: groep, p_message_id: bericht, p_reden: 'other' });
    expect(melding.data?.ok).toBe(true);
    // Zonder deze regel bewijst de rest niets: het spoor staat er echt, alleen niet voor Bob.
    const na = slot('chat_messages', `id = '${bericht}'`);
    expect(na, 'de melding zet een slot op het bericht').not.toBe(voor);

    // Sorteren op `xmax` staat er niet bij: `xid` heeft geen volgorde, dus dat faalt altijd (42883).
    const chat = () => los(bob).from('chat_messages');
    const wegen: Record<string, PromiseLike<Uitslag>> = {
      kolom: chat().select('id,xmax').eq('id', bericht),
      filter: chat().select('id').eq('xmax', na),
      ingebed: los(bob).from('groups').select('id,chat_messages(xmax)').eq('id', groep),
      teruggave: chat().insert({ group_id: groep, sender_id: bob.id, body: 'x' }).select('xmin'),
    };
    for (const [weg, vraag] of Object.entries(wegen)) expect((await vraag).error?.code, weg).toBe('42501');

    const alles = await chat().select('*').eq('id', bericht);
    expect(alles.data?.length, 'MUST-ALLOW: select=* werkt nog').toBe(1);
    expect(Object.keys(alles.data?.[0] ?? {})).not.toContain('xmax');
  }, TIJD);

  it('wie de groep dempt, laat dat niet zien op zijn lidmaatschap', async () => {
    const waar = `group_id = '${groep}' and user_id = '${carol.id}'`;
    const voor = slot('group_members', waar);
    const demp = await los(carol).from('groep_demping').insert({ user_id: carol.id, group_id: groep }).select('group_id');
    expect(demp.error).toBeNull();
    expect(slot('group_members', waar), 'de demping zet een slot op het lidmaatschap').not.toBe(voor);

    const gezien = await los(bob).from('group_members').select('user_id,xmax').eq('user_id', carol.id);
    expect(gezien.error?.code).toBe('42501');
  }, TIJD);
});
