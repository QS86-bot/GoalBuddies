// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De Lijst met "Splits met AI" — QS8-902.
 *
 * ⚠️ De beloften zijn van het geheel: er gaat niets naar de AI zonder antwoord op de gezondheidsvraag, en er komt geen
 *    taak op de lijst die de gebruiker niet zelf aanzette. Echt zijn het scherm, de hook, het toevoegen en de module `ai`;
 *    nagemaakt is alleen het netwerk (`supabase()`) en de datalaag van De Lijst.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

vi.mock('@/modules/auth', () => ({
  useSession: () => ({ userId: 'u-1' }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
}));
vi.mock('@/modules/buddies', () => ({ fetchMijnGroepen: async () => [], enigeOfGekozen: () => undefined }));

const todos = vi.hoisted(() => ({
  maakTaak: vi.fn(),
  zetDetails: vi.fn(),
  zetOmschrijving: vi.fn(),
}));
// De fotokiezer van QS8-901 laadt expo-image-picker, en dat bestaat alleen in een app of browser.
vi.mock('@/shared/kiezers', () => ({ kiesFoto: async () => ({ soort: 'afgebroken' }) }));
vi.mock('@/modules/todos', async () => ({
  // De pure functies zijn de echte (QS8-908): alleen de netwerkgrens is vervangen.
  ...(await vi.importActual('../../src/modules/todos/volgorde')),
  ...(await vi.importActual('../../src/modules/todos/afhandellabel')),
  TAAK_OMSCHRIJVING_MAX: 2000,
  fetchGeslotenGroepen: async () => [],
  fetchTodofotos: async () => [],
  TAAK_MAX: 500,
  fetchTaken: async () => ({ rijen: [], totaal: 0, meer: false }),
  ...todos,
}));

const net = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }));
vi.mock('../../src/lib/supabase', () => ({ supabase: () => ({ rpc: net.rpc, functions: { invoke: net.invoke } }) }));
vi.mock('../../src/lib/observability', () => ({ reportError: vi.fn() }));

const TEKST = 'morgen de huisarts bellen en melk kopen en ooit de zolder';
const VOORSTEL = {
  onvolledig: false,
  voorstellen: [
    { titel: 'Huisarts bellen', omschrijving: 'Over mijn knie', datum: '2026-12-24', moment: 'morgen' },
    { titel: 'Melk kopen', omschrijving: null, datum: null, moment: null },
    { titel: 'Zolder opruimen', omschrijving: null, datum: null, moment: 'ooit' },
  ],
};

/** Wat de database achtereenvolgens antwoordt op `neem_todo_voorstel()`; het laatste blijft gelden. */
let neem: unknown[];
let aanvraag: unknown;

// Het scherm laadt één keer vooraf, met een eigen limiet: de limiet van een toets meet de toets en niet de eerste import.
// 📏 In de volle suite liep de eerste toets hier over zijn 5 s heen (QS8-1064; zelfde vorm als adempauze-achteraf).
beforeAll(async () => {
  await import('../../app/(tabs)/lijst');
}, 60_000);

beforeEach(() => {
  vi.resetModules();
  neem = [{ stand: 'klaar', voorstel: VOORSTEL }];
  aanvraag = { ok: true, job_id: 'j-1', hergebruikt: false };
  net.rpc.mockReset().mockImplementation(async (naam: string) => ({
    data: naam === 'vraag_todo_voorstel' ? aanvraag : neem.length > 1 ? neem.shift() : neem[0],
    error: null,
  }));
  net.invoke.mockReset().mockResolvedValue({ error: null });
  let id = 0;
  todos.maakTaak.mockReset().mockImplementation(async () => ({ ok: true, waarde: { id: `t-${(id += 1)}` } }));
  todos.zetDetails.mockReset().mockResolvedValue({ ok: true });
  todos.zetOmschrijving.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => {
  vi.useRealTimers();
  ruimAllesOp();
});

const veld = () => document.querySelector<HTMLTextAreaElement>('textarea')!;
async function typ(tekst: string, el: HTMLTextAreaElement = veld()) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, tekst);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const schakelaar = (titel: string) => document.querySelector<HTMLElement>(`[role="switch"][aria-label='Zet "${titel}" in je to-do']`)!;
const zetAan = (titel: string) => act(async () => schakelaar(titel).click());
const kies = (antwoord: 'Ja' | 'Nee') =>
  act(async () => {
    [...document.querySelectorAll<HTMLElement>('[role="radio"],[role="button"]')].find((k) => k.textContent === antwoord)!.click();
  });
const vragen = () => net.rpc.mock.calls.filter(([naam]) => naam === 'vraag_todo_voorstel').map(([, args]) => args);

async function open(tekst = TEKST) {
  const { default: Scherm } = await import('../../app/(tabs)/lijst');
  const scherm = await renderScherm(Scherm);
  if (tekst !== '') await typ(tekst);
  return scherm;
}
async function totVoorstellen() {
  const scherm = await open();
  await scherm.klik('Splits met AI');
  await kies('Nee');
  await scherm.klik('Splits met AI');
  await scherm.wacht();
  return scherm;
}

