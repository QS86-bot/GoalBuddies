import { describe, expect, it } from 'vitest';

import {
  CRON_HEADER,
  MINIMALE_GEHEIMLENGTE,
  aanroeperVan,
  gelijkInConstanteTijd,
  SLOT_TERMIJN_MS,
  metTermijn,
  rolUit,
  slotUit,
  toegangVan,
  pauzebesluit,
  neemUurjobSlot,
  slotAntwoord,
  SLOT_FOUT_STATUS,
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

describe('slotUit — dicht bij een fout, open alleen zonder RPC (QS8-842)', () => {
  it('geeft vrij of bezet op het antwoord van de RPC', () => {
    expect(slotUit({ data: true, error: null })).toBe('vrij');
    expect(slotUit({ data: false, error: null })).toBe('bezet');
    // Alles wat niet precies `true` is, is geen slot.
    expect(slotUit({ data: null, error: null })).toBe('bezet');
    expect(slotUit({ data: 'true', error: null })).toBe('bezet');
  });

  const ontbreekt = 'Could not find the function public.neem_uurjob_slot(p_job) in the schema cache';

  it('draait zonder slot alleen als PostgREST zegt dat het slot zelf niet bestaat', () => {
    expect(slotUit({ data: null, error: { code: 'PGRST202', message: ontbreekt } })).toBe('zonder_slot');
  });

  it('faalt dicht als een ándere functie ontbreekt, of bij 42883 (security-review M2)', () => {
    expect(slotUit({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.iets_anders' } })).toBe('fout');
    expect(slotUit({ data: null, error: { code: 'PGRST202' } })).toBe('fout');
    expect(slotUit({ data: null, error: { code: '42883', message: 'operator does not exist: text < timestamp with time zone' } })).toBe('fout');
    expect(slotUit({ data: null, error: { code: '42883', message: 'function public.neem_uurjob_slot(text) does not exist' } })).toBe('fout');
  });

  it('faalt dicht bij elke andere fout, ook zonder code', () => {
    for (const code of ['57014', '08006', 'PGRST000', 'PGRST301', '42501', '', undefined]) {
      expect(slotUit({ data: null, error: { code } })).toBe('fout');
    }
    expect(slotUit({ data: true, error: { code: '57014' } })).toBe('fout');
  });
});

describe('metTermijn — de slot-RPC wacht niet tot de wandklok (QS8-842, L1)', () => {
  it('geeft het antwoord door als het op tijd komt', async () => {
    await expect(metTermijn(Promise.resolve({ data: true, error: null }), 50)).resolves.toEqual({ data: true, error: null });
  });

  it('geeft na de termijn een fout, en die is dicht', async () => {
    const nooit = new Promise<never>(() => {});
    const antwoord = await metTermijn(nooit, 5);
    expect(antwoord.error?.code).toBe('slot_termijn');
    expect(slotUit(antwoord)).toBe('fout');
  });

  it('heeft een termijn onder de wandklok', () => {
    expect(SLOT_TERMIJN_MS).toBeGreaterThan(0);
    expect(SLOT_TERMIJN_MS).toBeLessThanOrEqual(30_000);
  });
});

describe('pauzebesluit — QS8-839', () => {
  it('draait met het slot, en noemt een bezet slot te_vroeg', () => {
    expect(pauzebesluit('cron', 'vrij')).toEqual({ draai: true });
    expect(pauzebesluit('cron', 'bezet')).toEqual({ draai: false, status: 200, overgeslagen: 'te_vroeg' });
    expect(pauzebesluit('service_role', 'bezet')).toMatchObject({ draai: false, overgeslagen: 'te_vroeg' });
  });

  // ⚠️⚠️ De grendel: zonder slot geen rem op de frequentie, dus geen cron-run.
  it('sluit de cron-weg zonder slot, en bij een fout voor iedereen', () => {
    expect(pauzebesluit('cron', 'zonder_slot')).toEqual({ draai: false, status: 503, code: 'slot_onbekend' });
    expect(pauzebesluit('cron', 'fout')).toEqual({ draai: false, status: 503, code: 'slot_onbekend' });
    expect(pauzebesluit('service_role', 'fout')).toMatchObject({ draai: false, status: 503 });
  });

  it('laat service_role doorlopen als de RPC nog niet bestaat, zoals bij de andere jobs', () => {
    expect(pauzebesluit('service_role', 'zonder_slot')).toEqual({ draai: true });
  });
});

describe('neemUurjobSlot en slotAntwoord — QS8-871', () => {
  /** Een klant die één antwoord geeft en onthoudt wat er gevraagd is. */
  function klant(antwoord: { data: unknown; error: { code?: string; message?: string } | null } | 'nooit') {
    const vragen: unknown[] = [];
    return {
      vragen,
      rpc: (naam: 'neem_uurjob_slot', args: { p_job: 'rollover' | 'notificaties' | 'koppelen' }) => {
        vragen.push({ naam, args });
        return antwoord === 'nooit' ? new Promise<never>(() => undefined) : Promise.resolve(antwoord);
      },
    };
  }

  it('vraagt het slot van precies deze job, en geeft vrij of bezet zonder melding', async () => {
    for (const [data, verwacht] of [[true, 'vrij'], [false, 'bezet']] as const) {
      const k = klant({ data, error: null });
      const meldingen: string[] = [];
      const slot = await neemUurjobSlot(k, 'koppelen', async (_f, code) => meldingen.push(code));
      expect(slot).toBe(verwacht);
      expect(k.vragen).toEqual([{ naam: 'neem_uurjob_slot', args: { p_job: 'koppelen' } }]);
      expect(meldingen).toEqual([]);
    }
  });

  it('meldt per job een ontbrekende RPC en een fout met een eigen code', async () => {
    const ontbreekt = klant({ data: null, error: { code: 'PGRST202', message: 'Could not find public.neem_uurjob_slot' } });
    const faalt = klant({ data: null, error: { code: '22023', message: 'onbekende uurjob' } });
    const meldingen: string[] = [];
    const melden = async (_f: unknown, code: string) => meldingen.push(code);
    expect(await neemUurjobSlot(ontbreekt, 'rollover', melden)).toBe('zonder_slot');
    expect(await neemUurjobSlot(faalt, 'notificaties', melden)).toBe('fout');
    expect(meldingen).toEqual(['rollover_slot_onbekend', 'notificaties_slot_fout']);
  });

  it('is dicht als de RPC niet op tijd antwoordt (de gedeelde termijn)', async () => {
    const meldingen: string[] = [];
    const slot = await neemUurjobSlot(klant('nooit'), 'rollover', async (_f, code) => meldingen.push(code), 5);
    expect(slot).toBe('fout');
    expect(meldingen).toEqual(['rollover_slot_fout']);
  });

  it('antwoordt bij een bezet slot 200 met ok:true, en bij een fout 503 zonder werk', () => {
    expect(slotAntwoord('bezet')).toEqual({ status: 200, body: { ok: true, overgeslagen: 'loopt_al' } });
    expect(slotAntwoord('fout')).toEqual({ status: SLOT_FOUT_STATUS, body: { ok: false, error: 'slot_fout' } });
    expect(SLOT_FOUT_STATUS).toBe(503);
  });
});

