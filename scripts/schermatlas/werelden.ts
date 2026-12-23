import type { Variant } from './afdrukken';
import { actieveWereld } from './wereld-actief';
import { ID } from './ids';
import type { Dataset } from './nepserver';
import { profielVan } from './profiel';

/**
 * De drie werelden van de atlas — QS8-1043.
 *
 * - `nieuw`: net door de onboarding, nog geen groep, geen doel, geen geschiedenis. Dit is ook de lege staat.
 * - `actief`: een gebruiker met groepen, doelen en weken in elke stand (`wereld-actief.ts`).
 * - `onboarding`: een account dat de onboarding nog niet af heeft.
 */

/**
 * Wat `invite_preview()` (0342) zonder account over Ochtendlopers zegt: voornamen, geen avatar en geen doeltitel
 * (`detailed: false`). Dit is de wereld van het aanmeldscherm en de uitnodiging zonder sessie.
 */
const uitnodiging = () => ({
  group_id: ID.groep, group_name: 'Ochtendlopers', icon: 'run', huddle_day: 0, zichtbaarheid: 'beschermd', klassement_aan: true,
  teamgroep: false, member_count: 3, detailed: false,
  members: ['Sanne', 'Daan', 'Noor'].map((display_name) => ({ display_name, avatar_url: null, goal_title: null })),
});

export function nieuw(): Dataset {
  return {
    tabellen: { mijn_profiel: [profielVan(ID.ik, 'Sanne', { onboarded_at: '2026-12-23T08:00:00Z', created_at: '2026-12-23T07:50:00Z' })] },
    rpc: { invite_preview: uitnodiging() },
  };
}

export function onboarding(): Dataset {
  return { tabellen: { mijn_profiel: [profielVan(ID.ik, '', { onboarded_at: null, created_at: '2026-12-23T08:00:00Z' })] }, rpc: {} };
}

export function actief(): Dataset {
  return actieveWereld();
}

const STIJL = { B: { stijl: 'b', kleurvariant: 'geen' }, 'C-baai': { stijl: 'c', kleurvariant: 'baai' } } as const;

/** Dezelfde wereld met de uiterlijkvoorkeur van de variant als accountrij. */
export function metVoorkeur(data: Dataset, variant: Variant): Dataset {
  const voorkeur = { ...STIJL[variant.uiterlijk], weergave: variant.modus, dichtheid: 'ruim', emoji: true, bijgewerkt_op: '2030-01-01T00:00:00Z' };
  return { ...data, tabellen: { ...data.tabellen, gebruikersvoorkeuren: [voorkeur] } };
}
