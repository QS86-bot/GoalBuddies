import { beforeEach, describe, expect, it, vi } from 'vitest';

import { nl } from '../../shared/i18n/nl';
import { en } from '../../shared/i18n/en';
import { zetOntdekbaar } from './ontdekken';

const rpc = vi.fn();

vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

/**
 * Vindbaar maken zet het klassement uit — QS8-666 (A57, 0336), besluit Quinten 22-11-2026.
 *
 * ⚠️ **De belofte is dat de schakelaar nooit iets anders toont dan de database deed.** `zetOntdekbaar()` geeft de
 *    stand van het klassement uit het antwoord van de RPC terug en verzint er geen: ontbreekt hij (`null`), dan
 *    laat het scherm zijn eigen stand staan. En de bevestigingstekst zegt vooraf dat het klassement uitgaat en door
 *    een beheerder apart weer aangezet kan worden, in beide talen.
 *
 * IJKING (met de hand, 22-11-2026): `klassement: uit.klassement ?? null` in `zetOntdekbaar()` vervangen door
 * `klassement: naar` → 'geeft de stand van de database en niet de gevraagde' valt om; de zin uit nl.ts halen →
 * de tekst-toets valt om.
 */
beforeEach(() => rpc.mockReset());

describe('zetOntdekbaar', () => {
  it('geeft de klassementstand uit het antwoord van de database terug', async () => {
    rpc.mockResolvedValue({ data: { ok: true, ontdekbaar: true, klassement: false }, error: null });
    expect(await zetOntdekbaar('g1', true, true)).toEqual({
      ok: true,
      waarde: { ontdekbaar: true, klassement: false },
    });
  });

  it('geeft null als de database geen klassementstand meldt', async () => {
    rpc.mockResolvedValue({ data: { ok: true, ontdekbaar: false }, error: null });
    expect(await zetOntdekbaar('g1', false, true)).toEqual({
      ok: true,
      waarde: { ontdekbaar: false, klassement: null },
    });
  });

  it('geeft de stand van de database en niet de gevraagde', async () => {
    rpc.mockResolvedValue({ data: { ok: true, ontdekbaar: true, klassement: true }, error: null });
    const uit = await zetOntdekbaar('g1', true, true);
    expect(uit.ok && uit.waarde.klassement).toBe(true);
  });
});

describe('bevestigingstekst bij vindbaar maken', () => {
  it('noemt in beide talen dat het klassement uitgaat en nooit meer aan kan, ook niet na verbergen (MC3, QS8-959)', () => {
    const n = nl['bevestiging.groep_ontdekbaar_maken.uitleg'];
    expect(n).toMatch(/gaat het uit, en het kan daarna nooit meer aan, ook niet als je de groep weer verbergt/);
    expect(n).not.toMatch(/weer aanzetten/);
    const e = en['bevestiging.groep_ontdekbaar_maken.uitleg'];
    expect(e).toMatch(/it turns off, and it can never be turned on again, not even if you hide the group again/);
  });
});

describe('bevestigingstekst bij vindbaar maken: gedeelde to-do\'s (QS8-1013, besluit V8)', () => {
  it('zegt in beide talen dat een nieuwkomer ook leest wat al gedeeld is', () => {
    expect(nl['bevestiging.groep_ontdekbaar_maken.uitleg']).toMatch(/Wie erbij komt, ziet ook de to-do's die al/);
    expect(en['bevestiging.groep_ontdekbaar_maken.uitleg']).toMatch(/Anyone who joins also sees the to-dos already/);
  });
});

describe('bevestigingstekst bij het klassement aanzetten', () => {
  it('zegt wie erin staat, vanaf wanneer, en hoe je er zelf uit gaat (QS8-959)', () => {
    const n = nl['bevestiging.klassement_aanzetten.uitleg'];
    expect(n).toMatch(/wie zegt dat de groep meer mag zien/);
    expect(n).toMatch(/vanaf dat moment/);
    expect(n).toMatch(/gemiste week komt er nooit in voor/);
    expect(n).toMatch(/zet het delen uit in Instellingen/);
    expect(n).not.toMatch(/vóór vandaag|niemand kan er|verlies/);
    const e = en['bevestiging.klassement_aanzetten.uitleg'];
    expect(e).toMatch(/from that moment on/);
    expect(e).not.toMatch(/before today|nobody can opt out/);
  });

  it('houdt voor een groep met de oude regel de oude waarschuwing (h10)', () => {
    expect(nl['bevestiging.klassement_aanzetten_oud.uitleg']).toMatch(/ook die van vóór vandaag/);
    expect(nl['bevestiging.klassement_aanzetten_oud.uitleg']).toMatch(/niemand kan er voor zichzelf tussenuit/);
    expect(en['bevestiging.klassement_aanzetten_oud.uitleg']).toMatch(/from before today/);
  });
});
