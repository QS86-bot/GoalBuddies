import { beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../shared/i18n';
import { meldZinTerug } from './zin-melden';

const rpc = vi.fn();
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc }) }));
vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

/**
 * Een zin terug melden vanuit de app — QS8-1073, migratie 0452.
 *
 * ⚠️ De belofte aan het scherm: alleen de goedkeuring gaat de deur uit (geen schrijver, geen tekst), een lege
 *    toelichting gaat niet mee, en het antwoord geeft de schrijver terug voor "Ook blokkeren?" (V3).
 */
describe('meldZinTerug', () => {
  beforeEach(() => rpc.mockReset());

  it('stuurt alleen de goedkeuring en de reden, en geeft de schrijver terug', async () => {
    rpc.mockResolvedValue({ data: { ok: true, onderwerp: 'u-schrijver' }, error: null });
    expect(await meldZinTerug('a-1', 'harassment', '   ')).toEqual({ ok: true, waarde: { onderwerp: 'u-schrijver' } });
    expect(rpc).toHaveBeenCalledWith('meld_zin_terug', { p_approval_id: 'a-1', p_reden: 'harassment' });
  });

  it('geeft de toelichting mee als er iets staat', async () => {
    rpc.mockResolvedValue({ data: { ok: true, onderwerp: 'u' }, error: null });
    await meldZinTerug('a-1', 'other', ' te veel ');
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_toelichting: 'te veel' });
  });

  it('zegt bij een zin die er niet meer is dat hij er niet meer staat', async () => {
    rpc.mockResolvedValue({ data: { ok: false, reason: 'unknown_zin' }, error: null });
    expect(await meldZinTerug('a-1', 'spam', '')).toEqual({ ok: false, melding: t('melden.zin_weg') });
  });

  it('noemt geen schrijver als de server hem niet meegeeft, en meldt een fout als fout', async () => {
    rpc.mockResolvedValueOnce({ data: { ok: true }, error: null });
    expect(await meldZinTerug('a-1', 'spam', '')).toEqual({ ok: true, waarde: { onderwerp: null } });
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'kapot' } });
    expect(await meldZinTerug('a-1', 'spam', '')).toEqual({ ok: false, melding: t('melden.mislukt') });
  });
});
