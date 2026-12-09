import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { genereerVapidSleutelpaar } from '../../src/modules/notifications/webpush-crypto';
import { scrubContext } from '../../supabase/functions/_shared/observability/scrub';

/**
 * Twee beloftes van de notificatiejob, allebei op de naad — QS8-688:
 *
 * 1. **Hij antwoordt binnen de wandklok, hoe groot de lus ook is.** 📏 Op
 *    17-11-2026 om 04:02 deed hij ≈ 194 s over 1.200 profielen, één tegelijk,
 *    en kreeg hij `shutdown`; `notificaties.yml` gaf na 120 s op. Een afgekapte
 *    run geeft geen antwoord en dus geen telling.
 * 2. **Wat hij parallel doet, verstuurt niets dubbel.** Een dubbele rollover is
 *    onschadelijk; een herinnering die twee keer op iemands telefoon verschijnt
 *    niet. De rem is de rij in `notifications_sent` die vóór het versturen
 *    geschreven wordt, met de unieke indexen uit 0053. Dat is een eigenschap
 *    van het gehéél (regel 18, vraag 1): de functie die de rij schrijft, de
 *    index die weigert en de lus die nu parallel loopt, zijn elk apart
 *    correct, en alleen samen houden ze een dubbele push tegen.
 *
 * ⚠️ **De échte handler, met een nagemaakte database, `fetch` en klok.** Elk
 *    verzoek duurt 50 ms op een nagemaakte `setTimeout`; verzoeken die
 *    tegelijk lopen, duren samen ook 50 ms. De nagemaakte `notifications_sent`
 *    gedraagt zich als de twee partiële unieke indexen (📏 op productie
 *    nagelezen met `pg_indexes`, 17-11-2026) en geeft `23505` bij een botsing,
 *    zoals PostgREST. Of de échte PostgREST-aanroepen kloppen, toetst
 *    `tests/rls/` en `npm run edge:types:controle`.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd**, per grendel apart
 *    (📏 17-11-2026, telkens één mutatie en daarna teruggezet):
 *
 *    1. `PROFIELBUDGET_MS` op `Infinity` → "antwoordt binnen de wandklok" en
 *       "zegt dat hij niet volledig was" rood. Dat is de bug zelf.
 *    2. `PROFIELEN_TEGELIJK` op 1 → alleen "houdt de gelijktijdigheid
 *       begrensd" rood.
 *    3. In `profielenVanafWillekeurigePlek()` het `tot`-bereik weggelaten →
 *       "ziet elk profiel precies één keer" rood, en beide remtoetsen (een deel
 *       van de profielen krijgt niets).
 *    4. `volledig` uit de uitvoer gehaald → "zegt dat hij niet volledig was",
 *       "ziet elk profiel precies één keer" en de eerste remtoets rood
 *       (`notificaties.yml` leest dat veld).
 *    5. In `stuur()` bij een fout op de insert tóch versturen → alleen
 *       "verstuurt elke melding één keer, ook als twee runs tegelijk…" rood.
 *       Dat is de rem. ⚠️ Met twee willekeurige startplekken in plaats van één
 *       vaste blijft die toets bij deze mutatie **groen** — gemeten, en de
 *       reden dat de startplek daar vastgezet wordt.
 *    6. `alVerstuurd()` altijd `false` → alles groen, en dat is de bedoeling:
 *       de vraag vooraf is een besparing, de index is de rem.
 *    7. (QS8-691) `push_tokens!inner(user_id)` vervangen door
 *       `push_tokens(user_id)`, en apart de embed helemaal weggehaald → allebei
 *       twee tests rood: "slaat een profiel zonder token over…" en "leest de
 *       tokens vers: een token dat na de pagina verhuisd is, krijgt niets"
 *       (nagemeten bij de review van de batch, 17-11-2026).
 *    8. (QS8-691) In `bladerOpSleutel()` weer op offset gebladerd → alleen
 *       "slaat niemand over als tokens tíjdens de run verdwijnen" rood.
 *    9. QS8-690: elke grendel apart gebroken, 📏 gemeten op 18-11-2026 op de
 *       suite zoals hij nu staat (64 toetsen in dit bestand en
 *       `webpush-verzenden.test.ts` samen). Per mutatie het aantal rode
 *       toetsen; "alleen" staat er alleen waar het er precies één is.
 *       - `abonnementFout()` noemt elke worp `ongeldig` → 4: de drie "maakt …
 *         een mislukking"-toetsen en "wist niets als WebCrypto stuk is voor
 *         één abonnement…".
 *       - geen onderbreker → 8, waaronder "wist niets als elk abonnement van de
 *         run ongeldig is" en beide alarmtoetsen van de onderbreker.
 *       - delete alleen op `token` → 5: elke toets die de filters van een
 *         delete vergelijkt ("wist precies…" ×2, "wist hoogstens drie…",
 *         "een verdwenen abonnement met drie meldingen…", "meldt geen
 *         _ongeldig-alarm bij normaal verloop…").
 *       - elke uitkomst behalve `bezorgd` wist → 11, waaronder de vijf "wist
 *         niets…"-toetsen.
 *       - de `weg`-tak in `stuurWeb()` ook voor `ongeldig` laten gelden
 *         (`status === 'weg' || status === 'ongeldig'`) → 8,
 *         waaronder "wist niets als elk abonnement van de run ongeldig is".
 *       - de payloadgrens vóór de abonnementstoets → alleen "toetst het
 *         abonnement vóór de grens op de payload".
 *       - `ligtOpP256()` uitgezet → alleen "ziet een punt dat niet op de curve
 *         ligt als ongeldig zonder importKey…". ⚠️ Zonder die toets bleef alles
 *         groen, want Node's `importKey()` vangt het punt wél; in Deno niet.
 *       - plafond op 1000 → 6: de drie plafondtoetsen en de drie plafondalarmen.
 *       - een `ongetoetst` mislukt telt toch mee → 2: "telt een mislukking …
 *         niet als bewijs" en "…voor elk abonnement stuk is".
 *       - de logregel van de onderbreker weg → alleen de onderbreker-toets.
 *       - de URL in de foutreden → alleen "zet geen endpoint in de reden…".
 *       - uitkomsten tellen in plaats van rijen → alleen "weegt rijen…".
 *       - de `isWeg()`-overslag weg → alleen "een verdwenen abonnement met
 *         drie meldingen…".
 *       - de code van het onderbreker-alarm veranderd, of `ALARM_VANAF` op 1000
 *         → alleen "meldt webpush_alles_ongeldig…".
 *       - `ALARM_VANAF` op 1 → alleen "meldt niets naar Sentry … bij twee…".
 *       - `meldPlafond()` niet aangeroepen, één code voor beide bronnen, of een
 *         code die `scrubContext()` niet doorlaat → telkens 3: de twee "meldt
 *         webpush_wisplafond_…"-toetsen en "geeft de twee plafondalarmen…".
 *       - de bron in `ruimOngeldigeOp()` op `weg` gezet → 3: "meldt
 *         webpush_wisplafond_ongeldig…", "geeft de twee plafondalarmen…" en
 *         "meldt geen _ongeldig-alarm bij normaal verloop…".
 *       - één foutmelding voor beide bronnen → alleen "geeft de twee
 *         plafondalarmen elk een eigen foutmelding…".
 *       - één gedeelde teller voor beide bronnen (de vorm van vóór de derde
 *         batch-review) → 2: "geeft weg een eigen plafond…" en "meldt geen
 *         _ongeldig-alarm bij normaal verloop…".
 *       - `isPushdienst()` ná `maakPakket()` → alleen "toetst het endpoint vóór
 *         het versleutelen…".
 *       - `redirect: 'manual'` weg → alleen "volgt geen redirect…".
 */

