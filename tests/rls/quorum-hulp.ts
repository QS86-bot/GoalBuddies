/**
 * Gedeelde opstelling voor de quorumtests die na `quorumgat.test.ts` kwamen (QS8-1050, QS8-1048).
 *
 * ⚠️ Een kopie van de hulpfuncties uit `quorumgat.test.ts`, en niet een verhuizing: dat bestand blijft zoals het is,
 *    zodat de twee takken die hierop leunen elkaar niet raken. Alles loopt als de gebruiker zelf, met zijn JWT;
 *    alleen het verouderen, de termijn en de opstelling van de puntenkolommen gaan via de beheerdersclient.
 */
import { expect } from 'vitest';

import { addDays, localDateIn, now, type IsoDate, type TimeZone } from '../../src/shared/time';
import { adminDb, eigenGebruikers, koppelDoel, type TestUser } from './harness';

export const SETUP_TIMEOUT = 180_000;

export interface Groep {
  id: string;
  code: string;
}

export interface Week {
  eigenaar: TestUser;
  goalId: string;
  weeklyGoalId: string;
  completionId: string;
}

export async function maakGroep(eigenaar: TestUser, naam: string): Promise<Groep> {
  const { data } = await eigenaar.db.rpc('create_group', { group_name: naam });
  const uit = data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (uit.ok !== true || !uit.group) throw new Error(`groep: ${JSON.stringify(data)}`);
  return { id: uit.group.id, code: uit.group.invite_code };
}

export async function wordLid(lid: TestUser, groep: Groep): Promise<void> {
  const { data } = await lid.db.rpc('join_group_with_code', { code: groep.code });
  const uit = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uit.ok !== true) throw new Error(`lid worden: ${uit.reason ?? 'geen reden'}`);
}

/** Als de beheerder zelf: `approval_rule` en `approval_quorum` staan in zijn kolomgrant op `groups`. */
export async function zetRegel(eigenaar: TestUser, groep: Groep, regel: 'any' | 'majority' | 'quorum', quorum?: number) {
  const { error } = await eigenaar.db
    .from('groups')
    .update({ approval_rule: regel, approval_quorum: quorum ?? null })
    .eq('id', groep.id);
  if (error) throw new Error(`regel: ${error.message}`);
}

/** Een doel aan de gegeven groepen, één weekdoel van vandaag, en de ingediende voltooiing. */
export async function dienWeekIn(eigenaar: TestUser, groepen: Groep[]): Promise<Week> {
  const vandaag = localDateIn('UTC' as TimeZone, now()) as IsoDate;
  const doel = await eigenaar.db
    .from('goals')
    .insert({ owner_id: eigenaar.id, title: 'QUORUMDOEL', target_date: addDays(vandaag, 90) })
    .select('id')
    .single();
  if (doel.error || doel.data === null) throw new Error(`doel: ${doel.error?.message}`);

  for (const g of groepen) {
    const k = await koppelDoel(eigenaar.db, { goal_id: doel.data.id, group_id: g.id });
    if (k.error) throw new Error(`koppeling: ${k.error.message}`);
  }

  // Opstelling via de beheerdersclient: de puntenkolommen zijn niet van `authenticated` (zie vastgelopen.test.ts).
  const week = await adminDb()
    .from('weekly_goals')
    .insert({
      goal_id: doel.data.id,
      title: 'QUORUMWEEK',
      points_ceiling: 2,
      points_floor: 1,
      points_miss: -1,
      cycle_start_date: vandaag,
    })
    .select('id')
    .single();
  if (week.error || week.data === null) throw new Error(`weekdoel: ${week.error?.message}`);

  const c = await eigenaar.db
    .from('completions')
    .insert({
      weekly_goal_id: week.data.id,
      user_id: eigenaar.id,
      achieved_level: 'ceiling',
      note: 'af',
      cycle_start_date: vandaag,
    })
    .select('id')
    .single();
  if (c.error || c.data === null) throw new Error(`voltooiing: ${c.error?.message}`);

  return { eigenaar, goalId: doel.data.id, weeklyGoalId: week.data.id, completionId: c.data.id };
}

