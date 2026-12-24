import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  leesFotos,
  leesSpelden,
  schrijfFoto,
  schrijfSpeld,
  wisFoto,
  wisSpeld,
} from '../../src/modules/todos/fotovelden';
import {
  leesTaken,
  schrijfAfhandeldatum,
  schrijfDeling,
  schrijfOmschrijving,
  type Schrijfuitkomst,
} from '../../src/modules/todos/taakvelden';

import {
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De foto en de plek van een speld zijn alleen van de eigenaar — QS8-901, migratie 0386.
 *
 * ⚠️ **Dit bestand speelt de verzoeken van de datalaag zelf af** (`src/modules/todos/fotovelden.ts`), onder een echte
 *    JWT. De storage-policies lopen via `psql` met dezelfde rol en claims: de lokale stack heeft geen Storage-API.
 *
 * IJKING — met de hand gebroken op 23-12-2026; per mutatie wat er rood werd:
 *   select op `todo_fotos` open                      → groepsgenoot, vreemde
 *   select op de emmer open                          → groepsgenoot, vreemde, niemand maakt of wijzigt
 *   `todo_details` leesbaar bij een gedeelde taak    → groepsgenoot
 *   de bestandstoets uit de insert-policy            → een rij zonder bestand
 *   de foreign key zonder `user_id`                  → niemand prikt op de foto van een ander
 *   de CHECK op het pad losser                       → een pad buiten de eigen map
 *   de insert-policy van de emmer losser             → alleen in de eigen map
 *   de dagrem uit · het plafond op 11                → de tiende upload · de tiende bewaarde foto
 *   de CHECK op bereik uit · op een hele speld uit   → een plek buiten de foto · een halve speld
 *   het moment altijd nieuw · schrijfbaar            → een verzette speld · het moment van prikken
 *   de trigger ruimt niet op bij null                → bijna alles: een foto met een speld is niet te wissen
 *   `verlopen_todofotos`: geen dag wachten · geen rijtoets · half account · elke emmer
 *                                                    → bestand zonder rij · bewaarde foto · half account · andere emmer
 *   de eigenaartoets uit een van beide telfuncties    → een ander merkt niet dat je aan je grens zit
 *   statistiek op `todo_fotos` · op `foto_id`        → de schatting van de planner (elk apart)
 *   `verlopen_todofotos` uitvoerbaar · emmer publiek → alleen de server · prive
 *
 * ⚠️ Drie mutaties bleven groen, en dat hoort: de eigenaartoets in de insert-policy (de emmer verbergt het bestand van
 *    een ander al, en de CHECK op het pad ook) en de twee delete-policies op `true` (een delete met een `where` gaat ook
 *    door de select-policy). Het zijn dubbele grendels.
 */

const TIJD = 240_000;
const PLEK = { x: 0.25, y: 0.75 };

let alice: TestUser;
let bob: TestUser;
let vreemde: TestUser;
let samen: string;

function los(wie: TestUser): SupabaseClient {
  return wie.db as unknown as SupabaseClient;
}

function code(uit: Schrijfuitkomst): string {
  if (uit.ok) return 'ok';
  return uit.fout === null ? 'nul rijen' : (uit.fout.code ?? 'zonder code');
}

async function rpc(wie: TestUser, naam: string, invoer: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await los(wie).rpc(naam, invoer);
  if (error) throw new Error(`${naam}: ${error.message}`);
  if ((data as { ok?: boolean } | null)?.ok !== true) throw new Error(`${naam}: ${JSON.stringify(data)}`);
  return data;
}

let teller = 0;
function nieuwPad(wie: TestUser): string {
  teller += 1;
  return `${wie.id}/proef-${teller}.jpg`;
}

/** Zet het bestand neer langs de Storage-API heen; de policies hebben hun eigen blok hieronder. */
function zetBestand(pad: string): void {
  psql(`insert into storage.objects (bucket_id, name) values ('todofotos', '${pad}')`);
}

/** Een foto zoals de app hem maakt. */
async function foto(wie: TestUser): Promise<{ readonly id: string; readonly pad: string }> {
  const pad = nieuwPad(wie);
  zetBestand(pad);
  const { data, error } = await schrijfFoto(los(wie), wie.id, pad);
  if (error || data === null) throw new Error(`foto: ${error?.message}`);
  return data;
}

async function taak(wie: TestUser, groep: string | null = null): Promise<string> {
  const { data, error } = await wie.db
    .from('todo_items')
    .insert({ user_id: wie.id, body: 'ZZ actiepunt' })
    .select('id')
    .single();
  if (error) throw new Error(`taak: ${error.message}`);
  if (groep !== null) await rpc(wie, 'zet_taakzichtbaarheid', { p_taak: data.id, p_group_id: groep });
  return data.id;
}

async function geprikt(wie: TestUser, groep: string | null = null) {
  const f = await foto(wie);
  const taakId = await taak(wie, groep);
  expect(code(await schrijfSpeld(los(wie), { taakId, userId: wie.id }, { fotoId: f.id, ...PLEK }))).toBe('ok');
  return { ...f, taakId };
}

/** De speld in de database zelf, langs de RLS heen. */
function speld(taakId: string): string {
  return psql(
    `select concat_ws('|', coalesce(foto_id::text, '-'), coalesce(speld_x::text, '-'), coalesce(speld_y::text, '-'),
                      case when geprikt_op is null then '-' else 'moment' end)
       from public.todo_details where todo_id = '${taakId}'`,
  ).trim();
}

/** Voert sql uit als deze gebruiker en draait hem terug; geeft de uitkomst of de foutcode. */
function als(wie: TestUser, sql: string): string {
  try {
    const uit = psql(`begin;
      set local storage.allow_delete_query = 'true';
      set local role authenticated;
      set local request.jwt.claims = '{"sub":"${wie.id}","role":"authenticated"}';
      ${sql}
      rollback;`);
    const regels = uit.split('\n').map((r) => r.trim());
    return regels.filter((r) => r !== '' && !/^(BEGIN|SET|ROLLBACK)$/.test(r)).at(-1) ?? 'ok';
  } catch (fout) {
    const tekst = fout instanceof Error ? fout.message : String(fout);
    return /violates row-level security policy/.test(tekst) ? '42501' : tekst;
  }
}

const zet = (naam: string) => `insert into storage.objects (bucket_id, name) values ('todofotos', '${naam}') returning 'gezet';`;

const STACK = stackBeschikbaarOfFaal(
  "select count(*) from pg_class where oid = to_regclass('public.todo_fotos')",
  import.meta.url,
);

describe.skipIf(!rlsTestsConfigured || !STACK)('een foto in To-do met spelden', () => {
  beforeAll(async () => {
    [alice, bob, vreemde] = await Promise.all([
      createTestUser('todofoto-alice'),
      createTestUser('todofoto-bob'),
      createTestUser('todofoto-vreemde'),
    ]);
    const data = (await rpc(alice, 'create_group', { group_name: 'Samen' })) as {
      group: { id: string; invite_code: string };
    };
    samen = data.group.id;
    registreerGroep(samen);
    await rpc(bob, 'join_group_with_code', { code: data.group.invite_code });
  }, TIJD);

  // Elke test begint zonder foto's en met een lege dagteller; anders raakt een latere test het plafond van een eerdere.
  function leeg(): void {
    psql(`begin; set local storage.allow_delete_query = 'true';
          delete from public.todo_fotos where user_id in ('${alice.id}', '${bob.id}', '${vreemde.id}');
          delete from storage.objects where bucket_id = 'todofotos';
          delete from public.dagtellers where domein = 'todofotos' and sleutel in ('${alice.id}', '${bob.id}', '${vreemde.id}'); commit;`);
  }
  beforeEach(leeg);

  afterAll(async () => {
    leeg();
    await removeTestUsers();
  }, TIJD);

  describe('wie wat leest', () => {
    it('de eigenaar leest zijn foto, zijn spelden en het teken in de lijst', async () => {
      const p = await geprikt(alice);
      const fotos = await leesFotos(los(alice), alice.id);
      expect(fotos.data).toContainEqual({ id: p.id, pad: p.pad });

      const spelden = await leesSpelden(los(alice), p.id);
      expect(spelden.error).toBeNull();
      expect(spelden.data).toEqual([
        { todo_id: p.taakId, speld_x: 0.25, speld_y: 0.75, todo_items: { body: 'ZZ actiepunt', done_at: null } },
      ]);

      const lijst = await leesTaken(los(alice), alice.id, { van: 0, tot: 99 });
      const rij = (lijst.data ?? []).find((t) => t.id === p.taakId);
      expect(rij?.todo_details?.foto_id).toBe(p.id);
    });

    it('een groepsgenoot van een volledig gedeelde taak leest alleen de taak', async () => {
      const p = await geprikt(alice, samen);
      const sleutel = { taakId: p.taakId, userId: alice.id };
      expect(code(await schrijfAfhandeldatum(los(alice), sleutel, '2027-01-15'))).toBe('ok');
      expect(code(await schrijfOmschrijving(los(alice), sleutel, 'ZZ omschrijving', null))).toBe('ok');
      expect(code(await schrijfDeling(los(alice), p.taakId, samen))).toBe('ok');

      const db = los(bob);
      const items = await db.from('todo_items').select('id').eq('id', p.taakId);
      const oms = await db.from('todo_omschrijvingen').select('tekst').eq('todo_id', p.taakId);
      // MUST-ALLOW: de taak en de omschrijving zijn echt gedeeld.
      expect([items.data?.length, oms.data?.length]).toEqual([1, 1]);

      const fotos = await db.from('todo_fotos').select('*');
      const opPad = await db.from('todo_fotos').select('id').eq('pad', p.pad);
      const plek = await db.from('todo_details').select('foto_id, speld_x, speld_y').eq('todo_id', p.taakId);
      const ingebed = await db.from('todo_items').select('id, todo_details(foto_id)').eq('id', p.taakId);
      expect([fotos.data, opPad.data, plek.data]).toEqual([[], [], []]);
      expect(ingebed.data).toEqual([{ id: p.taakId, todo_details: null }]);
      expect(als(bob, `select count(*) from storage.objects where bucket_id = 'todofotos';`)).toBe('0');
      expect(als(alice, `select count(*) from storage.objects where name = '${p.pad}';`)).toBe('1');
    });

    it('een vreemde leest niets, en zonder inloggen ook niet', async () => {
      const p = await geprikt(alice, samen);
      const db = los(vreemde);
      expect((await db.from('todo_fotos').select('*')).data).toEqual([]);
      expect((await db.from('todo_details').select('*').eq('todo_id', p.taakId)).data).toEqual([]);
      expect(als(vreemde, `select count(*) from storage.objects where bucket_id = 'todofotos';`)).toBe('0');
      const anon = psql(`select has_table_privilege('anon', 'public.todo_fotos', 'select')::text`);
      expect(anon.trim()).toBe('false');
    });
  });

  describe('wie wat schrijft', () => {
    it('niemand prikt op de foto van een ander', async () => {
      const p = await geprikt(alice);
      const taakId = await taak(bob);
      const uit = await schrijfSpeld(los(bob), { taakId, userId: bob.id }, { fotoId: p.id, ...PLEK });
      // Dezelfde code als bij een foto die niet bestaat: het verschil zou verklappen dat hij er is.
      const niets = '00000000-0000-4000-8000-000000000000';
      const leeg = await schrijfSpeld(los(bob), { taakId, userId: bob.id }, { fotoId: niets, ...PLEK });
      expect([code(uit), code(leeg)]).toEqual(['23503', '23503']);
    });

    it('niemand maakt, wijzigt of wist een foto van een ander', async () => {
      const p = await geprikt(alice);
      const pad = nieuwPad(alice);
      zetBestand(pad);
      expect((await schrijfFoto(los(bob), alice.id, pad)).error?.code).toBe('42501');
      expect((await schrijfFoto(los(bob), bob.id, pad)).error?.code).toBe('42501');
      expect(code(await wisFoto(los(bob), p.id))).toBe('nul rijen');
      expect(code(await wisSpeld(los(bob), p.taakId))).toBe('nul rijen');
      const wijzig = await los(alice).from('todo_fotos').update({ pad }).eq('id', p.id);
      expect(wijzig.error?.code).toBe('42501');
      expect(speld(p.taakId)).toBe(`${p.id}|0.25000|0.75000|moment`);
    });

    it('een rij zonder bestand kan niet', async () => {
      expect((await schrijfFoto(los(alice), alice.id, nieuwPad(alice))).error?.code).toBe('42501');
    });

    it('een pad buiten de eigen map of met een ander soort bestand kan niet', () => {
      const poging = (pad: string) => {
        try {
          psql(`begin; insert into public.todo_fotos (user_id, pad) values ('${alice.id}', '${pad}'); rollback;`);
          return 'ok';
        } catch (fout) {
          return /todo_fotos_eigen_pad/.test(String(fout)) ? 'eigen_pad' : String(fout);
        }
      };
      const paden = [`${bob.id}/a.jpg`, `${alice.id}/a.svg`, `${alice.id}/b/a.jpg`, 'https://kwaad.example/a.jpg'];
      expect(paden.map(poging)).toEqual(paden.map(() => 'eigen_pad'));
      expect(poging(`${alice.id}/a.jpg`)).toBe('ok');
    });

    it('het moment van prikken is niet door een client te zetten', async () => {
      const p = await geprikt(alice);
      const uit = await los(alice)
        .from('todo_details')
        .update({ geprikt_op: '2020-01-01T00:00:00Z' })
        .eq('todo_id', p.taakId);
      expect(uit.error?.code).toBe('42501');
    });
  });

  describe('het bestand in de emmer', () => {
    it('is prive, hoogstens 1 MB en geen SVG', () => {
      expect(
        psql(`select public::text || '|' || file_size_limit || '|' || array_to_string(allowed_mime_types, ',')
                from storage.buckets where id = 'todofotos'`).trim(),
      ).toBe('false|1048576|image/jpeg,image/png,image/webp');
    });

    it('alleen in de eigen map, een map diep, en alleen als beeld', () => {
      expect(als(alice, zet(`${alice.id}/goed.jpg`))).toBe('gezet');
      const fout = [`${bob.id}/x.jpg`, `${alice.id}/diep/x.jpg`, 'x.jpg', `${alice.id}/x.svg`, `${alice.id}/a b.jpg`];
      expect(fout.map((naam) => als(alice, zet(naam)))).toEqual(fout.map(() => '42501'));
    });

    it('een ander wist of overschrijft het niet, de eigenaar wist het wel', async () => {
      const p = await foto(alice);
      const wis = `with weg as (delete from storage.objects where name = '${p.pad}' returning 1) select count(*) from weg;`;
      const hernoem = `with om as (update storage.objects set name = name where name = '${p.pad}' returning 1)
                       select count(*) from om;`;
      expect([als(bob, wis), als(alice, hernoem), als(alice, wis)]).toEqual(['0', '0', '1']);
    });
  });

  describe('de grenzen', () => {
    it('de tiende upload op een dag mag en de elfde niet', () => {
      const uit = Array.from({ length: 11 }, () => {
        try {
          zetBestand(nieuwPad(vreemde));
          return 'ok';
        } catch (fout) {
          // De tekst waar `bewaarTodofoto()` de melding op kiest.
          return /Te veel foto/.test(String(fout)) ? 'rem' : String(fout);
        }
      });
      expect([uit[9], uit[10]]).toEqual(['ok', 'rem']);
    });

    it('de tiende bewaarde foto mag en de elfde niet', async () => {
      const wie = await createTestUser('todofoto-vol');
      for (let i = 0; i < 10; i += 1) await foto(wie);
      // ⚠️ De dagteller eerst leeg: anders weigert de upload al, en zegt deze test niets over het plafond.
      psql(`delete from public.dagtellers where domein = 'todofotos' and sleutel = '${wie.id}'`);
      await expect(foto(wie)).rejects.toThrow(/plafond 10/);
    }, TIJD);

    it('een ander merkt niet dat je aan je grens zit', async () => {
      const wie = await createTestUser('todofoto-orakel');
      for (let i = 0; i < 10; i += 1) await foto(wie);
      const pad = nieuwPad(wie);
      // De trigger draait voor de policy: telt hij ook hier, dan is de code 23514 in plaats van 42501.
      expect((await schrijfFoto(los(bob), wie.id, pad)).error?.code).toBe('42501');
      expect(als(bob, `insert into storage.objects (bucket_id, name) values ('todofotos', '${pad}');`)).toBe('42501');
      // En voor jezelf gelden ze nog, ook onder je eigen token.
      expect((await schrijfFoto(los(wie), wie.id, pad)).error?.code).toBe('23514');
      expect(als(wie, `insert into storage.objects (bucket_id, name) values ('todofotos', '${pad}');`)).toMatch(/Te veel foto/);
    }, TIJD);

    it('de schatting van de planner zegt een ander niet hoeveel foto\'s of spelden je hebt', async () => {
      const wie = await createTestUser('todofoto-schatting');
      const f = await foto(wie);
      for (let i = 1; i < 10; i += 1) await foto(wie);
      const gezet = await schrijfSpeld(los(wie), { taakId: await taak(wie), userId: wie.id }, { fotoId: f.id, ...PLEK });
      expect(code(gezet)).toBe('ok');
      psql('analyze public.todo_fotos; analyze public.todo_details;');
      const schatting = async (tabel: string, kolom: string, waarde: string) => {
        const uit = await los(bob).from(tabel).select('*', { count: 'planned', head: true }).eq(kolom, waarde);
        expect(uit.error).toBeNull();
        return uit.count;
      };
      const niets = '00000000-0000-4000-8000-000000000000';
      expect(await schatting('todo_fotos', 'user_id', wie.id)).toBe(await schatting('todo_fotos', 'user_id', niets));
      // Voor de spelden verbergt de policy het verschil bij weinig rijen; daarom hier de oorzaak zelf.
      const kolommen = `select count(*) from pg_statistic
        where starelid in ('public.todo_fotos'::regclass, 'public.todo_details'::regclass)`;
      expect(psql(kolommen).trim()).toBe('0');
    }, TIJD);

    it('een plek buiten de foto kan niet, de randen wel', async () => {
      const p = await geprikt(alice);
      const sleutel = { taakId: p.taakId, userId: alice.id };
      const zetOp = async (x: number, y: number) =>
        code(await schrijfSpeld(los(alice), sleutel, { fotoId: p.id, x, y }));
      expect([await zetOp(1.01, 0.5), await zetOp(0.5, -0.01), await zetOp(0, 1)]).toEqual(['23514', '23514', 'ok']);
    });

    it('een halve speld kan niet', async () => {
      const f = await foto(alice);
      const taakId = await taak(alice);
      const uit = await los(alice)
        .from('todo_details')
        .insert({ todo_id: taakId, user_id: alice.id, foto_id: f.id, speld_x: 0.5 });
      expect(uit.error?.code).toBe('23514');
    });
  });

  describe('verzetten en weghalen', () => {
    it('een verzette speld houdt zijn nummer, een nieuwe komt achteraan', async () => {
      const p = await geprikt(alice);
      const tweede = await taak(alice);
      const prik = (taakId: string, x: number) =>
        schrijfSpeld(los(alice), { taakId, userId: alice.id }, { fotoId: p.id, x, y: 0.5 });
      expect(code(await prik(tweede, 0.1))).toBe('ok');
      expect(code(await prik(p.taakId, 0.9))).toBe('ok');
      const { data } = await leesSpelden(los(alice), p.id);
      expect(data?.map((s) => [s.todo_id, s.speld_x])).toEqual([[p.taakId, 0.9], [tweede, 0.1]]);
    });

    it('de speld weg laat de taak en zijn datum staan', async () => {
      const p = await geprikt(alice);
      expect(code(await schrijfAfhandeldatum(los(alice), { taakId: p.taakId, userId: alice.id }, '2027-01-15'))).toBe('ok');
      expect(code(await wisSpeld(los(alice), p.taakId))).toBe('ok');
      expect(speld(p.taakId)).toBe('-|-|-|-');
      expect(psql(`select afhandeldatum from public.todo_details where todo_id = '${p.taakId}'`).trim()).toBe('2027-01-15');
    });

    it('de foto weg laat de taak staan en haalt de hele speld weg', async () => {
      const p = await geprikt(alice);
      expect(code(await wisFoto(los(alice), p.id))).toBe('ok');
      expect(speld(p.taakId)).toBe('-|-|-|-');
      expect(psql(`select count(*) from public.todo_items where id = '${p.taakId}'`).trim()).toBe('1');
    });
  });

  describe('opruimen', () => {
    /** Wat de pas over dit pad zegt na deze stappen; alles wordt teruggedraaid. */
    function reden(pad: string, stappen = ''): string {
      const uit = psql(`begin; set local storage.allow_delete_query = 'false'; ${stappen}
        select 'uit:' || coalesce((select w.reden from verlopen_todofotos(500) w where w.pad = '${pad}'), 'blijft');
        rollback;`);
      return /uit:(\w+)/.exec(uit)?.[1] ?? uit;
    }
    const oud = (pad: string) =>
      `update storage.objects set created_at = now() - interval '2 days' where name = '${pad}';`;

    it('een bewaarde foto blijft, hoe oud ook', async () => {
      const p = await geprikt(alice);
      expect(reden(p.pad, oud(p.pad))).toBe('blijft');
    });

    it('een account opzeggen lukt, en daarna gaat het bestand weg', async () => {
      const p = await geprikt(alice);
      expect(reden(p.pad, `delete from auth.users where id = '${alice.id}';`)).toBe('wees');
      const over = psql(`begin; delete from auth.users where id = '${alice.id}';
        select 'uit:' || count(*) from public.todo_fotos where user_id = '${alice.id}'; rollback;`);
      expect(over).toContain('uit:0');
    });

    it('een bestand zonder rij blijft een dag en gaat dan weg', () => {
      const pad = nieuwPad(alice);
      zetBestand(pad);
      expect([reden(pad), reden(pad, oud(pad))]).toEqual(['blijft', 'los']);
    });

    it('een account dat half bestaat, verliest niets', async () => {
      const p = await geprikt(alice);
      expect(reden(p.pad, `delete from public.profiles where id = '${alice.id}';`)).toBe('blijft');
    });

    it('een vreemd pad en een andere emmer blijven met rust', () => {
      const pad = 'geen-uuid/foto.jpg';
      const ander = '00000000-0000-4000-8000-000000000000/x.jpg';
      const zetIn = (emmer: string, naam: string) =>
        `insert into storage.objects (bucket_id, name) values ('${emmer}', '${naam}');`;
      expect(reden(pad, zetIn('todofotos', pad) + oud(pad))).toBe('blijft');
      expect(reden(ander, zetIn('bewijsfotos', ander) + oud(ander))).toBe('blijft');
      // Batch M: sinds 0407 (QS8-988) weigert de dagteller een upload op naam van een account dat er niet is. Een wees is
      //    dus een foto van vóór de verwijdering: zonder triggers erin gezet, en die toestand toetst dit.
      const alsWees = (naam: string) =>
        `set local session_replication_role = replica; ${zetIn('todofotos', naam)} set local session_replication_role = origin;`;
      expect(reden(ander, alsWees(ander))).toBe('wees');
    });

    it('alleen de server roept de pas aan', () => {
      const f = 'public.verlopen_todofotos(integer)';
      const uit = psql(`select concat_ws(',', ${['anon', 'authenticated', 'service_role']
        .map((rol) => `has_function_privilege('${rol}', '${f}', 'execute')`)
        .join(', ')})`);
      expect(uit.trim()).toBe('f,f,t');
    });
  });
});