describe('eerst de vraag, dan pas de AI', () => {
  it('zonder tekst is er niets te splitsen, en dan staat de knop er niet (K45, QS8-1068)', async () => {
    expect((await open('')).knoppen()).not.toContain('Splits met AI');
    expect((await open('   ')).knoppen()).not.toContain('Splits met AI');
  });

  it('boven de 2000 tekens ook niet, en het scherm zegt waarom', async () => {
    const scherm = await open('a'.repeat(2001));
    expect(scherm.isUitgeschakeld('Splits met AI')).toBe(true);
    expect(scherm.tekst()).toContain('maximaal 2000 tekens');
  });

  it('de eerste tik verstuurt niets, en zonder antwoord blijft de knop uit', async () => {
    const scherm = await open();
    await scherm.klik('Splits met AI');
    expect(scherm.tekst()).toContain('Gaat hier iets van over je gezondheid of een verslaving?');
    expect(scherm.isUitgeschakeld('Splits met AI')).toBe(true);
    expect(net.rpc).not.toHaveBeenCalled();
  });

  it('bij nee gaat de tekst met dat antwoord, en het scherm noemt Anthropic niet', async () => {
    const scherm = await open();
    await scherm.klik('Splits met AI');
    await kies('Nee');
    expect(scherm.tekst()).not.toContain('Anthropic');
    await scherm.klik('Splits met AI');
    expect(vragen()).toEqual([{ p_tekst: TEKST, p_toestemming: 'niet_gevoelig' }]);
    expect(net.invoke).toHaveBeenCalledWith('todo-voorstellen', { body: { job_id: 'j-1' } });
  });

  it('bij ja is er alleen de toestemming, met naam en toenaam', async () => {
    const scherm = await open();
    await scherm.klik('Splits met AI');
    await kies('Ja');
    expect(scherm.knoppen()).not.toContain('Splits met AI');
    expect(scherm.tekst()).toContain('Anthropic');
    expect(net.rpc).not.toHaveBeenCalled();
    await scherm.klik('Ja, splits met AI');
    expect(vragen()).toEqual([{ p_tekst: TEKST, p_toestemming: 'gevoelig_met_toestemming' }]);
  });

  it('een andere tekst wist het antwoord', async () => {
    const scherm = await open();
    await scherm.klik('Splits met AI');
    await kies('Nee');
    await typ('mijn medicijnen ophalen');
    expect(scherm.isUitgeschakeld('Splits met AI')).toBe(true);
  });

  it('zelf doen verstuurt niets en houdt de tekst', async () => {
    const scherm = await open();
    await scherm.klik('Splits met AI');
    await scherm.klik('Nee, ik doe het zelf');
    expect(net.rpc).not.toHaveBeenCalled();
    expect(veld().value).toBe(TEKST);
  });
});

