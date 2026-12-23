import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  adminDb,
  createTestUser,
  koppelDoel,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';

/**
 * Het antwoord op de gevoeligheidsvraag is van de eigenaar alleen — migratie 0367, QS8-955.
 *
 * ⚠️ De belofte: "alleen jij ziet je antwoord". Een groepsgenoot die het doel wél ziet, is de toets die telt; een
 *    vreemde die niets ziet bewijst weinig.
 */

const TIMEOUT = 180_000;

describe.skipIf(!rlsTestsConfigured)('het antwoord op de gevoeligheidsvraag (0367)', () => {
  let eigenaar: TestUser;
  let genoot: TestUser;
  let groepId: string;
  let doel: string;

  const tabel = (wie: TestUser) => wie.db.from('doel_gevoeligheid');
  const rijenVan = async (wie: TestUser) => {
    const { data, error } = await tabel(wie).select('gevoelig').eq('goal_id', doel);
    expect(error).toBeNull();
    return data as unknown as { gevoelig: boolean }[];
  };

  beforeAll(async () => {
    eigenaar = await createTestUser('gevoelig-eigenaar');
    genoot = await createTestUser('gevoelig-genoot');
    const gemaakt = await eigenaar.db.rpc('create_group', { group_name: 'gevoelig' });
    const groep = (gemaakt.data as unknown as { group: { id: string; invite_code: string } }).group;
    registreerGroep(groep.id);
    groepId = groep.id;
    await genoot.db.rpc('join_group_with_code', { code: groep.invite_code });
    const { data } = await eigenaar.db
      .from('goals')
      .insert({ owner_id: eigenaar.id, title: 'stoppen', category: 'other', target_date: '2099-01-01' })
      .select('id')
      .single();
    doel = data!.id;
    await koppelDoel(eigenaar.db, { goal_id: doel, group_id: groep.id });
    // `koppelDoel()` antwoordt "nee"; deze tests beginnen bij een gekoppeld doel van vóór de vraag.
    await adminDb().from('doel_gevoeligheid' as never).delete().eq('goal_id', doel);
  }, TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, TIMEOUT);

  it('laat een ander er niet als eerste een antwoord op zetten', async () => {
    const { error } = await tabel(genoot).insert({ goal_id: doel, antwoord: 'nee' } as never);
    expect(error?.code).toBe('42501');
    expect(await rijenVan(eigenaar)).toEqual([]);
  });

  it('laat de eigenaar antwoorden en het antwoord wijzigen', async () => {
    const eerste = await tabel(eigenaar).upsert({ goal_id: doel, antwoord: 'nee' } as never, { onConflict: 'goal_id' });
    expect(eerste.error).toBeNull();
    const tweede = await tabel(eigenaar).upsert({ goal_id: doel, antwoord: 'ja' } as never, { onConflict: 'goal_id' });
    expect(tweede.error).toBeNull();
    expect(await rijenVan(eigenaar)).toEqual([{ gevoelig: true }]);
    // Eén rij per doel: dat is de grens op de groei van deze tabel.
    const nogEen = await tabel(eigenaar).insert({ goal_id: doel, antwoord: 'nee' } as never);
    expect(nogEen.error?.code).toBe('23505');
  });

  it('geeft een groepsgenoot die het doel ziet nul antwoorden', async () => {
    // ⚠️ Sinds 0436 (QS8-1052) ziet de groep een gezondheidsdoel pas na een bevestiging voor die groep. Zonder die
    //    bevestiging toetst deze test niets meer: wie het doel niet ziet, leest ook geen antwoord.
    const { data: zonder } = await genoot.db.from('goals').select('id').eq('id', doel);
    expect(zonder).toHaveLength(0);
    const b = await adminDb().from('doel_deelbevestiging' as never)
      .insert({ goal_id: doel, group_id: groepId, user_id: eigenaar.id, zichtbaarheid: 'beschermd' } as never);
    expect(b.error).toBeNull();
    const { data: zietDoel } = await genoot.db.from('goals').select('id').eq('id', doel);
    expect(zietDoel).toHaveLength(1);
    expect(await rijenVan(genoot)).toEqual([]);
  });

  // `doelcoach` leest hier met de service-role-sleutel of een doel naar de AI mag (QS8-974). Kan hij het niet, dan weigert hij alles.
  it('laat de server het antwoord lezen, op doel én eigenaar', async () => {
    const lees = (wie: string) =>
      adminDb().from('doel_gevoeligheid' as never).select('antwoord').eq('goal_id', doel).eq('user_id' as never, wie as never);
    expect(await lees(eigenaar.id)).toMatchObject({ error: null, data: [{ antwoord: 'ja' }] });
    expect(await lees(genoot.id)).toMatchObject({ error: null, data: [] });
  });

  it('bewaart "liever niet" als eigen waarde die als nee telt, en weigert elke andere', async () => {
    const zet = (antwoord: string) =>
      tabel(eigenaar).upsert({ goal_id: doel, antwoord } as never, { onConflict: 'goal_id' });

    expect((await zet('liever_niet')).error).toBeNull();
    const { data } = await tabel(eigenaar).select('antwoord, gevoelig').eq('goal_id', doel);
    expect(data).toEqual([{ antwoord: 'liever_niet', gevoelig: false }]);
    expect((await zet('misschien')).error?.code).toBe('23514');

    // Terug, want de tests hierna leunen op "ja".
    expect((await zet('ja')).error).toBeNull();
  });

  it('geeft een ander op een beantwoord doel dezelfde weigering, en laat een rij niet verhuizen', async () => {
    const insert = await tabel(genoot).insert({ goal_id: doel, antwoord: 'nee' } as never);
    expect(insert.error?.code).toBe('42501');
    const upsert = await tabel(genoot).upsert({ goal_id: doel, antwoord: 'nee' } as never, { onConflict: 'goal_id' });
    expect(upsert.error?.code).toBe('42501');

    const { data: vreemd } = await genoot.db
      .from('goals')
      .insert({ owner_id: genoot.id, title: 'van de genoot', category: 'other', target_date: '2099-01-01' })
      .select('id')
      .single();
    const verhuis = await tabel(eigenaar)
      .update({ goal_id: vreemd!.id } as never)
      .eq('goal_id', doel);
    expect(verhuis.error?.code).toBe('42501');
    expect(await rijenVan(eigenaar)).toEqual([{ gevoelig: true }]);
  });

  it('laat een ander het antwoord niet wijzigen of weghalen', async () => {
    await tabel(genoot).update({ antwoord: 'nee' } as never).eq('goal_id', doel);
    await tabel(genoot).delete().eq('goal_id', doel);
    await tabel(eigenaar).delete().eq('goal_id', doel);
    expect(await rijenVan(eigenaar)).toEqual([{ gevoelig: true }]);
  });
});
