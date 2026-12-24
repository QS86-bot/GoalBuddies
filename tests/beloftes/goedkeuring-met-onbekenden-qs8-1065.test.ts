import { describe, expect, it } from 'vitest';

import { goedkeuringPoort } from '@/modules/buddies/goedkeuring-poort';

/**
 * QS8-1065, M4 (besluit Quinten 24-12-2026, migratie 0444): een groep die vindbaar was of vanaf een profiel uitnodigde
 * (`ooit_vindbaar`), vraagt altijd bevestiging door een buddy. De schakelaar staat dan vast, met de reden erbij, en
 * niet als een knop die gegarandeerd faalt. De grendel is de CHECK; dit is de weergavehint die erbij hoort.
 */
const groep = { status: 'active', automatisch: false, ontdekbaar: false, ooit_vindbaar: false, organization_id: null };

describe('de schakelaar "bevestiging door een buddy" in een groep met onbekenden', () => {
  it('staat vast zodra de groep ooit vindbaar was', () => {
    expect(goedkeuringPoort({ ...groep, ooit_vindbaar: true }, true)).toBe('met_onbekenden');
  });

  it('blijft schakelbaar in een groep die dat nooit was', () => {
    expect(goedkeuringPoort(groep, true)).toBe('schakelbaar');
  });

  it('noemt "vindbaar" zolang de groep nu vindbaar is, want die reden zegt wat er te doen is', () => {
    expect(goedkeuringPoort({ ...groep, ontdekbaar: true, ooit_vindbaar: true }, true)).toBe('vindbaar');
  });

  it('laat een gewoon lid niets zien', () => {
    expect(goedkeuringPoort({ ...groep, ooit_vindbaar: true }, false)).toBe('verborgen');
  });
});
