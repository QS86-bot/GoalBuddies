import { ID } from '../ids';
import type { Rij } from '../nepserver';
import { NAMEN } from './kern';

/**
 * De groepschat van Ochtendlopers in de wereld van een actieve gebruiker — QS8-1043.
 *
 * ⚠️ **Wat `groepschat()` (0242) teruggeeft, nieuwste eerst**: de app keert de pagina om. Systeemberichten alleen van
 *    een type uit `SYSTEEM_GEBEURTENISSEN` in `src/modules/buddies/chat-schemas.ts`, en alleen positieve
 *    (domeinregel 7): een bevestigde week, een mijlpaal, De Ketting, een gedeelde prestatie. Een systeembericht
 *    noemt de persoon en de gebeurtenis, nooit een titel; geen bijlagen (die tekent de app via de opslag, en die
 *    beantwoordt de nagebootste server niet).
 */

const mid = (n: number): string => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`;

interface Bericht {
  readonly van?: string;
  readonly tekst?: string;
  readonly gebeurtenis?: string;
  readonly over?: string;
  readonly door?: string;
  readonly payload?: Rij;
  readonly om: string;
}

function rij(n: number, b: Bericht): Rij {
  const systeem = b.gebeurtenis !== undefined;
  return {
    id: mid(n),
    sender_id: systeem ? null : (b.van ?? null),
    sender_name: systeem ? null : NAMEN[b.van ?? ''] ?? null,
    sender_avatar: null,
    body: b.tekst ?? '',
    type: systeem ? 'system' : 'text',
    attachment_url: null,
    attachment_name: null,
    system_event: b.gebeurtenis ?? null,
    subject_id: b.over ?? null,
    subject_name: b.over === undefined ? null : NAMEN[b.over] ?? null,
    actor_id: b.door ?? null,
    actor_name: b.door === undefined ? null : NAMEN[b.door] ?? null,
    payload: b.payload ?? null,
    created_at: b.om,
  };
}

/** Van oud naar nieuw geschreven; `groepschat()` geeft ze omgekeerd. */
const GESPREK: readonly Bericht[] = [
  { van: ID.buddy2, tekst: 'Wie loopt er zaterdag mee in het Vondelpark? Ik wil rustig 10 km doen.', om: '2026-12-17T19:12:00Z' },
  { van: ID.buddy, tekst: 'Ik ben erbij, als het niet stormt.', om: '2026-12-17T19:20:00Z' },
  { van: ID.ik, tekst: 'Ik ook! 08:30 bij de ingang aan de Stadhouderskade?', om: '2026-12-17T19:31:00Z' },
  { gebeurtenis: 'milestone_done', over: ID.ik, om: '2026-12-13T09:05:00Z' },
  { gebeurtenis: 'completion_approved', over: ID.ik, door: ID.buddy, om: '2026-12-20T09:40:00Z' },
  { gebeurtenis: 'completion_approved', over: ID.buddy2, door: ID.ik, om: '2026-12-20T10:02:00Z' },
  { gebeurtenis: 'chain_milestone', payload: { drempel: 10 }, om: '2026-12-20T20:00:00Z' },
  { van: ID.buddy, tekst: 'Tien schakels op rij, mooi zo. Deze week weer.', om: '2026-12-20T20:14:00Z' },
  { gebeurtenis: 'prestatie_gedeeld', over: ID.ik, payload: { badge: 'streak_4' }, om: '2026-12-21T07:02:00Z' },
  { van: ID.buddy2, tekst: 'Goed bezig Sanne!', om: '2026-12-21T07:15:00Z' },
  { gebeurtenis: 'completion_pending', over: ID.buddy, om: '2026-12-22T18:10:00Z' },
  { van: ID.buddy, tekst: 'Donderdag in de regen gefietst, dat telt dubbel toch?', om: '2026-12-22T18:12:00Z' },
  { van: ID.ik, tekst: 'Haha, ik kijk er vanavond naar.', om: '2026-12-22T19:03:00Z' },
  { gebeurtenis: 'completion_pending', over: ID.buddy2, om: '2026-12-23T06:55:00Z' },
  { van: ID.buddy2, tekst: 'Vanochtend 6 km gedaan voor het werk. Koud maar heerlijk.', om: '2026-12-23T07:40:00Z' },
  { van: ID.ik, tekst: 'Ik ga vanavond, de lange duurloop moet er nog in.', om: '2026-12-23T08:05:00Z' },
];

export function groepschat(): Rij[] {
  const opVolgorde = [...GESPREK].sort((a, b) => a.om.localeCompare(b.om));
  return opVolgorde.map((b, i) => rij(i + 1, b)).reverse();
}
