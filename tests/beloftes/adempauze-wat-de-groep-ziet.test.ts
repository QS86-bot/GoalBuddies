/**
 * Wat de app over de adempauze en de groep zegt — QS8-768, omgedraaid in QS8-958.
 *
 * Tot 0369 zag de groep een adempauze niet. Sinds het besluit van 22-12-2026 ziet een groep die meer van je mag zien dát er
 * een pauze loopt, en verder niets. De belofte is dus de grens: onder welke voorwaarde, en wat er niet bij staat.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { STANDAARDTAAL, t, zetTaal, type Sleutel } from '../../src/shared/i18n';

afterEach(() => {
  zetTaal(STANDAARDTAAL);
});

const ZIN: Sleutel = 'adempauze.groep_ziet';

describe('adempauze.groep_ziet', () => {
  it.each([
    ['nl', [/groep die meer van je mag zien/, /ook als je andere doelen gewoon doorlopen/i, /data en je reden staan er niet bij/i, /in andere groepen staat het er niet bij; een open groep ziet je weken wel/i, /achteraf .* komt er niet bij/i, /je reeks herstelt/]],
    ['en', [/group that may see more of you/, /even if your other goals simply continue/i, /dates and your reason are not shown/i, /in other groups it is not shown; an open group does see your weeks/i, /afterwards .* is not added/i, /your streak recovers/]],
  ] as const)('noemt de voorwaarde en de grens (%s)', (taal, eisen) => {
    zetTaal(taal);
    const zin = t(ZIN);
    for (const eis of eisen) expect(zin).toMatch(eis);
    expect(zin, 'het woord dat er echt staat').toContain(`“${t('lid.adempauze')}”`);
    expect(zin).not.toMatch(/ketting|niemand|nobody/i);
  });
});

describe('het antwoord bij de valkuil "chaotisch leven"', () => {
  it.each([
    ['nl', /alleen als die meer van je mag zien, of als je het zelf vertelt/],
    ['en', /only sees it if it may see more of you, or if you tell them yourself/],
  ] as const)('belooft geen onzichtbaarheid en geen zichtbaarheid zonder voorwaarde (%s)', (taal, eis) => {
    zetTaal(taal);
    expect(t('valkuil.life_chaotic.antwoord')).toMatch(eis);
  });
});

describe('de weekpas', () => {
  it.each([
    ['nl', /week gemist hebt/],
    ['en', /you missed a week/],
  ] as const)('zegt overal waar je hem tegenkomt dat de groep er een gemiste week aan ziet (%s)', (taal, eis) => {
    zetTaal(taal);
    for (const sleutel of ['weekpas.uitleg', 'weekpas.achteraf_wat_groep_ziet', 'toestemming.punt_pauze'] as const) {
      expect(t(sleutel), sleutel).toMatch(eis);
    }
    for (const sleutel of ['weekpas.uitleg', 'weekpas.achteraf_wat_groep_ziet'] as const) {
      expect(t(sleutel), sleutel).toContain(`“${t('lid.weekpas')}”`);
    }
  });
});
