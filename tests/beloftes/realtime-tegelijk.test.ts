import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Twee schermen mogen tegelijk naar dezelfde gebeurtenissen luisteren — QS8-940.
 *
 * ⚠️ **Dit draait op de échte supabase-js-client, met alleen de socket vervangen.**
 *    De fout zat in de naad: `volgBeoordelingen()` klopte, supabase-js klopte, en
 *    samen gooiden ze zodra er een tweede scherm gemount was. Een nagebootste
 *    `channel()` had dat niet laten zien, want juist het hergebruik van een
 *    bestaand kanaal is wat er misging.
 *
 * ⚠️ De hele route door de tabbladen staat in `tests/browser/tabbladen.test.ts`.
 *    Die draait 's nachts en in de poort; deze draait in elke `npm test`.
 */

const houder = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../../src/lib/supabase', () => ({ supabase: () => houder.client }));

interface Binding {
  readonly event: string;
  readonly schema: string;
  readonly table: string;
  readonly filter?: string;
}

/** De serverkant van Supabase Realtime, net genoeg: elke join en leave krijgt antwoord. */
class Nepsocket {
  static laatste: Nepsocket | null = null;
  /** Per topic: wat er nu bij de server openstaat. */
  static readonly open = new Map<string, readonly (Binding & { id: number })[]>();
  static readonly joins: (readonly Binding[])[] = [];

  readyState = 0;
  binaryType = 'arraybuffer';
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;

  constructor(readonly url: string) {
    Nepsocket.laatste = this;
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.({});
    }, 0);
  }

  send(ruw: string): void {
    const [joinRef, ref, topic, event, inhoud] = JSON.parse(ruw) as [string, string, string, string, unknown];
    let antwoord: Record<string, unknown> = {};
    if (event === 'phx_join') {
      const gevraagd = (inhoud as { config: { postgres_changes?: Binding[] } }).config.postgres_changes ?? [];
      Nepsocket.joins.push(gevraagd);
      const metId = gevraagd.map((b, i) => ({ ...b, id: i + 1 }));
      Nepsocket.open.set(topic, metId);
      antwoord = { postgres_changes: metId };
    }
    if (event === 'phx_leave') Nepsocket.open.delete(topic);
    setTimeout(() => this.lever([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: antwoord }]), 0);
  }

  private lever(bericht: unknown): void {
    this.onmessage?.({ data: JSON.stringify(bericht) });
  }

  close(): void {
    this.readyState = 3;
    this.onclose?.({ code: 1000, wasClean: true });
  }

  /** De server sluit elk kanaal, zonder dat de client daarom vroeg. */
  static sluitAlles(): void {
    for (const topic of [...Nepsocket.open.keys()]) {
      Nepsocket.open.delete(topic);
      Nepsocket.laatste!.lever([null, null, topic, 'phx_close', {}]);
    }
  }

  /** De server meldt een wijziging aan elk topic dat erom vroeg. */
  static wijziging(event: string, table: string): void {
    for (const [topic, bindingen] of Nepsocket.open) {
      const ids = bindingen.filter((b) => b.event === event && b.table === table).map((b) => b.id);
      if (ids.length === 0) continue;
      const data = { type: event, schema: 'public', table, commit_timestamp: '', columns: [], record: {}, errors: null };
      Nepsocket.laatste!.lever([null, null, topic, 'postgres_changes', { ids, data }]);
    }
  }
}

const even = () => new Promise((klaar) => setTimeout(klaar, 25));

let client: SupabaseClient;

beforeEach(() => {
  Nepsocket.open.clear();
  Nepsocket.joins.length = 0;
  client = createClient('http://localhost:1', 'nep', {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { transport: Nepsocket as never },
  });
  houder.client = client;
});

afterEach(async () => {
  await client.removeAllChannels();
});

type Volg = (cb: () => void, account?: string | null) => () => void;
const A = 'account-a';
const B = 'account-b';

const GEVALLEN: readonly {
  readonly naam: string;
  readonly laad: () => Promise<Volg>;
  readonly bindingen: readonly Binding[];
}[] = [
  {
    naam: 'volgBeoordelingen',
    laad: async () => {
      const { volgBeoordelingen } = await import('../../src/modules/completions/approvals');
      return (cb, account = A) => volgBeoordelingen(account, cb);
    },
    bindingen: [
      { event: 'INSERT', schema: 'public', table: 'completions' },
      { event: 'UPDATE', schema: 'public', table: 'weekly_goals' },
    ],
  },
  {
    naam: 'volgChat',
    laad: async () => {
      const { volgChat } = await import('../../src/modules/buddies/chat');
      return (cb, account = A) => volgChat(account, 'groep-1', cb);
    },
    bindingen: [{ event: 'INSERT', schema: 'public', table: 'chat_messages', filter: 'group_id=eq.groep-1' }],
  },
];

