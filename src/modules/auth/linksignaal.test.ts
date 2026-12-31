import { describe, expect, it } from 'vitest';

import { linksignaalUit } from './linksignaal';

/**
 * De vormen van de hash die GoTrue na `/verify` achterlaat — QS8-1070.
 *
 * ⚠️ Ijking met de hand (24-12-2026), elk één mutatie in `linksignaalUit()`:
 *    N. `params.get('type') === 'signup'` weg → "een herstellink is geen bevestiging" rood (1).
 *    O. `&& !opHerstelpad` weg → "een foute herstellink is van het herstelscherm" rood (2).
 *    P. `!fout &&` weg → "een fout wint van een token" rood (1).
 */

const TOKEN = 'access_token=a.b.c&expires_in=3600&refresh_token=r&token_type=bearer';
const NIETS = { bevestigd: false, mislukt: false, elders: false };

describe('linksignaalUit', () => {
  it('ziet een geslaagde bevestiging aan de code met het aanmeldlabel (PKCE, QS8-1099)', () => {
    expect(linksignaalUit('', '/', '?link=aanmelding&sb_flow_id=f&code=abc')).toEqual({ bevestigd: true, mislukt: false, elders: true });
  });

  it('een code zonder label is geen bevestiging, maar wel een code (Google, of een andere browser)', () => {
    expect(linksignaalUit('', '/', '?code=abc')).toEqual({ ...NIETS, elders: true });
  });

  it('het label zonder code is niets', () => {
    expect(linksignaalUit('', '/', '?link=aanmelding')).toEqual(NIETS);
  });

  it('de tokens van de oude implicit flow zijn geen bevestiging meer, wel een link die hier niets opleverde (QS8-1099)', () => {
    expect(linksignaalUit(`#${TOKEN}&type=signup`, '/')).toEqual({ ...NIETS, elders: true });
  });

  it('ziet een gebruikte of verlopen link, op elk pad behalve het herstelpad', () => {
    const fout = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
    expect(linksignaalUit(fout, '/')).toEqual({ ...NIETS, mislukt: true });
    expect(linksignaalUit(fout, '/aanmelden')).toEqual({ ...NIETS, mislukt: true });
    expect(linksignaalUit('#error_code=otp_expired', '/')).toEqual({ ...NIETS, mislukt: true });
    expect(linksignaalUit('', '/', '?link=aanmelding&error_code=otp_expired')).toEqual({ ...NIETS, mislukt: true });
  });

  it('een link op het herstelpad is van het herstelscherm', () => {
    expect(linksignaalUit('#error=access_denied&error_code=otp_expired', '/wachtwoord-nieuw')).toEqual(NIETS);
    expect(linksignaalUit('#error=access_denied', '/wachtwoord-nieuw/')).toEqual(NIETS);
    expect(linksignaalUit('', '/wachtwoord-nieuw', '?code=abc')).toEqual(NIETS);
  });

  it('een fout wint van een code', () => {
    expect(linksignaalUit('#error=server_error', '/', '?link=aanmelding&code=abc')).toEqual({ ...NIETS, mislukt: true });
  });

  it('zonder hash en query niets', () => {
    expect(linksignaalUit('', '/')).toEqual(NIETS);
    expect(linksignaalUit('#', '/aanmelden', '?')).toEqual(NIETS);
  });
});