type Afhandelaar = (verzoek: Request) => Response | Promise<Response>;

const VERZOEK_MS = 50;

interface WebRij {
  token: string;
  platform: 'web';
  p256dh: string;
  auth: string;
}

interface Verzonden {
  user_id: string;
  kind: string;
  local_date: string;
  ref_id: string | null;
  id: string;
}

/** De stand van de nagemaakte wereld voor één test. */
const wereld = {
  profielen: [] as string[],
  /** Profielen met een toestel (een rij in `push_tokens`). */
  metToken: new Set<string>(),
  /** Daarvan: wie één voltooiing heeft die op zijn oordeel wacht. */
  metWerk: new Set<string>(),
  /**
   * Wie zijn token kwijtraakt ná het ophalen van zijn pagina en vóór
   * `apparatenVan()`: het toestel is intussen aan een ander account gekoppeld.
   */
  verhuisd: new Set<string>(),
  /**
   * Als `true`, verdwijnt een token zodra hij gelezen is — zoals `stuurWeb()`
   * een verlopen abonnement wist. De lijst "profielen met een token" krimpt dan
   * tíjdens de run.
   */
  wisNaLezen: false,
  verzonden: [] as Verzonden[],
  /** Elke push die bij Expo aankwam: het token. */
  pushes: [] as string[],
  /** Web-abonnementen per profiel; wie hier staat, heeft géén iOS-toestel. */
  web: new Map<string, WebRij[]>(),
  /** Wat de pushdienst per endpoint antwoordt; zonder rij 201. */
  webAntwoord: new Map<string, number>(),
  /** Elke `delete` op `push_tokens`, met zijn filters. */
  gewist: [] as Record<string, unknown>[],
  /** De omgeving van de functie (`Deno.env`). */
  omgeving: {} as Record<string, string>,
  /** Hoeveel voltooiingen elk profiel met werk te beoordelen heeft — één melding per stuk. */
  werk: 1,
  /** Elk verzoek aan een web-pushdienst: het endpoint. */
  webpushes: [] as string[],
  /** De `code` van elke `meld()` naar Sentry. */
  alarmen: [] as string[],
  /** De foutmelding van elke `meld()` — waarop Sentry groepeert. */
  alarmteksten: [] as string[],
  gezien: [] as string[],
  tegelijk: 0,
  hoogste: 0,
};