describe('er komt niets bij zonder keuze', () => {
  it('elk voorstel staat uit, en de knop ook', async () => {
    const scherm = await totVoorstellen();
    const schakelaars = [...document.querySelectorAll('[role="switch"]')];
    expect(schakelaars.map((s) => s.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    expect(scherm.isUitgeschakeld('Voeg toe')).toBe(true);
    expect(todos.maakTaak).not.toHaveBeenCalled();
    expect(scherm.tekst()).toContain('Datum: ');
    expect(scherm.tekst()).toContain('Je zei "ooit"');
  });

  it('alleen wat aan staat wordt een taak, met datum en omschrijving; de rest blijft als voorstel staan', async () => {
    const scherm = await totVoorstellen();
    await zetAan('Huisarts bellen');
    await scherm.klik('Voeg toe');
    await scherm.wacht();
    expect(todos.maakTaak.mock.calls).toEqual([['u-1', { body: 'Huisarts bellen' }]]);
    expect(todos.zetDetails.mock.calls).toEqual([['u-1', 't-1', '2026-12-24']]);
    expect(todos.zetOmschrijving.mock.calls).toEqual([['u-1', 't-1', 'Over mijn knie', null]]);
    expect(document.querySelectorAll('[role="switch"]')).toHaveLength(2);
    expect(veld().value).toBe('');
  });

  it('een voorstel zonder datum en omschrijving maakt alleen de taak', async () => {
    const scherm = await totVoorstellen();
    await zetAan('Melk kopen');
    await scherm.klik('Voeg toe');
    expect(todos.maakTaak).toHaveBeenCalledTimes(1);
    expect(todos.zetDetails).not.toHaveBeenCalled();
    expect(todos.zetOmschrijving).not.toHaveBeenCalled();
  });

  it('een aangepaste titel is wat er in de to-do komt', async () => {
    const scherm = await totVoorstellen();
    await scherm.klik('"Melk kopen" aanpassen');
    const titel = [...document.querySelectorAll<HTMLTextAreaElement>('textarea')].find((t) => t.value === 'Melk kopen')!;
    await typ('Havermelk kopen', titel);
    await zetAan('Havermelk kopen');
    await scherm.klik('Voeg toe');
    expect(todos.maakTaak.mock.calls).toEqual([['u-1', { body: 'Havermelk kopen' }]]);
  });

  it('weggooien maakt niets, en houdt de tekst', async () => {
    const scherm = await totVoorstellen();
    await zetAan('Melk kopen');
    await scherm.klik('Voorstellen weggooien');
    expect(todos.maakTaak).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[role="switch"]')).toHaveLength(0);
    expect(veld().value).toBe(TEKST);
  });

  it('wie intussen verder typte, houdt zijn nieuwe tekst', async () => {
    const scherm = await totVoorstellen();
    await typ('iets nieuws');
    await zetAan('Melk kopen');
    await scherm.klik('Voeg toe');
    await scherm.wacht();
    expect(veld().value).toBe('iets nieuws');
  });
});

describe('als toevoegen half lukt', () => {
  it('wat in de to-do staat verdwijnt als voorstel, en de rest blijft met de reden', async () => {
    const scherm = await totVoorstellen();
    todos.maakTaak
      .mockResolvedValueOnce({ ok: true, waarde: { id: 't-1' } })
      .mockResolvedValueOnce({ ok: false, melding: 'Vol voor vandaag.' });
    for (const titel of ['Huisarts bellen', 'Melk kopen', 'Zolder opruimen']) await zetAan(titel);
    await scherm.klik('Voeg toe');
    await scherm.wacht();
    expect(scherm.tekst()).toContain('Vol voor vandaag.');
    expect(todos.maakTaak).toHaveBeenCalledTimes(2);
    expect(schakelaar('Huisarts bellen')).toBeNull();
    expect(schakelaar('Melk kopen')).not.toBeNull();
    expect(schakelaar('Zolder opruimen')).not.toBeNull();
  });

  it('een datum die niet bewaard is wordt gezegd, en een tweede tik maakt geen dubbele taak', async () => {
    const scherm = await totVoorstellen();
    todos.zetDetails.mockResolvedValue({ ok: false, melding: 'x' });
    await zetAan('Huisarts bellen');
    await scherm.klik('Voeg toe');
    await scherm.wacht();
    expect(scherm.tekst()).toContain('"Huisarts bellen" staat in je to-do, maar de datum of omschrijving is niet bewaard.');
    expect(schakelaar('Huisarts bellen')).toBeNull();
  });
});

describe('als splitsen niet lukt', () => {
  it.each([
    ['de daglimiet', { ok: false, reason: 'dag_limiet' }, 'Je hebt AI vandaag genoeg gebruikt.'],
    ['het budget', { ok: false, reason: 'quota_reached' }, 'Je hebt AI vandaag genoeg gebruikt.'],
    ['iets anders', { ok: false, reason: 'x' }, 'Splitsen lukte niet.'],
  ])('%s: de reden, en de tekst blijft', async (_naam, antwoord, melding) => {
    aanvraag = antwoord;
    const scherm = await totVoorstellen();
    expect(scherm.tekst()).toContain(melding);
    expect(net.invoke).not.toHaveBeenCalled();
    expect(veld().value).toBe(TEKST);
    expect(scherm.isUitgeschakeld('Splits met AI')).toBe(false);
  });

  it.each([
    ['geen to-do in de tekst', { stand: 'klaar', voorstel: { voorstellen: [], onvolledig: false } }, 'Hier zat geen to-do in.'],
    ['een mislukte job', { stand: 'mislukt', reden: 'geen_antwoord' }, 'Splitsen lukte niet.'],
    ['een job boven het budget', { stand: 'mislukt', reden: 'quota_reached' }, 'Je hebt AI vandaag genoeg gebruikt.'],
  ])('%s', async (_naam, stand, melding) => {
    neem = [stand];
    expect((await totVoorstellen()).tekst()).toContain(melding);
  });

  it('een functie die niet start laat je niet een minuut wachten', async () => {
    net.invoke.mockResolvedValue({ error: new Error('404') });
    neem = [{ stand: 'bezig' }];
    expect((await totVoorstellen()).tekst()).toContain('Splitsen lukte niet.');
  });
});

describe('wachten', () => {
  it('toont dat er iets gebeurt, en kijkt door tot het klaar is', async () => {
    vi.useFakeTimers();
    neem = [{ stand: 'bezig' }, { stand: 'klaar', voorstel: VOORSTEL }];
    const scherm = await totVoorstellen();
    expect(scherm.tekst()).toContain('Je tekst wordt gesplitst');
    expect(scherm.tekst()).not.toContain('Doelcoach');
    await act(async () => vi.advanceTimersByTimeAsync(2100));
    expect(document.querySelectorAll('[role="switch"]')).toHaveLength(3);
  });

  it('wie stopt, krijgt het late antwoord niet alsnog in beeld', async () => {
    vi.useFakeTimers();
    neem = [{ stand: 'bezig' }, { stand: 'klaar', voorstel: VOORSTEL }];
    const scherm = await totVoorstellen();
    await scherm.klik('Stoppen, ik doe het zelf');
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(document.querySelectorAll('[role="switch"]')).toHaveLength(0);
    expect(scherm.knoppen()).toContain('Splits met AI');
  });
});