describe.each(GEVALLEN)('$naam: twee schermen tegelijk', ({ laad, bindingen }) => {
  const meld = () => Nepsocket.wijziging(bindingen[0]!.event, bindingen[0]!.table);

  it('een tweede luisteraar gooit niet, en allebei horen ze de wijziging precies één keer', async () => {
    const volg = await laad();
    const een = vi.fn();
    const twee = vi.fn();
    const stopEen = volg(een);
    const stopTwee = volg(twee);
    await even();
    meld();
    expect(een).toHaveBeenCalledTimes(1);
    expect(twee).toHaveBeenCalledTimes(1);

    // Het ene scherm gaat weg; het andere mag daar niets van merken.
    stopEen();
    await even();
    meld();
    expect(een).toHaveBeenCalledTimes(1);
    expect(twee).toHaveBeenCalledTimes(2);

    stopTwee();
    await even();
    expect(client.getChannels()).toHaveLength(0);
    expect(Nepsocket.open.size).toBe(0);
  });

  it('opzeggen en meteen opnieuw luisteren, zoals een effect dat opnieuw draait, blijft live', async () => {
    const volg = await laad();
    const oud = vi.fn();
    const nieuw = vi.fn();
    const stopOud = volg(oud);
    await even();
    stopOud();
    // Zonder wachten: vandaag ruimt `removeChannel()` synchroon op; dit is het vangnet voor een versie die dat niet doet.
    const stopNieuw = volg(nieuw);
    await even();
    meld();
    expect(oud).not.toHaveBeenCalled();
    expect(nieuw).toHaveBeenCalledTimes(1);
    expect(client.getChannels()).toHaveLength(1);

    stopNieuw();
    await even();
    expect(client.getChannels()).toHaveLength(0);
    expect(Nepsocket.open.size).toBe(0);
  });

  it('mount, unmount, mount: er blijft één luisteraar over, en na de laatste geen enkele', async () => {
    const volg = await laad();
    const cb = vi.fn();
    for (let i = 0; i < 3; i++) {
      const stop = volg(cb);
      await even();
      stop();
      stop(); // dubbel opzeggen mag niets kapotmaken
      await even();
      expect(client.getChannels()).toHaveLength(0);
    }
    const stop = volg(cb);
    await even();
    meld();
    expect(cb).toHaveBeenCalledTimes(1);
    expect(client.getChannels()).toHaveLength(1);
    stop();
    await even();
    meld();
    expect(cb).toHaveBeenCalledTimes(1);
    expect(Nepsocket.open.size).toBe(0);
  });

  it('een dubbele opzegging haalt een ander scherm niet weg', async () => {
    const volg = await laad();
    const blijft = vi.fn();
    const stopWeg = volg(vi.fn());
    const stopBlijft = volg(blijft);
    await even();
    stopWeg();
    stopWeg();
    await even();
    meld();
    expect(blijft).toHaveBeenCalledTimes(1);
    stopBlijft();
  });

  it('twee schermen met dezelfde functie zijn twee luisteraars', async () => {
    const volg = await laad();
    const cb = vi.fn();
    const stopEen = volg(cb);
    const stopTwee = volg(cb);
    await even();
    stopEen();
    await even();
    meld();
    expect(cb).toHaveBeenCalledTimes(1);
    stopTwee();
  });

  it('vraagt de server om precies deze gebeurtenissen, en nooit om DELETE (domeinregel 7)', async () => {
    const volg = await laad();
    const stop = volg(vi.fn());
    await even();
    expect(Nepsocket.joins).toEqual([bindingen.map((b) => expect.objectContaining(b))]);
    expect(Nepsocket.joins.flat().map((b) => b.event)).not.toContain('DELETE');
    expect(Nepsocket.joins.flat().map((b) => b.event)).not.toContain('*');
    stop();
  });
});

describe.each(GEVALLEN)('$naam: het account', ({ laad, bindingen }) => {
  it('zonder account gaat er geen kanaal open, en opzeggen kan gewoon', async () => {
    const volg = await laad();
    const stop = volg(vi.fn(), null);
    await even();
    expect(Nepsocket.joins).toEqual([]);
    expect(client.getChannels()).toHaveLength(0);
    stop();
  });

  it('A logt uit en B logt in: het kanaal van A is weg en A hoort niets meer', async () => {
    const volg = await laad();
    const a = vi.fn();
    const b = vi.fn();
    const stops = [volg(a, A), volg(a, A), volg(a, A)];
    await even();
    const vanA = [...Nepsocket.open.keys()];
    for (const stop of stops) stop();
    await even();
    expect(Nepsocket.open.size).toBe(0);

    const stopB = volg(b, B);
    await even();
    Nepsocket.wijziging(bindingen[0]!.event, bindingen[0]!.table);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
    expect([...Nepsocket.open.keys()].filter((topic) => vanA.includes(topic))).toEqual([]);
    stopB();
  });

  it('blijft er toch een luisteraar van A hangen, dan haakt B niet aan bij zijn kanaal', async () => {
    const volg = await laad();
    const stopA = volg(vi.fn(), A);
    await even();
    const vanA = [...Nepsocket.open.keys()];
    const stopB = volg(vi.fn(), B);
    await even();
    stopA();
    await even();
    expect(Nepsocket.open.size).toBe(1);
    expect([...Nepsocket.open.keys()]).not.toEqual(vanA);
    stopB();
  });
});

