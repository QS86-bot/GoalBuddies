import { geverNamen } from '@/modules/completions';
import type { ApplausStand } from '@/modules/completions/react';
import { voegNamenSamen, type ChatBericht } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { Applausrij, Caption } from '@/shared/ui';

/** Wie in dit gesprek schreef, op id; de enige namen die het scherm zonder extra verzoek kent. */
export function sprekersUit(berichten: readonly ChatBericht[]): ReadonlyMap<string, string> {
  const namen = new Map<string, string>();
  for (const b of berichten) if (b.sender_id !== null) namen.set(b.sender_id, b.sender_name);
  return namen;
}

/**
 * Wat er onder een bevestigde week in de chat staat — QS8-932.
 *
 * - Over een ander: de drie knoppen, pas zodra de opvraag klaar is (geen knop die daarna alsnog uit moet).
 * - Over mij: één regel met wie applaus gaf, en niets als er niemand is (geen "nog niemand").
 * - Samengevouwen regels komen hier niet: die hebben geen `completion_id`.
 *
 * ⚠️ Een lid dat nooit in dit gesprek schreef is niet bij naam te kennen zonder een ledenlijst-verzoek; dat wordt
 *    "een groepslid" en niet een gokje.
 */
export function ApplausOnderBericht({
  bericht,
  userId,
  stand,
  namen,
}: {
  readonly bericht: ChatBericht;
  readonly userId: string | null;
  readonly stand: ApplausStand;
  readonly namen: ReadonlyMap<string, string>;
}) {
  const id = bericht.completion_id;
  if (bericht.system_event !== 'completion_approved' || id === null || userId === null) return null;
  if (stand.beschikbaar !== 'klaar') return null;

  if (bericht.subject_id !== userId) {
    return (
      <Applausrij
        gegeven={stand.eigen.get(id) ?? new Set()}
        bezig={stand.bezig.has(id)}
        onGeef={(soort) => stand.geef(id, soort)}
      />
    );
  }

  const gevers = stand.gevers.get(id) ?? [];
  if (gevers.length === 0) return null;
  const lijst = voegNamenSamen(geverNamen(gevers, namen, t('applaus.iemand')));
  return <Caption>{t('applaus.gegeven_door', { namen: lijst })}</Caption>;
}
