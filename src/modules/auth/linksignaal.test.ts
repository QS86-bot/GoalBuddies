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

describe('linksignaalUit', () => {
  it('ziet een geslaagde bevestiging', () => {
    expect(linksignaalUit(`#${TOKEN}&type=signup`, '/')).toEqual({ bevestigd: true, mislukt: false });
  });

  it('ziet een gebruikte of verlopen link, op elk pad behalve het herstelpad', () => {
    const fout = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
    expect(linksignaalUit(fout, '/')).toEqual({ bevestigd: false, mislukt: true });
    expect(linksignaalUit(fout, '/aanmelden')).toEqual({ bevestigd: false, mislukt: true });
    expect(linksignaalUit('#error_code=otp_expired', '/')).toEqual({ bevestigd: false, mislukt: true });
  });

  it('een foute herstellink is van het herstelscherm', () => {
    expect(linksignaalUit('#error=access_denied&error_code=otp_expired', '/wachtwoord-nieuw')).toEqual({
      bevestigd: false,
      mislukt: false,
    });
    expect(linksignaalUit('#error=access_denied', '/wachtwoord-nieuw/')).toEqual({ bevestigd: false, mislukt: false });
  });

  it('een herstellink is geen bevestiging', () => {
    expect(linksignaalUit(`#${TOKEN}&type=recovery`, '/wachtwoord-nieuw')).toEqual({ bevestigd: false, mislukt: false });
    expect(linksignaalUit(`#${TOKEN}&type=magiclink`, '/')).toEqual({ bevestigd: false, mislukt: false });
  });

  it('type=signup zonder token is geen bevestiging', () => {
    expect(linksignaalUit('#type=signup', '/')).toEqual({ bevestigd: false, mislukt: false });
  });

  it('een fout wint van een token', () => {
    expect(linksignaalUit(`#${TOKEN}&type=signup&error=server_error`, '/')).toEqual({ bevestigd: false, mislukt: true });
  });

  it('zonder hash niets', () => {
    expect(linksignaalUit('', '/')).toEqual({ bevestigd: false, mislukt: false });
    expect(linksignaalUit('#', '/aanmelden')).toEqual({ bevestigd: false, mislukt: false });
  });
});