function werkt(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Een keten die alles aanneemt en na `VERZOEK_MS` met `uitslag` antwoordt. */
function keten(uitslag: () => unknown): unknown {
  const doe = async () => { await werkt(VERZOEK_MS); return uitslag(); };
  const p: unknown = new Proxy(() => p, {
    get: (_t, k) => {
      if (k === 'then') return (a: (r: unknown) => void, b: (e: unknown) => void) => doe().then(a, b);
      if (k === 'single' || k === 'maybeSingle') return () => doe().then((r) => ({ ...(r as object), data: null }));
      return () => p;
    },
    apply: () => p,
  });
  return p;
}

const leeg = () => ({ data: [], error: null, count: 0 });

function profielenQuery() {
  const filters: ((id: string) => boolean)[] = [];
  // ⚠️ `push_tokens!inner(…)` in de select laat alleen profielen met een token
  //    door, zoals PostgREST dat doet (QS8-691). Zonder `!inner` komen ze allemaal.
  let alleenMetToken = false;
  let van = 0;
  let tot = Number.POSITIVE_INFINITY;
  const q = {
    select: (kolommen: string) => { alleenMetToken = /push_tokens!inner\(/.test(kolommen); return q; },
    gte: (_k: string, w: string) => { filters.push((id) => id >= w); return q; },
    gt: (_k: string, w: string) => { filters.push((id) => id > w); return q; },
    lt: (_k: string, w: string) => { filters.push((id) => id < w); return q; },
    order: () => q,
    range: (a: number, b: number) => { van = a; tot = b; return q; },
    limit: (n: number) => { van = 0; tot = n - 1; return q; },
    then: async (klaar: (r: unknown) => void) => {
      await werkt(VERZOEK_MS);
      const data = wereld.profielen
        .filter((id) => !alleenMetToken || wereld.metToken.has(id))
        .filter((id) => filters.every((f) => f(id)))
        .slice(van, tot + 1).map((id) => ({
        id,
        tz: 'Europe/Amsterdam',
        week_start_day: 1,
        reminder_enabled: false,
        reminder_time: null,
        reminder_tone: null,
        locale: 'nl',
        notify_approval_request: true,
        notify_approval_received: true,
        notify_cycle_summary: true,
        notify_commitment_witness: true,
        quiet_from: null,
        quiet_to: null,
      }));
      return klaar({ data, error: null });
    },
  };
  return q;
}

/** `push_tokens`: één iOS-toestel voor wie werk heeft; de teller voor gelijktijdigheid. */
function tokensQuery() {
  let wie = '';
  let wissen = false;
  const filters: Record<string, unknown> = {};
  const q = {
    select: () => q,
    delete: () => { wissen = true; return q; },
    eq: (k: string, w: string) => { filters[k] = w; if (k === 'user_id') wie = w; return q; },
    then: async (klaar: (r: unknown) => void) => {
      if (wissen) {
        await werkt(VERZOEK_MS);
        wereld.gewist.push({ ...filters });
        return klaar({ data: null, error: null });
      }
      wereld.gezien.push(wie);
      wereld.tegelijk += 1;
      wereld.hoogste = Math.max(wereld.hoogste, wereld.tegelijk);
      await werkt(VERZOEK_MS);
      wereld.tegelijk -= 1;
      const ios = [{ token: `ExponentPushToken[${wie}]`, platform: 'ios', p256dh: null, auth: null }];
      const data = wereld.metToken.has(wie) && !wereld.verhuisd.has(wie) ? (wereld.web.get(wie) ?? ios) : [];
      if (wereld.wisNaLezen) wereld.metToken.delete(wie);
      return klaar({ data, error: null });
    },
  };
  return q;
}

/**
 * `notifications_sent`, met de twee partiële unieke indexen uit 0053:
 * `(user_id, kind, local_date) where ref_id is null` en
 * `(user_id, kind, ref_id) where ref_id is not null`.
 */
function verzondenQuery() {
  const eq: Record<string, unknown> = {};
  let rij: Omit<Verzonden, 'id'> | null = null;
  let wissen = false;
  const sleutel = (r: Omit<Verzonden, 'id'>) =>
    r.ref_id === null ? `${r.user_id}|${r.kind}|d|${r.local_date}` : `${r.user_id}|${r.kind}|r|${r.ref_id}`;
  const voer = async () => {
    await werkt(VERZOEK_MS);
    if (wissen) {
      wereld.verzonden = wereld.verzonden.filter((v) => v.id !== eq.id);
      return { data: null, error: null };
    }
    if (rij !== null) {
      const nieuw = rij;
      if (wereld.verzonden.some((v) => sleutel(v) === sleutel(nieuw))) {
        return { data: null, error: { code: '23505', message: 'duplicate key value' } };
      }
      const id = `n${wereld.verzonden.length}-${Math.random()}`;
      wereld.verzonden.push({ ...nieuw, id });
      return { data: { id }, error: null };
    }
    const count = wereld.verzonden.filter((v) =>
      Object.entries(eq).every(([k, w]) => (v as unknown as Record<string, unknown>)[k] === w)).length;
    return { data: null, error: null, count };
  };
  const q = {
    select: () => q,
    insert: (r: Omit<Verzonden, 'id'>) => { rij = { ...r }; return q; },
    delete: () => { wissen = true; return q; },
    eq: (k: string, w: unknown) => { eq[k] = w; return q; },
    is: (k: string, w: unknown) => { eq[k] = w; return q; },
    single: () => voer(),
    then: (a: (r: unknown) => void, b: (e: unknown) => void) => voer().then(a, b),
  };
  return q;
}

/**
 * Het slot van QS8-835 (`neem_uurjob_slot`, 0345). Standaard vrij; de toets
 * *een tweede run tegelijk doet niets* zet het dicht.
 */
let slotVrij = true;
/** Een fout van de slot-RPC (QS8-842); `null` is geen fout. */
let slotFout: { code: string; message: string } | null = null;
/** De slot-RPC antwoordt nooit (QS8-842, L1). */
let slotHangt = false;

async function rpc(naam: string, args: Record<string, unknown>) {
  if (naam === 'neem_uurjob_slot' && slotHangt) return new Promise<never>(() => {});
  if (naam === 'neem_uurjob_slot') return slotFout ? { data: null, error: slotFout } : { data: slotVrij, error: null };
  await werkt(VERZOEK_MS);
  const wie = String(args.p_user_id ?? '');
  if (naam === 'te_beoordelen_voor' && wereld.metWerk.has(wie)) {
    const rijen = Array.from({ length: wereld.werk }, (_, i) => ({
      completion_id: i === 0 ? `voltooiing-van-${wie}` : `voltooiing-van-${wie}-${i}`,
      owner_name: 'Buddy',
    }));
    return { data: rijen, error: null };
  }
  return { data: [], error: null };
}

/**
 * `meld()` naar Sentry, vastgelegd op zijn `code`. Zonder deze nep zijn de
 * alarmen van de opruiming niet te toetsen: 📏 tweede batch-review op QS8-690,
 * `meld(...)` weghalen of `ALARM_VANAF` op 1000 liet alles groen.
 */
vi.mock('../../supabase/functions/_shared/melden.ts', () => ({
  meld: async (fout: unknown, _waar: string, extra: Record<string, unknown> = {}) => {
    // ⚠️ Vastgelegd zoals Sentry hem krijgt: ná `scrubContext()`. Een code die
    //    de schoonmaak niet doorlaat, komt hier als `[weggelaten]` aan en wordt
    //    dus rood in de toetsen die op de code letten.
    wereld.alarmen.push(String(scrubContext(extra).code));
    wereld.alarmteksten.push(fout instanceof Error ? fout.message : String(fout));
    return 'verstuurd';
  },
}));

vi.mock('jsr:@supabase/supabase-js@2', () => ({
  createClient: () => ({
    from: (tabel: string) => {
      if (tabel === 'profiles') return profielenQuery();
      if (tabel === 'push_tokens') return tokensQuery();
      if (tabel === 'notifications_sent') return verzondenQuery();
      return keten(leeg);
    },
    rpc,
  }),
}));

async function expo(url: string, init: { body: string }): Promise<Response> {
  await werkt(VERZOEK_MS);
  if (!url.startsWith('https://exp.host/')) {
    wereld.webpushes.push(url);
    return new Response(null, { status: wereld.webAntwoord.get(url) ?? 201 });
  }
  for (const b of JSON.parse(init.body) as { to: string }[]) wereld.pushes.push(b.to);
  return new Response('{"data":[]}', { status: 200 });
}

function serviceRoleToken(): string {
  const deel = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${deel({ alg: 'HS256' })}.${deel({ role: 'service_role' })}.x`;
}

/** Eén handler per test: `Deno.serve()` draait op moduleniveau, dus maar één keer per import. */
let dezeTest: Afhandelaar | undefined;

async function handler(): Promise<Afhandelaar> {
  if (dezeTest !== undefined) return dezeTest;
  let gevangen: Afhandelaar | undefined;
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (k: string) => (k === 'SUPABASE_URL' ? 'https://proef.supabase.co' : wereld.omgeving[k]) },
    serve: (a: Afhandelaar) => {
      gevangen = a;
      return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
    },
  };
  const naam = 'notificaties';
  await import(`../../supabase/functions/${naam}/index.ts`);
  if (gevangen === undefined) throw new Error('notificaties gaf geen handler aan Deno.serve');
  dezeTest = gevangen;
  return gevangen;
}

function profielen(n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const hex = (i * 2654435761 % 2 ** 32).toString(16).padStart(8, '0');
    return `${hex}-0000-4000-8000-${i.toString(16).padStart(12, '0')}`;
  }).sort();
}

/**
 * Zet `n` profielen klaar. Elk `elkeMetToken`-de heeft een toestel, en van die
 * heeft elk `elkeMetWerk`-de een melding tegoed.
 */
function zetKlaar(n: number, elkeMetToken: number, elkeMetWerk = 1): void {
  wereld.profielen = profielen(n);
  const metToken = wereld.profielen.filter((_, i) => i % elkeMetToken === 0);
  wereld.metToken = new Set(metToken);
  wereld.metWerk = new Set(metToken.filter((_, i) => i % elkeMetWerk === 0));
}

/** Draait `runs` aanroepen van de handler tegelijk en wacht ze allemaal af. */
async function draai(runs = 1) {
  const h = await handler();
  const start = Date.now();
  let open = runs;
  const lopend = Array.from({ length: runs }, () =>
    Promise.resolve(h(new Request('https://proef.supabase.co/functions/v1/notificaties', {
      method: 'POST',
      headers: { Authorization: `Bearer ${serviceRoleToken()}` },
    }))).finally(() => { open -= 1; }));
  while (open > 0) await vi.advanceTimersByTimeAsync(50);
  const antwoorden = await Promise.all(lopend);
  const bodies = await Promise.all(antwoorden.map((a) => a.json() as Promise<Record<string, unknown>>));
  return { statussen: antwoorden.map((a) => a.status), bodies, duur: Date.now() - start };
}

beforeEach(() => {
  vi.resetModules();
  dezeTest = undefined;
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(new Date('2026-11-17T04:02:00Z'));
  slotVrij = true;
  slotFout = null;
  slotHangt = false;
  vi.stubGlobal('fetch', expo);
  Object.assign(wereld, {
    profielen: [], metToken: new Set(), metWerk: new Set(), verhuisd: new Set(), wisNaLezen: false, verzonden: [], pushes: [], gezien: [], tegelijk: 0, hoogste: 0,
    web: new Map(), webAntwoord: new Map(), gewist: [], omgeving: {}, werk: 1, webpushes: [], alarmen: [], alarmteksten: [],
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (globalThis as { Deno?: unknown }).Deno;
});

/**
 * QS8-846 (0349): wat de handler aan `sluitVenster()` meegeeft. De échte functie
 * draait door; dit legt alleen vast dát hij met `volledig` van deze run wordt
 * aangeroepen. `vi.hoisted`, want `vi.resetModules()` maakt per test een nieuwe
 * module en dus een nieuwe nabootsing.
 */
const vensters = vi.hoisted(() => [] as { job: string; volledig: boolean }[]);
vi.mock('../../supabase/functions/_shared/uurvenster/index.ts', async (echt) => {
  // ⚠️ Het type van de bron in `src/` en niet van de Edge-kopie: die importeert sinds
  //    QS8-871 `../termijn/index.ts`, en een `.ts`-extensie trekt `tsc` de Deno-code in.
  const mod = await echt<typeof import('../../src/shared/uurvenster')>();
  return {
    ...mod,
    sluitVenster: (...args: Parameters<typeof mod.sluitVenster>) => {
      vensters.push({ job: args[1], volledig: args[2] });
      return mod.sluitVenster(...args);
    },
  };
});

describe('het uurvenster van QS8-846: alleen een volledige run sluit zijn uur', () => {
  beforeEach(() => { vensters.length = 0; });

  it('sluit het venster na een volledige run', async () => {
    zetKlaar(40, 1, 1);
    const { bodies } = await draai();
    expect(bodies[0]?.volledig).toBe(true);
    expect(vensters).toEqual([{ job: 'notificaties', volledig: true }]);
  });

  it('laat het venster open na een afgekapte run, zodat het uur een herkansing krijgt', async () => {
    zetKlaar(20_000, 1, 10);
    const { bodies } = await draai();
    expect(bodies[0]?.volledig).toBe(false);
    expect(vensters).toEqual([{ job: 'notificaties', volledig: false }]);
  });

  it('raakt het venster niet aan als het slot bezet is', async () => {
    slotVrij = false;
    zetKlaar(40, 1, 1);
    await draai();
    expect(vensters).toEqual([]);
  });
});

describe('de notificatiejob op de naad tussen de profielenlus en de wandklok', () => {
  it('antwoordt binnen de wandklok, ook bij 20.000 profielen met een token', async () => {
    zetKlaar(20_000, 1, 10);
    const { statussen, bodies, duur } = await draai();

    expect(statussen).toEqual([200]);
    expect(bodies[0]?.ok).toBe(true);
    // 📏 De gedocumenteerde wandkloklimiet is 150 s; productie kapte af op ≈ 194 s.
    expect(duur).toBeLessThan(150_000);
  });

  it('zegt dat hij niet volledig was als het budget op is', async () => {
    zetKlaar(20_000, 1, 10);
    const { bodies } = await draai();

    expect(bodies[0]?.volledig).toBe(false);
    expect(wereld.gezien.length).toBeLessThan(20_000);
    expect(bodies[0]?.profielen).toBe(wereld.gezien.length);
  });

  it('ziet elk profiel met een token precies één keer als het budget ruim is', async () => {
    zetKlaar(450, 1, 3);
    const { bodies } = await draai();

    expect(bodies[0]?.volledig).toBe(true);
    expect(bodies[0]?.profielen).toBe(450);
    expect([...wereld.gezien].sort()).toEqual(wereld.profielen);
  });

  it('houdt de gelijktijdigheid begrensd', async () => {
    zetKlaar(450, 1, 3);
    await draai();

    // ⚠️ Een grens en geen vaste waarde: hoe vaak de piek 8 haalt hangt af van hoe snel de
    //    runner de nagemaakte verzoeken afwerkt. Op CI gaf een run 4 (17-11-2026, main
    //    `158c9915`, daarna groen). Wat de belofte eist: nooit meer dan acht, én echt parallel.
    expect(wereld.hoogste).toBeLessThanOrEqual(8);
    expect(wereld.hoogste).toBeGreaterThanOrEqual(2);
  });
});

describe('de rem op dubbel versturen, nu de lus parallel loopt', () => {
  it('verstuurt elke melding één keer, ook als twee runs tegelijk over dezelfde profielen lopen', async () => {
    zetKlaar(300, 1, 3);
    // ⚠️ **Dezelfde startplek voor allebei**, zodat ze in de pas lopen en op
    //    hetzelfde moment bij hetzelfde profiel zijn. Dat is het geval waar
    //    `alVerstuurd()` niets tegen kan — beide vragen zien nog geen rij — en
    //    dus het enige geval dat de index als rem toetst. Met twee willekeurige
    //    startplekken komt de tweede run meestal pas langs als de rij er al
    //    staat, en dan bewijst deze test alleen de vraag vooraf.
    vi.spyOn(crypto, 'randomUUID').mockReturnValue('80000000-0000-4000-8000-000000000000');
    const { bodies } = await draai(2);

    const verwacht = [...wereld.metWerk].map((id) => `ExponentPushToken[${id}]`).sort();
    expect(bodies.every((b) => b.volledig === true)).toBe(true);
    expect([...wereld.pushes].sort()).toEqual(verwacht);
    expect(wereld.verzonden).toHaveLength(wereld.metWerk.size);
  });

  it('verstuurt niets opnieuw in de run erna', async () => {
    zetKlaar(300, 1, 3);
    await draai();
    const naEen = wereld.pushes.length;
    await draai();

    expect(naEen).toBe(wereld.metWerk.size);
    expect(wereld.pushes).toHaveLength(naEen);
  });
});

describe('alleen profielen met een token komen langs — QS8-691', () => {
  it('slaat een profiel zonder token over en ziet elk profiel met een token één keer', async () => {
    // 📏 De verhouding van productie op 17-11-2026: 16 van 1.332.
    zetKlaar(1_332, 83);
    const { bodies } = await draai();

    expect(wereld.metToken.size).toBe(17);
    expect([...wereld.gezien].sort()).toEqual([...wereld.metToken].sort());
    expect(bodies[0]?.profielen).toBe(wereld.metToken.size);
    expect(bodies[0]?.zonderToken).toBe(0);
    expect(bodies[0]?.volledig).toBe(true);
  });

  it('stuurt nog steeds elke melding die openstaat, en geen tweede', async () => {
    zetKlaar(1_332, 83);
    await draai();

    const verwacht = [...wereld.metWerk].map((id) => `ExponentPushToken[${id}]`).sort();
    expect([...wereld.pushes].sort()).toEqual(verwacht);
  });

  it('leest de tokens vers: een token dat na de pagina verhuisd is, krijgt niets', async () => {
    // ⚠️ De reden dat `push_tokens!inner(user_id)` alleen filtert en de tokens
    //    niet meeneemt (security-review op QS8-688, Laag 4). Een pagina kan
    //    tientallen seconden oud zijn als hij aan de beurt is.
    zetKlaar(1_332, 83);
    const weg = [...wereld.metWerk].slice(0, 5);
    for (const id of weg) wereld.verhuisd.add(id);
    const { bodies } = await draai();

    for (const id of weg) expect(wereld.pushes).not.toContain(`ExponentPushToken[${id}]`);
    expect(bodies[0]?.zonderToken).toBe(weg.length);
  });

  it('slaat niemand over als tokens tíjdens de run verdwijnen', async () => {
    // ⚠️ Security-review op QS8-691. De lijst is "profielen met een token", en
    //    die krimpt terwijl de job erdoor bladert. Met een offset schuift de
    //    volgende pagina dan op en valt er per pagina één profiel buiten,
    //    terwijl de run `volledig: true` zegt. Meer dan één pagina (200) nodig.
    zetKlaar(1_000, 1, 1_000);
    wereld.wisNaLezen = true;
    const alleMetToken = [...wereld.metToken].sort();
    const { bodies } = await draai();

    expect(bodies[0]?.volledig).toBe(true);
    expect([...wereld.gezien].sort()).toEqual(alleMetToken);
  });
});

// Een geldig P-256-punt en een geheim van 16 octetten (zie webpush-verzenden.test.ts).
const P256DH = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const AUTH = 'BTBZMqHH6r4Tts7J_aSIgg';
const NIET_OP_DE_CURVE = 'B' + 'A'.repeat(86);

/** Eén profiel per abonnement, elk met werk (`wereld.werk` meldingen) en één web-abonnement. */
async function zetWebKlaar(p256dhs: readonly string[]): Promise<WebRij[]> {
  zetKlaar(p256dhs.length, 1, 1);
  const paar = await genereerVapidSleutelpaar();
  wereld.omgeving = {
    EXPO_PUBLIC_VAPID_PUBLIC_KEY: paar.publiek,
    VAPID_PRIVATE_KEY: paar.prive,
    VAPID_SUBJECT: 'mailto:test@example.com',
  };
  return wereld.profielen.map((id, i) => {
    const rij: WebRij = {
      token: `https://fcm.googleapis.com/fcm/send/${id}`, platform: 'web', p256dh: p256dhs[i] ?? P256DH, auth: AUTH,
    };
    wereld.web.set(id, [rij]);
    return rij;
  });
}

