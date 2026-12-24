import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { reportError } from '../../lib/observability';
import { supabase } from '../../lib/supabase';
import { t } from '../../shared/i18n';

import type { Privacystand } from './privacyregels';
import { fetchGroepstoestemmingen } from './toestemming';

/** Een groep met wat die van jou ziet — QS8-1066, K09. */
export interface GroepPrivacy {
  readonly groupId: string;
  readonly naam: string;
  readonly stand: Privacystand;
}

const groepSchema = z.object({
  id: z.string(),
  // ⚠️ Streng, en niet `leesZichtbaarheid()`: die valt bij een onbekende waarde terug op beschermd, en dan zou deze
  //    lijst "ziet nooit een gemiste week" beloven over een groep waarvan hij de stand niet kent.
  zichtbaarheid: z.enum(['beschermd', 'open']),
  organization_id: z.string().nullable(),
  klassement_aan: z.boolean().nullable(),
});

/**
 * Per groep de stand waaruit `privacyregels()` de lijst maakt — QS8-1066, K09.
 *
 * Twee verzoeken voor al je groepen samen (regel 12): je eigen antwoorden via `mijn_groepstoestemmingen()`, en de
 * zichtbaarheid en het klassement uit `groups`.
 *
 * ⚠️ `ja` telt alleen waar de server zegt dat een ja mag (`kanVragen`). In een teamgroep of een groep met onbekenden
 *    negeert de database een ja; dan doet deze lijst dat ook.
 * ⚠️ Werpt bij een fout. Een lijst die bij een storing "ziet nooit" toont terwijl hij de stand niet kent, belooft iets
 *    wat hij niet weet.
 */
export async function fetchPrivacystanden(groupId?: string): Promise<readonly GroepPrivacy[]> {
  const toestemmingen = await fetchGroepstoestemmingen(groupId);
  if (toestemmingen.length === 0) return [];

  const ids = toestemmingen.map((r) => r.groupId);
  const { data, error } = await (supabase() as unknown as SupabaseClient)
    .from('groups')
    .select('id, zichtbaarheid, organization_id, klassement_aan')
    .in('id', ids)
    .limit(ids.length);
  if (error) {
    reportError(error, 'groups.privacy_read');
    throw new Error(t('privacy.laden_mislukt'));
  }
  const groepen = new Map(z.array(groepSchema).parse(data ?? []).map((g) => [g.id, g]));

  return toestemmingen.flatMap((r) => {
    const g = groepen.get(r.groupId);
    if (g === undefined) return [];
    const ja = r.antwoord === 'ja' && r.kanVragen;
    return [
      {
        groupId: r.groupId,
        naam: r.groepsnaam,
        stand: {
          zichtbaarheid: g.zichtbaarheid,
          team: g.organization_id !== null,
          ja,
          inKlassement: g.klassement_aan === true && (ja || r.altijdInKlassement),
        },
      },
    ];
  });
}