export async function stem(buddy: TestUser, w: Week, groep: Groep, status: 'approved' | 'more_info'): Promise<void> {
  const { error } = await buddy.db.from('completion_approvals').insert({
    completion_id: w.completionId,
    approver_id: buddy.id,
    subject_id: w.eigenaar.id,
    group_id: groep.id,
    status,
    comment: status === 'more_info' ? 'Hoe ver ben je gekomen?' : null,
  });
  if (error) throw new Error(`stemmen: ${error.message}`);
}

export const keurGoed = (buddy: TestUser, w: Week, groep: Groep) => stem(buddy, w, groep, 'approved');
export const vraagToelichting = (buddy: TestUser, w: Week, groep: Groep) => stem(buddy, w, groep, 'more_info');

export async function zetEruit(beheerder: TestUser, groep: Groep, lid: TestUser): Promise<void> {
  const { data, error } = await beheerder.db.rpc('verwijder_lid', {
    p_group_id: groep.id,
    p_user_id: lid.id,
    p_bevestigd: true,
  });
  if (error) throw new Error(`eruit zetten: ${error.message}`);
  expect((data ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });
}

export async function vertrek(lid: TestUser, groep: Groep): Promise<void> {
  const { data, error } = await lid.db.rpc('verlaat_groep', { p_group_id: groep.id, p_bevestigd: true });
  if (error) throw new Error(`vertrekken: ${error.message}`);
  expect((data ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });
}

/** Als de eigenaar zelf, met zijn JWT: `dien_opnieuw_in()` vervangt de actieve voltooiing door een nieuwe. */
export async function dienOpnieuwIn(w: Week): Promise<Week> {
  const { data, error } = await w.eigenaar.db.rpc('dien_opnieuw_in', {
    p_weekly_goal_id: w.weeklyGoalId,
    p_achieved_level: 'ceiling',
    p_note: 'opnieuw af',
  });
  if (error) throw new Error(`opnieuw indienen: ${error.message}`);
  const uit = data as unknown as { ok?: boolean; completion_id?: string; reason?: string };
  if (uit.ok !== true || !uit.completion_id) throw new Error(`opnieuw indienen: ${uit.reason ?? '?'}`);
  return { ...w, completionId: uit.completion_id };
}

/**
 * Een tweede weekdoel van hetzelfde doel, `dagen` naast de eerste week, en meteen ingediend door de eigenaar. Met
 * `dagen = 0` is dat een kopie van de week (0394, A): ook opnieuw indienen.
 *
 * ⚠️ Het weekdoel gaat via de beheerdersclient, net als in `dienWeekIn()`: een eigenaar mag het zelf, maar alleen op zijn
 *    eigen week-startdag, en de test draait elke dag. De indiening is wel van de eigenaar, met zijn JWT.
 */
export async function dienKopieIn(w: Week, dagen: number): Promise<Week> {
  const vandaag = localDateIn('UTC' as TimeZone, now()) as IsoDate;
  const cyclus = addDays(vandaag, dagen);
  const week = await adminDb()
    .from('weekly_goals')
    .insert({ goal_id: w.goalId, title: 'QUORUMKOPIE', points_ceiling: 2, points_floor: 1, points_miss: -1, cycle_start_date: cyclus })
    .select('id')
    .single();
  if (week.error || week.data === null) throw new Error(`kopie: ${week.error?.message}`);
  const c = await w.eigenaar.db
    .from('completions')
    .insert({ weekly_goal_id: week.data.id, user_id: w.eigenaar.id, achieved_level: 'ceiling', note: 'af', cycle_start_date: cyclus })
    .select('id')
    .single();
  if (c.error || c.data === null) throw new Error(`kopie indienen: ${c.error?.message}`);
  return { ...w, weeklyGoalId: week.data.id, completionId: c.data.id };
}