/**
 * QS8-690, batch-review 17-11-2026 — welke uitkomst van een web push een rij in
 * `push_tokens` kost, op de naad in `stuurWeb()`.
 *
 * ⚠️ **De belofte: `mislukt` wist niets, `weg` en `ongeldig` elk precies één
 *    rij, en een run waarin álles `ongeldig` is wist niets.** De beslissing per
 *    uitkomst staat onder test in `webpush-verzenden.test.ts`; wat ermee
 *    gebeurt, staat in de Edge Function, en daar draaide tot nu geen enkele test.
 *    📏 `if (uitkomst.status !== 'bezorgd')` vóór de delete bleef groen in de
 *    hele suite.
 */
describe('web push: wat een rij in push_tokens kost — QS8-690', () => {
  const filtersVan = (rij: WebRij) => ({ token: rij.token, p256dh: rij.p256dh, auth: rij.auth });

  it('wist niets bij een storing van de pushdienst', async () => {
    const rijen = await zetWebKlaar([P256DH, P256DH, P256DH]);
    for (const rij of rijen) wereld.webAntwoord.set(rij.token, 500);
    await draai();

    expect(wereld.gewist).toEqual([]);
  });

  it('wist niets bij een kapotte VAPID-sleutel', async () => {
    await zetWebKlaar([P256DH, P256DH, P256DH]);
    wereld.omgeving.VAPID_PRIVATE_KEY = 'onzin';
    await draai();

    expect(wereld.gewist).toEqual([]);
  });

  it('wist precies het verdwenen abonnement, op endpoint én sleutels', async () => {
    const rijen = await zetWebKlaar([P256DH, P256DH, P256DH]);
    wereld.webAntwoord.set(rijen[1]!.token, 410);
    await draai();

    expect(wereld.gewist).toEqual([filtersVan(rijen[1]!)]);
  });

  it('wist precies het ongeldige abonnement als de run ook bruikbare zag', async () => {
    const rijen = await zetWebKlaar([P256DH, NIET_OP_DE_CURVE, P256DH]);
    await draai();

    expect(wereld.gewist).toEqual([filtersVan(rijen[1]!)]);
  });

  it('wist niets als elk abonnement van de run ongeldig is — de stroomonderbreker', async () => {
    await zetWebKlaar([NIET_OP_DE_CURVE, NIET_OP_DE_CURVE, NIET_OP_DE_CURVE]);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await draai();

    expect(wereld.gewist).toEqual([]);
    expect(log.mock.calls.map((c) => String(c[0]))).toContainEqual(expect.stringContaining('niets opgeruimd'));
  });

  it('wist niets als WebCrypto stuk is voor één abonnement terwijl de rest bezorgd wordt', async () => {
    // ⚠️ **Dit is de toets op `abonnementFout()` en niet op de onderbreker.**
    //    Is WebCrypto voor álle rijen stuk, dan springt de onderbreker en blijft
    //    de toets hieronder groen, ook als `abonnementFout()` elke worp weer
    //    `ongeldig` noemt (📏 gemeten bij de ijking, 17-11-2026). Hier wordt de
    //    andere rij bezorgd, dus alleen de toets zelf houdt de delete tegen.
    const ander = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const rauw = new Uint8Array(await crypto.subtle.exportKey('raw', ander.publicKey));
    const kapot = Buffer.from(rauw).toString('base64url');
    await zetWebKlaar([P256DH, kapot, P256DH]);
    const echt = crypto.subtle.importKey.bind(crypto.subtle);
    vi.spyOn(crypto.subtle, 'importKey').mockImplementation(((...args: Parameters<typeof echt>) => {
      const [formaat, data] = args;
      if (formaat === 'raw' && Buffer.from(data as Uint8Array).equals(Buffer.from(rauw))) {
        return Promise.reject(new TypeError('runtime kapot'));
      }
      return echt(...args);
    }) as typeof crypto.subtle.importKey);
    await draai();

    expect(wereld.gewist).toEqual([]);
  });

  it('wist niets als WebCrypto voor elk abonnement stuk is', async () => {
    await zetWebKlaar([P256DH, NIET_OP_DE_CURVE, P256DH]);
    vi.spyOn(crypto.subtle, 'importKey').mockRejectedValue(new TypeError('runtime kapot'));
    await draai();

    expect(wereld.gewist).toEqual([]);
  });

  it('wist hoogstens drie rijen per run, ook als een fout bijna elk abonnement ongeldig maakt', async () => {
    // ⚠️ **De les van de security-review op het herstel.** 📏 Een
    //    `vanBase64url()` zonder `-`/`_`-vertaling maakt ≈ 96% van de abonnementen
    //    ongeldig en laat de rest heel: de onderbreker springt dan niet, dit
    //    plafond houdt het klein.
    const rijen = await zetWebKlaar([P256DH, ...Array.from({ length: 6 }, () => NIET_OP_DE_CURVE)]);
    await draai();

    expect(wereld.gewist).toHaveLength(3);
    for (const filter of wereld.gewist) expect(rijen.slice(1).map(filtersVan)).toContainEqual(filter);
  });

  it('wist hoogstens drie verdwenen abonnementen per run', async () => {
    const rijen = await zetWebKlaar([P256DH, P256DH, P256DH, P256DH, P256DH]);
    for (const rij of rijen) wereld.webAntwoord.set(rij.token, 410);
    await draai();

    expect(wereld.gewist).toHaveLength(3);
  });

  it('een verdwenen abonnement met drie meldingen in één run kost één verzoek, één wis en één plek', async () => {
    // ⚠️ Tweede batch-review op QS8-690: `apparaten` wordt één keer per profiel
    //    gelezen en voor elke melding hergebruikt. Zonder `isWeg()` kostte dit
    //    ene abonnement drie verzoeken en drie deletes op één rij.
    wereld.werk = 3;
    const rijen = await zetWebKlaar([P256DH, NIET_OP_DE_CURVE, NIET_OP_DE_CURVE, P256DH]);
    const verdwenen = rijen[0]!;
    wereld.webAntwoord.set(verdwenen.token, 410);
    await draai();

    expect(wereld.webpushes.filter((url) => url === verdwenen.token)).toHaveLength(1);
    expect(wereld.gewist.filter((f) => f.token === verdwenen.token)).toEqual([filtersVan(verdwenen)]);
    expect(wereld.gewist).toHaveLength(3);
    expect(wereld.gewist).toContainEqual(filtersVan(rijen[1]!));
    expect(wereld.gewist).toContainEqual(filtersVan(rijen[2]!));
    expect(wereld.alarmen.filter((c) => c.startsWith('webpush_wisplafond'))).toEqual([]);
    expect(wereld.alarmen).not.toContain('[weggelaten]');
  });
});

