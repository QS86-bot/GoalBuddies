import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GOEDKEURING_REDENEN, goedkeuringMeldingen, zetGroepsgoedkeuring } from './goedkeuring-zet';

const rpc = vi.fn();
const reportError = vi.fn();

vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: (...args: unknown[]) => reportError(...args) }));

/**
 * De schakelaar "goedkeuring door een buddy" — QS8-926 (B66), migratie 0387.
 *
 * ⚠️ **De belofte is wat de beheerder leest en wat er de deur uit gaat:** de bevestiging gaat mee zoals ze gegeven is, de
 *    stand die terugkomt is die van de database, en elke weigerreden is een eigen zin. Een reden die de module niet kent
 *    wordt gemeld en leest als een algemene mislukking, nooit als de zin van een andere reden.
 *
 * IJKING (met de hand, 22-12-2026): `vindbaar` uit `goedkeuringMeldingen()` halen geeft een typefout en laat 'geeft elke
 * weigerreden een eigen tekst' omvallen; de `safeParse` op de reden vervangen door een cast laat 'meldt een onbekende
 * reden' omvallen.
 */

beforeEach(() => {
  rpc.mockReset();
  reportError.mockReset();
});

describe('zetGroepsgoedkeuring', () => {
  it('geeft de stand terug die de database meldt, en niet de gevraagde', async () => {
    rpc.mockResolvedValue({ data: { ok: true, goedkeuring: true }, error: null });

    expect(await zetGroepsgoedkeuring('g1', false, true)).toEqual({ ok: true, waarde: true });
  });

  it('stuurt de bevestiging mee zoals ze gegeven is', async () => {
    rpc.mockResolvedValue({ data: { ok: true, goedkeuring: false }, error: null });

    await zetGroepsgoedkeuring('g1', false, true);

    expect(rpc).toHaveBeenCalledWith('zet_groepsgoedkeuring', { p_group_id: 'g1', p_aan: false, p_bevestigd: true });
  });

  it('geeft elke weigerreden een eigen tekst', async () => {
    const teksten = new Set<string>();

    for (const reden of GOEDKEURING_REDENEN) {
      rpc.mockResolvedValue({ data: { ok: false, reason: reden }, error: null });
      const uit = await zetGroepsgoedkeuring('g1', false, true);

      expect(uit).toEqual({ ok: false, melding: goedkeuringMeldingen()[reden] });
      if (!uit.ok) teksten.add(uit.melding);
    }

    // `unknown_state` valt met opzet op de korte algemene tekst; de rest is elk een eigen zin.
    expect(teksten.size).toBe(GOEDKEURING_REDENEN.length);
    expect(reportError).not.toHaveBeenCalled();
  });

  it('meldt een onbekende reden en leest die als een algemene mislukking', async () => {
    rpc.mockResolvedValue({ data: { ok: false, reason: 'nieuwe_reden' }, error: null });

    const uit = await zetGroepsgoedkeuring('g1', false, true);

    expect(uit).toEqual({ ok: false, melding: goedkeuringMeldingen().unknown_state });
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  it('meldt een antwoord dat geen antwoord is', async () => {
    rpc.mockResolvedValue({ data: { ok: 'misschien' }, error: null });

    expect((await zetGroepsgoedkeuring('g1', true, true)).ok).toBe(false);
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  it('meldt een storing zonder de reden te raden', async () => {
    rpc.mockResolvedValue({ data: null, error: new Error('netwerk') });

    expect((await zetGroepsgoedkeuring('g1', true, true)).ok).toBe(false);
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  it('weigert een lege groep voordat er iets de deur uitgaat', async () => {
    expect((await zetGroepsgoedkeuring('', true, true)).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});