/** De bevroren drempel van deze voltooiing in deze groep (`completion_approval_rules`, 0111). */
export async function drempel(w: Week, groep: Groep): Promise<number | null> {
  const { data, error } = await adminDb()
    .from('completion_approval_rules')
    .select('approvals_required')
    .eq('completion_id', w.completionId)
    .eq('group_id', groep.id)
    .maybeSingle();
  if (error) throw new Error(`drempel: ${error.message}`);
  return data?.approvals_required ?? null;
}

export async function stempel(goalId: string): Promise<string | null> {
  const { data, error } = await adminDb().from('goals').select('beoordelaar_weggehaald_op').eq('id', goalId).single();
  if (error) throw new Error(`stempel: ${error.message}`);
  return data.beoordelaar_weggehaald_op;
}

export async function weekstatus(w: Week): Promise<string> {
  const c = await adminDb().from('completions').select('weekly_goal_id').eq('id', w.completionId).single();
  if (c.error) throw new Error(`voltooiing: ${c.error.message}`);
  const s = await adminDb().from('weekly_goals').select('status').eq('id', c.data.weekly_goal_id).single();
  if (s.error) throw new Error(`weekdoel: ${s.error.message}`);
  return s.data.status as string;
}

export async function punten(w: Week): Promise<number> {
  const { data, error } = await adminDb().from('points_ledger').select('delta').eq('goal_id', w.goalId);
  if (error) throw new Error(`punten: ${error.message}`);
  return (data ?? []).reduce((som, r) => som + (r.delta as number), 0);
}

/** Het indienen én de stempel twintig dagen terug, zodat de termijn verstreken is en de volgorde blijft staan. */
export async function verouder(w: Week): Promise<void> {
  const admin = adminDb();
  const terug = (t: string): string => new Date(new Date(t).getTime() - 20 * 86_400_000).toISOString();
  const c = await admin.from('completions').select('submitted_at').eq('id', w.completionId).single();
  if (c.error || c.data.submitted_at === null) throw new Error(`verouderen: ${c.error?.message}`);
  const u = await admin.from('completions').update({ submitted_at: terug(c.data.submitted_at) }).eq('id', w.completionId);
  if (u.error) throw new Error(`verouderen: ${u.error.message}`);
  const s = await stempel(w.goalId);
  if (s === null) return;
  const g = await admin.from('goals').update({ beoordelaar_weggehaald_op: terug(s) }).eq('id', w.goalId);
  if (g.error) throw new Error(`verouderen: ${g.error.message}`);
}

export async function draaiTermijn(): Promise<void> {
  const { error } = await adminDb().rpc('keur_vastgelopen_goedkeuringen_goed', {
    p_termijn_dagen: 7,
    p_owner_ids: eigenGebruikers(),
  });
  if (error) throw new Error(`termijn: ${error.message}`);
}

/** De uitkomst die het gat opleverde, omgedraaid: de week blijft open en levert niets op. */
export async function blijftOpen(w: Week): Promise<void> {
  expect(await stempel(w.goalId), 'de eigenaar nam de laatste stem weg die nog kon komen').not.toBeNull();
  await verouder(w);
  await draaiTermijn();
  expect(await weekstatus(w), 'geen goedkeuring met te weinig stemmen').toBe('pending');
  expect(await punten(w), 'geen +2').toBe(0);
}

/** Pad 3 van domeinregel 11: niemand van de eigenaar nam iets weg, dus de termijn keurt goed. */
export async function termijnKeurtGoed(w: Week): Promise<void> {
  expect(await stempel(w.goalId), 'de eigenaar nam niemand weg').toBeNull();
  await verouder(w);
  await draaiTermijn();
  expect(await weekstatus(w)).toBe('approved');
}
