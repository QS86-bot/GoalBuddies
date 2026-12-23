import { describe, expect, it } from 'vitest';

import { TIP_ZONDER_TIK } from '../../src/shared/aitoestemming';

/**
 * De automatische mijlpaaltip staat uit — QS8-965, besluiten van Quinten van 22-12-2026.
 *
 * Hij mag pas aan met het antwoord "nee" ÉN een AI-toestemming, en "zeg ik liever niet" is hier geen tip. Het antwoord wordt sinds
 * QS8-955 bewaard (`doel_gevoeligheid`); een AI-toestemming wordt nergens bewaard. Tot die er is, blijft de vlag uit. Hij geldt
 * voor de app én voor `doelcoach`.
 *
 * ⚠️ Deze test wordt rood zodra iemand de vlag omzet, en dat is het moment om `laadTips()` én `weigering()` allebei te laten lezen
 *    voordat hij aangepast wordt. Hij gaat niet vanzelf af als de toestemming er komt.
 */
describe('de automatische mijlpaaltip', () => {
  it('staat uit zolang er geen AI-toestemming bewaard wordt', () => {
    expect(TIP_ZONDER_TIK).toBe(false);
  });
});
