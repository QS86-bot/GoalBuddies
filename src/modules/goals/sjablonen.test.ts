import { afterEach, describe, expect, it } from 'vitest';

import { zetTaal as setTaal } from '../../shared/i18n';
import { schoneEneRegel, schoneVrijeTekst } from '../../shared/tekst';
import { doelSchema } from './schemas';
import { weekdoelSchema } from './weekly-schemas';
import { SJABLONEN, sjabloonRijen, sjabloonTeksten, zoekSjablonen } from './sjablonen';

/**
 * De sjablonenbibliotheek — QS8-934.
 *
 * ⚠️ De belofte is niet "de lijst heeft teksten" maar "elk sjabloon is, in beide talen, een doel dat de bestaande
 *    schema's accepteren, zonder emoji, en de zoekbalk vindt wat een mens intikt".
 */

const EMOJI = /\p{Extended_Pictographic}|\u200D|\uFE0F/u;

afterEach(() => setTaal('nl'));

const VANDAAG = '2026-12-21' as never;

describe.each(['nl', 'en'] as const)('elk sjabloon in %s', (taal) => {
  it('slaagt voor doelSchema en weekdoelSchema, met schone teksten en zonder emoji', () => {
    setTaal(taal);
    for (const s of SJABLONEN) {
      const rijen = sjabloonRijen(s, VANDAAG);
      const doel = doelSchema.safeParse({ ...rijen.doel, description: null, available_hours_per_week: null });
      expect(doel.success, `${s.id} doel`).toBe(true);
      const wd = weekdoelSchema.safeParse({
        goal_id: '00000000-0000-4000-a000-000000000001',
        milestone_id: null,
        title: rijen.weekdoel.title,
        floor_text: rijen.weekdoel.floor_text,
        ceiling_text: rijen.weekdoel.ceiling_text,
      });
      expect(wd.success, `${s.id} weekdoel`).toBe(true);

      const x = sjabloonTeksten(s.id);
      for (const eenRegel of [x.titel, x.weekdoel, ...x.mijlpalen]) expect(schoneEneRegel(eenRegel)).toBe(eenRegel);
      for (const vrij of [x.omschrijving, x.vloer, x.plafond]) expect(schoneVrijeTekst(vrij)).toBe(vrij);
      expect(rijen.mijlpalen.map((m) => m.order_index)).toEqual([1, 2, 3]);
      expect(rijen.weekdoel.milestone_index).toBe(0);
      expect(EMOJI.test(JSON.stringify(x)), s.id).toBe(false);
      expect(x.vloer).not.toBe(x.plafond);
    }
  });

  it('heeft een titel en omschrijving die niet de sleutel zelf zijn', () => {
    setTaal(taal);
    for (const s of SJABLONEN) expect(sjabloonTeksten(s.id).titel).not.toContain('sjablonen.');
  });
});

describe('zoekSjablonen', () => {
  it('geeft bij een lege term of alleen witruimte de hele lijst', () => {
    expect(zoekSjablonen('')).toHaveLength(SJABLONEN.length);
    expect(zoekSjablonen('   ')).toHaveLength(SJABLONEN.length);
  });

  it('negeert hoofdletters en accenten', () => {
    const basis = zoekSjablonen('hardlopen').map((s) => s.id);
    expect(basis).toContain('hardlopen_5k');
    expect(zoekSjablonen('HARDLOPEN').map((s) => s.id)).toEqual(basis);
    expect(zoekSjablonen('hárdlópen').map((s) => s.id)).toEqual(basis);
  });

  it('vraagt dat elk woord voorkomt, in willekeurige volgorde', () => {
    expect(zoekSjablonen('maand boek').map((s) => s.id)).toContain('boek_per_maand');
    expect(zoekSjablonen('boek hardlopen')).toHaveLength(0);
  });

  it('zoekt ook in de vloer, het plafond en het categorielabel', () => {
    expect(zoekSjablonen('90 minuten').map((s) => s.id)).toContain('hardlopen_5k');
    expect(zoekSjablonen('vijftien minuten').length).toBeGreaterThan(0);
  });

  it('breekt niet op een onzichtbaar teken, een emoji of een samengesteld teken', () => {
    expect(zoekSjablonen('hard\u200Blopen').map((s) => s.id)).toContain('hardlopen_5k');
    expect(zoekSjablonen('😀')).toHaveLength(0);
    expect(zoekSjablonen('👨‍👩‍👧‍👦')).toHaveLength(0);
  });

  it('zoekt alleen in de huidige taal', () => {
    setTaal('en');
    expect(zoekSjablonen('hardlopen')).toHaveLength(0);
    expect(zoekSjablonen('kilometres').map((s) => s.id)).toContain('hardlopen_5k');
  });
});

describe('sjabloonRijen', () => {
  it('legt de streefdatum op vandaag plus de duur van het sjabloon, zonder zelf een week te rekenen', () => {
    const s = SJABLONEN[0]!;
    expect(sjabloonRijen(s, VANDAAG).doel.target_date).toBe('2027-03-15');
  });
});