describe('volgBeoordelingen deelt één kanaal', () => {
  it('drie schermen kosten één realtime-kanaal', async () => {
    const { volgBeoordelingen } = await import('../../src/modules/completions/approvals');
    const stops = [volgBeoordelingen(A, vi.fn()), volgBeoordelingen(A, vi.fn()), volgBeoordelingen(A, vi.fn())];
    await even();
    expect(client.getChannels()).toHaveLength(1);
    expect(Nepsocket.joins).toHaveLength(1);
    for (const stop of stops) stop();
    await even();
    expect(client.getChannels()).toHaveLength(0);
  });
});

/** Elk bronbestand dat zelf een kanaal opent. */
function overtredingen(bestanden: readonly { pad: string; bron: string }[]): string[] {
  return bestanden
    .filter(({ pad, bron }) => pad !== 'src/lib/realtime.ts' && /\.\s*channel\s*\(/.test(bron))
    .map(({ pad }) => pad);
}

function bronnen(): { pad: string; bron: string }[] {
  const wortel = resolve(__dirname, '../..');
  return ['src', 'app'].flatMap((map) =>
    readdirSync(join(wortel, map), { recursive: true, encoding: 'utf8' })
      .filter((pad) => /\.tsx?$/.test(pad) && !/\.test\.tsx?$/.test(pad))
      .map((pad) => join(wortel, map, pad))
      .map((pad) => ({ pad: relative(wortel, pad).split(sep).join('/'), bron: readFileSync(pad, 'utf8') })),
  );
}

describe('de server sluit het gedeelde kanaal', () => {
  it('het volgende scherm opent een nieuw kanaal, en dat bedient ook het scherm dat er al stond', async () => {
    const { volgBeoordelingen } = await import('../../src/modules/completions/approvals');
    const stond = vi.fn();
    const nieuw = vi.fn();
    const stopStond = volgBeoordelingen(A, stond);
    await even();
    Nepsocket.sluitAlles();
    await even();
    expect(client.getChannels()).toHaveLength(0);

    const stopNieuw = volgBeoordelingen(A, nieuw);
    await even();
    Nepsocket.wijziging('INSERT', 'completions');
    expect(stond).toHaveBeenCalledTimes(1);
    expect(nieuw).toHaveBeenCalledTimes(1);
    expect(client.getChannels()).toHaveLength(1);

    stopStond();
    stopNieuw();
    await even();
    expect(client.getChannels()).toHaveLength(0);
    expect(Nepsocket.open.size).toBe(0);
  });

  it('een late sluiting van een vorig kanaal raakt het huidige niet', async () => {
    const { gedeeldAbonnement } = await import('../../src/lib/realtime');
    const dichtmelders: (() => void)[] = [];
    const sluit = vi.fn();
    const volg = gedeeldAbonnement((_meld, dicht) => {
      dichtmelders.push(dicht);
      return sluit;
    });
    volg(A, vi.fn())();
    const stop = volg(A, vi.fn());
    dichtmelders[0]!();
    const stopTweede = volg(A, vi.fn());
    expect(dichtmelders).toHaveLength(2);
    stop();
    stopTweede();
    expect(sluit).toHaveBeenCalledTimes(2);
  });
});

it('na de laatste opzegging opent een nieuwe luisteraar opnieuw, ook als het kanaal zijn sluiting nooit meldt', async () => {
  const { gedeeldAbonnement } = await import('../../src/lib/realtime');
  const open = vi.fn(() => () => {});
  const volg = gedeeldAbonnement(open);
  volg(A, vi.fn())();
  volg(A, vi.fn())();
  expect(open).toHaveBeenCalledTimes(2);
});

describe('geen enkel ander bestand opent zelf een kanaal', () => {
  it('alleen src/lib/realtime.ts roept .channel( aan', () => {
    const alles = bronnen();
    expect(alles.length).toBeGreaterThan(100);
    expect(alles.some((b) => b.pad === 'src/lib/realtime.ts')).toBe(true);
    expect(overtredingen(alles)).toEqual([]);
  });

  // ⚠️ `eigenKanaal()` kent geen account. Een derde aanroeper moet zelf niets openen zonder account, en hoort dan in GEVALLEN hierboven.
  it('alleen de twee getoetste abonnementen roepen eigenKanaal aan', () => {
    const aanroepers = bronnen().filter(({ pad, bron }) => pad !== 'src/lib/realtime.ts' && /\beigenKanaal\s*\(/.test(bron));
    expect(aanroepers.map((b) => b.pad).sort()).toEqual(['src/modules/buddies/chat.ts', 'src/modules/completions/approvals.ts']);
  });

  it('vindt de vorm die brak, ook over twee regels, en laat eigenKanaal met rust', () => {
    expect(overtredingen([{ pad: 'a.ts', bron: "supabase()\n    .channel('beoordelingen')" }])).toEqual(['a.ts']);
    expect(overtredingen([{ pad: 'b.ts', bron: "eigenKanaal('beoordelingen').on()" }])).toEqual([]);
  });
});