describe('de alarmen van de opruiming — QS8-690, tweede batch-review', () => {
  it('meldt webpush_alles_ongeldig als de onderbreker springt bij drie of meer getoetste abonnementen', async () => {
    await zetWebKlaar([NIET_OP_DE_CURVE, NIET_OP_DE_CURVE, NIET_OP_DE_CURVE]);
    await draai();

    expect(wereld.alarmen).toContain('webpush_alles_ongeldig');
  });

  it('meldt niets naar Sentry als de onderbreker springt bij twee getoetste abonnementen', async () => {
    await zetWebKlaar([NIET_OP_DE_CURVE, NIET_OP_DE_CURVE]);
    await draai();

    expect(wereld.gewist).toEqual([]);
    expect(wereld.alarmen).not.toContain('webpush_alles_ongeldig');
  });

  it('meldt webpush_wisplafond_ongeldig, en niet _weg, als het plafond ongeldige rijen tegenhoudt', async () => {
    await zetWebKlaar([P256DH, ...Array.from({ length: 5 }, () => NIET_OP_DE_CURVE)]);
    await draai();

    expect(wereld.alarmen).toContain('webpush_wisplafond_ongeldig');
    expect(wereld.alarmen).not.toContain('webpush_wisplafond_weg');
  });

  it('meldt webpush_wisplafond_weg, en niet _ongeldig, als het plafond verdwenen abonnementen tegenhoudt', async () => {
    const rijen = await zetWebKlaar([P256DH, P256DH, P256DH, P256DH, P256DH]);
    for (const rij of rijen) wereld.webAntwoord.set(rij.token, 410);
    await draai();

    expect(wereld.alarmen).toContain('webpush_wisplafond_weg');
    expect(wereld.alarmen).not.toContain('webpush_wisplafond_ongeldig');
  });

  it('geeft de twee plafondalarmen elk een eigen foutmelding — Sentry groepeert daarop', async () => {
    const rijen = await zetWebKlaar([
      P256DH, P256DH, P256DH, P256DH, P256DH, ...Array.from({ length: 4 }, () => NIET_OP_DE_CURVE),
    ]);
    for (const rij of rijen.slice(1, 5)) wereld.webAntwoord.set(rij.token, 410);
    // Vier `weg` en vier `ongeldig`, elk tegen een eigen plafond van drie:
    // `weg` houdt er één tegen, `ongeldig` ook één. Beide bronnen melden dus.
    await draai();

    const plafond = wereld.alarmteksten.filter((t) => t.startsWith('wisplafond'));
    expect(wereld.alarmen).toEqual(expect.arrayContaining(['webpush_wisplafond_weg', 'webpush_wisplafond_ongeldig']));
    expect(plafond).toHaveLength(2);
    expect(new Set(plafond).size).toBe(2);
  });

  it('meldt geen _ongeldig-alarm bij normaal verloop: drie verdwenen, één ongeldig en één bezorgd', async () => {
    // ⚠️ Derde batch-review, 📏 nagespeeld door de code-critic: met één gedeelde
    //    teller vulden de drie 410's het plafond, werd de ongeldige rij als
    //    tegengehouden geteld, en ging het alarm voor een kapotte toets af.
    const rijen = await zetWebKlaar([P256DH, P256DH, P256DH, NIET_OP_DE_CURVE, P256DH]);
    for (const rij of rijen.slice(0, 3)) wereld.webAntwoord.set(rij.token, 410);
    await draai();

    expect(wereld.gewist).toHaveLength(4);
    expect(wereld.gewist).toContainEqual({ token: rijen[3]!.token, p256dh: rijen[3]!.p256dh, auth: rijen[3]!.auth });
    expect(wereld.alarmen.filter((c) => c.startsWith('webpush_wisplafond'))).toEqual([]);
    expect(wereld.alarmen).not.toContain('[weggelaten]');
  });

  it('meldt geen plafond als niets werd tegengehouden', async () => {
    await zetWebKlaar([P256DH, NIET_OP_DE_CURVE, P256DH]);
    await draai();

    expect(wereld.alarmen.filter((c) => c.startsWith('webpush_'))).toEqual([]);
    expect(wereld.alarmen).not.toContain('[weggelaten]');
  });
});

