import { describe, expect, it } from 'vitest';

import {
  CRON_HEADER,
  MINIMALE_GEHEIMLENGTE,
  aanroeperVan,
  gelijkInConstanteTijd,
  naSlot,
  rolUit,
  toegangVan,
} from './index';

/** Een JWT-vorm met de gegeven claims; de handtekening is nep, die controleert het platform. */
function jwt(claims: Record<string, unknown>): string {
  const deel = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${deel({ alg: 'HS256', typ: 'JWT' })}.${deel(claims)}.handtekening`;
}

const SERVICE = `Bearer ${jwt({ role: 'service_role' })}`;
const ANON = `Bearer ${jwt({ role: 'anon' })}`;
const GEHEIM = 'a'.repeat(31) + 'b'.repeat(33); // 64 tekens
const SLEUTEL = 'sb_secret_omgeving';

function kop(waarden: Record<string, string>) {
  const kleine = Object.fromEntries(Object.entries(waarden).map(([k, v]) => [k.toLowerCase(), v]));
  return { get: (naam: string) => kleine[naam.toLowerCase()] ?? null };
}

describe('rolUit', () => {
  it('leest de rol uit een JWT', () => {
    expect(rolUit(SERVICE)).toBe('service_role');
    expect(rolUit(ANON)).toBe('anon');
  });

  it('geeft niets terug voor wat geen JWT is', () => {
    expect(rolUit('')).toBe('');
    expect(rolUit('Bearer sb_publishable_abc')).toBe('');
    expect(rolUit('Bearer a.!!!.c')).toBe('');
    expect(rolUit(`Bearer ${jwt({ role: 42 })}`)).toBe('');
  });
});

describe('gelijkInConstanteTijd', () => {
  it('is waar voor gelijke en onwaar voor ongelijke teksten', () => {
    expect(gelijkInConstanteTijd(GEHEIM, GEHEIM)).toBe(true);
    expect(gelijkInConstanteTijd(GEHEIM, `${GEHEIM.slice(0, -1)}c`)).toBe(false);
    expect(gelijkInConstanteTijd(GEHEIM, `c${GEHEIM.slice(1)}`)).toBe(false);
  });

  it('is onwaar voor een voorvoegsel en voor een verlenging', () => {
    // ⚠️ De lengte gaat mee in het verschil. Zonder die regel is een leeg
    //    gegeven geheim gelijk aan elk geheim: de lus loopt dan over het
    //    langste en vindt bij een voorvoegsel overal (x ?? 0) ^ (y ?? 0) …
    expect(gelijkInConstanteTijd(GEHEIM, GEHEIM.slice(0, 32))).toBe(false);
    expect(gelijkInConstanteTijd(GEHEIM, `${GEHEIM}\u0000`)).toBe(false);
    expect(gelijkInConstanteTijd('', GEHEIM)).toBe(false);
  });

  it('vergelijkt bytes en niet UTF-16-eenheden', () => {
    expect(gelijkInConstanteTijd('é', 'é')).toBe(false);
    expect(gelijkInConstanteTijd('😀', '😀')).toBe(true);
  });
});

describe('aanroeperVan', () => {
  it('kent de service-role-JWT, zoals de GitHub-workflow hem stuurt', () => {
    expect(aanroeperVan(kop({ Authorization: SERVICE }), undefined)).toBe('service_role');
  });

  it('kent het cron-geheim, zoals pg_net het stuurt met de anon-key als Bearer', () => {
    expect(aanroeperVan(kop({ Authorization: ANON, [CRON_HEADER]: GEHEIM }), GEHEIM)).toBe('cron');
  });

  it('weigert de anon-key zonder geheim, en met een verkeerd geheim', () => {
    expect(aanroeperVan(kop({ Authorization: ANON }), GEHEIM)).toBeNull();
    expect(aanroeperVan(kop({ Authorization: ANON, [CRON_HEADER]: `${GEHEIM}x` }), GEHEIM)).toBeNull();
  });

  it('opent nooit op een geheim dat in de omgeving ontbreekt of te kort is', () => {
    // Het gegeven geheim is dan precies wat de omgeving heeft: zonder de
    // lengtebodem ging de deur hier open.
    const kort = 'x'.repeat(MINIMALE_GEHEIMLENGTE - 1);
    expect(aanroeperVan(kop({ [CRON_HEADER]: kort }), kort)).toBeNull();
    expect(aanroeperVan(kop({ [CRON_HEADER]: '' }), '')).toBeNull();
    expect(aanroeperVan(kop({ [CRON_HEADER]: GEHEIM }), undefined)).toBeNull();
  });

  it('opent op de bodem zelf', () => {
    const net = 'x'.repeat(MINIMALE_GEHEIMLENGTE);
    expect(aanroeperVan(kop({ [CRON_HEADER]: net }), net)).toBe('cron');
  });
});

describe('toegangVan', () => {
  it('geeft de sleutel uit de omgeving, voor beide aanroepers', () => {
    const omgeving = { cronGeheim: GEHEIM, serviceRoleKey: SLEUTEL };
    expect(toegangVan(kop({ Authorization: SERVICE }), omgeving)).toEqual({
      toegang: true,
      aanroeper: 'service_role',
      sleutel: SLEUTEL,
    });
    expect(toegangVan(kop({ Authorization: ANON, [CRON_HEADER]: GEHEIM }), omgeving)).toEqual({
      toegang: true,
      aanroeper: 'cron',
      sleutel: SLEUTEL,
    });
  });

  it('laat een service-role-aanroep terugvallen op zijn eigen Bearer, zoals vóór QS8-835', () => {
    const t = toegangVan(kop({ Authorization: SERVICE }), { cronGeheim: GEHEIM, serviceRoleKey: undefined });
    expect(t).toEqual({ toegang: true, aanroeper: 'service_role', sleutel: SERVICE.replace(/^Bearer\s+/, '') });
  });

  it('laat een cron-aanroep nooit terugvallen op de anon-key als Bearer', () => {
    // ⚠️ Dit is de belofte: de job draait nooit stil als `anon`.
    for (const serviceRoleKey of [undefined, '']) {
      const t = toegangVan(kop({ Authorization: ANON, [CRON_HEADER]: GEHEIM }), { cronGeheim: GEHEIM, serviceRoleKey });
      expect(t).toEqual({ toegang: false, status: 500, code: 'geen_systeemsleutel' });
    }
  });

  it('weigert met 403 wie geen van beide heeft', () => {
    expect(toegangVan(kop({ Authorization: ANON }), { cronGeheim: GEHEIM, serviceRoleKey: SLEUTEL })).toEqual({
      toegang: false,
      status: 403,
      code: 'geen_toegang',
    });
  });
});

describe('naSlot — QS8-839', () => {
  it('laat een run met slot door, zonder melding', () => {
    expect(naSlot('cron', { genomen: true }, true)).toEqual({ draai: true, meldFout: false });
    expect(naSlot('service_role', { genomen: true }, false)).toEqual({ draai: true, meldFout: false });
  });

  it('noemt een bezet slot te_vroeg bij een pauze, en loopt_al zonder', () => {
    expect(naSlot('cron', { genomen: false }, true)).toEqual({ draai: false, status: 200, overgeslagen: 'te_vroeg' });
    expect(naSlot('service_role', { genomen: false }, true)).toMatchObject({ draai: false, overgeslagen: 'te_vroeg' });
    expect(naSlot('cron', { genomen: false }, false)).toMatchObject({ draai: false, overgeslagen: 'loopt_al' });
  });

  // ⚠️⚠️ De grendel: een slot dat niet te nemen is, haalt de pauze niet stil weg
  //    voor wie alleen het cron-geheim heeft.
  it('sluit de cron-weg bij een slotfout als het slot een pauze is', () => {
    expect(naSlot('cron', { fout: true }, true)).toEqual({ draai: false, status: 503, code: 'slot_onbekend' });
  });

  it('laat de service-role-weg en een job zonder pauze doorlopen bij een slotfout, met melding', () => {
    expect(naSlot('service_role', { fout: true }, true)).toEqual({ draai: true, meldFout: true });
    expect(naSlot('cron', { fout: true }, false)).toEqual({ draai: true, meldFout: true });
  });
});
