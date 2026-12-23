import { describe, expect, it } from 'vitest';

import { afrondSchema, dagzetSchema } from './completion-schemas';

const UUID = '3f1a7c9e-1b2d-4e5f-8a9b-0c1d2e3f4a5b';

describe('afrondSchema', () => {
  it('accepteert vloer en plafond', () => {
    expect(afrondSchema.safeParse({ achieved_level: 'floor', note: null }).success).toBe(true);
    expect(afrondSchema.safeParse({ achieved_level: 'ceiling', note: null }).success).toBe(true);
  });

  /**
   * ⚠️ Er zijn precies twee niveaus. Een derde zou het puntenmodel uit
   *    domeinregel 10 stilzwijgend uitbreiden — `completions_level_valid` in de
   *    database staat er niet voor niets.
   */
  it.each(['partial', 'half', 'missed', 'none', ''])('weigert niveau %s', (niveau) => {
    expect(afrondSchema.safeParse({ achieved_level: niveau, note: null }).success).toBe(false);
  });

  it('laat precies tweeduizend tekens door en weigert er één meer', () => {
    expect(
      afrondSchema.safeParse({ achieved_level: 'floor', note: 'x'.repeat(2000) }).success,
    ).toBe(true);
    expect(
      afrondSchema.safeParse({ achieved_level: 'floor', note: 'x'.repeat(2001) }).success,
    ).toBe(false);
  });
});

describe('dagzetSchema', () => {
  it('accepteert een Dagzet zonder weekdoel', () => {
    const uit = dagzetSchema.safeParse({
      body: 'Vandaag een half uur gelopen.',
      weekly_goal_id: null,
      group_id: null,
    });

    expect(uit.success).toBe(true);
  });

  it('accepteert een Dagzet die aan een weekdoel hangt', () => {
    const uit = dagzetSchema.safeParse({
      body: 'Hoofdstuk drie af.',
      weekly_goal_id: UUID,
      group_id: UUID,
    });

    expect(uit.success).toBe(true);
  });

  it('weigert een lege of blanco regel', () => {
    const leeg = { weekly_goal_id: null, group_id: null };

    expect(dagzetSchema.safeParse({ ...leeg, body: '' }).success).toBe(false);
    expect(dagzetSchema.safeParse({ ...leeg, body: '   ' }).success).toBe(false);
  });

  /**
   * ⚠️ `group_id` bepaalt welke groep deze regel leest — domeinregel 7 en 9, QS8-956.
   *    Ontbreekt hij, dan is dat een fout en geen stille keuze; en een oude
   *    `visibility` in de invoer komt niet mee.
   */
  it.each([undefined, '', 'group', 'mijn-groep'])('weigert groep %s', (groep) => {
    expect(
      dagzetSchema.safeParse({ body: 'iets', weekly_goal_id: null, group_id: groep }).success,
    ).toBe(false);
  });

  it('laat geen visibility door', () => {
    const uit = dagzetSchema.parse({ body: 'iets', weekly_goal_id: null, group_id: null, visibility: 'group' });
    expect(uit).not.toHaveProperty('visibility');
  });

  it('weigert een weekdoel-id dat geen uuid is', () => {
    expect(
      dagzetSchema.safeParse({ body: 'iets', weekly_goal_id: 'niet-een-uuid', group_id: null })
        .success,
    ).toBe(false);
  });
});