/**
 * QS8-124 — de run zegt elke keer of web push kán, ook zonder één abonnement.
 *
 * ⚠️ **De belofte: met nul `push_tokens` is de stand van de VAPID-secrets toch
 *    af te lezen.** Tot dit issue kwam er pas een logregel als een echt
 *    abonnement een melding kreeg, en dan was een fout in de secrets het eerste
 *    dat de gebruiker merkte. Het veld staat in het publieke runlog van
 *    `notificaties.yml`, dus: een stand, nooit een waarde.
 *
 * ⚠️ IJking (06-12-2026, één mutatie per grendel): `webpush` uit het antwoord
 *    gehaald → de eerste drie rood, "meldt niets" groen (die gaat over de log);
 *    de `meld()` bij `onbruikbaar` weg → alleen "zegt onbruikbaar…" rood;
 *    `vapidUitOmgeving()` vervangen door `null` → "aan" en "onbruikbaar" rood.
 */
describe('de stand van web push in het antwoord — QS8-124', () => {
  it('zegt ontbreekt zonder secrets, ook zonder één token', async () => {
    zetKlaar(3, 1);
    const { bodies } = await draai();
    expect(bodies[0]?.webpush).toBe('ontbreekt');
  });

  it('zegt aan met een paar dat bij elkaar hoort, zonder web-abonnement', async () => {
    zetKlaar(3, 1);
    const paar = await genereerVapidSleutelpaar();
    wereld.omgeving = {
      EXPO_PUBLIC_VAPID_PUBLIC_KEY: paar.publiek,
      VAPID_PRIVATE_KEY: paar.prive,
      VAPID_SUBJECT: 'mailto:test@example.com',
    };
    const { bodies } = await draai();
    expect(bodies[0]?.webpush).toBe('aan');
  });

  it('zegt onbruikbaar bij een kapotte privésleutel, en geeft geen waarde terug', async () => {
    await zetWebKlaar([P256DH]);
    wereld.omgeving.VAPID_PRIVATE_KEY = 'onzin';
    const { bodies } = await draai();
    expect(bodies[0]?.webpush).toBe('onbruikbaar');
    expect(wereld.alarmen).toContain('webpush_vapid_onbruikbaar');
    expect(JSON.stringify(bodies[0])).not.toContain(wereld.omgeving.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '');
  });

  it('meldt niets als er geen sleutels staan: dat is de stand, geen storing', async () => {
    zetKlaar(1, 1);
    const fout = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await draai();
    expect(fout.mock.calls.flat().join(' ')).not.toContain('VAPID-sleutels onbruikbaar');
    expect(wereld.alarmen).not.toContain('webpush_vapid_onbruikbaar');
  });
});

describe('het slot van QS8-835: een tweede run tegelijk doet niets', () => {
  it('antwoordt ok zonder één profiel te zien als het slot bezet is', async () => {
    zetKlaar(40, 1, 1);
    slotVrij = false;
    const { statussen, bodies } = await draai();
    expect(statussen).toEqual([200]);
    expect(bodies[0]).toEqual({ ok: true, overgeslagen: 'loopt_al' });
    expect(wereld.gezien).toEqual([]);
  });

  // ⚠️ QS8-842: een hapering van de slot-RPC is geen vrij slot. Na de uitrol van
  //    0345 bestaat de RPC, en dan is elke fout dicht: geen run, een 503, een melding.
  it('draait niet bij een fout van de slot-RPC, en antwoordt 503 met een melding (QS8-842)', async () => {
    zetKlaar(40, 1, 1);
    slotFout = { code: '57014', message: 'canceling statement due to statement timeout' };
    const { statussen, bodies } = await draai();
    expect(statussen).toEqual([503]);
    expect(bodies[0]).toEqual({ ok: false, error: 'slot_fout' });
    expect(wereld.gezien).toEqual([]);
    expect(wereld.pushes).toEqual([]);
    expect(wereld.alarmen).toEqual(['notificaties_slot_fout']);
  });

  it('draait niet als de slot-RPC niet antwoordt, en geeft na de termijn een 503 (QS8-842, L1)', async () => {
    slotHangt = true;
    zetKlaar(40, 1, 1);
    const { statussen, bodies } = await draai();
    expect(statussen).toEqual([503]);
    expect(bodies[0]).toEqual({ ok: false, error: 'slot_fout' });
    expect(wereld.gezien).toEqual([]);
    expect(wereld.alarmen).toEqual(['notificaties_slot_fout']);
  });

  it('draait zonder slot als de RPC nog niet bestaat (vóór 0345), en meldt dat', async () => {
    zetKlaar(40, 1, 1);
    slotFout = { code: 'PGRST202', message: 'Could not find the function public.neem_uurjob_slot(p_job) in the schema cache' };
    const { statussen, bodies } = await draai();
    expect(statussen).toEqual([200]);
    expect(bodies[0]?.ok).toBe(true);
    expect(wereld.gezien.length).toBeGreaterThan(0);
    expect(wereld.alarmen).toContain('notificaties_slot_onbekend');
  });
});
