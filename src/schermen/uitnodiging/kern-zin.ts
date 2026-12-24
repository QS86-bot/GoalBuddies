import type { Privacystand } from '@/modules/buddies/privacyregels';
import type { Zichtbaarheid } from '@/modules/buddies/schemas';
import { t } from '@/shared/i18n';

/** De ene zin onder de kop, of niets — los, zodat de keuze zonder renderer te toetsen is (QS8-1066, K10). */
export function kernZin(zichtbaarheid: Zichtbaarheid, ruimStandaard: boolean): string | null {
  if (zichtbaarheid === 'open') return t('uitnodiging.kern_open');
  return ruimStandaard ? null : t('uitnodiging.kern_beschermd');
}


/**
 * De stand waarmee de uitnodiging zegt wat de groep van je zou zien — QS8-1066, K09.
 *
 * ⚠️ Je bent nog geen lid, dus er is nog geen antwoord. In een groep die standaard meer laat zien (`ruim_standaard`,
 *    QS8-925) legt meedoen een ja vast; in elke andere groep begin je zonder.
 * ⚠️ **Het klassement staat erbij zodra het aanstaat**, ook als je er zonder ja pas na je ja in komt. Het voorbeeld weet
 *    niet of de groep onder de oude regel valt (QS8-959), en dan noemen we liever iets dat de groep mogelijk ziet dan
 *    dat we iets weglaten wat ze wel ziet. Onder "ziet nooit" valt het daardoor nooit weg.
 */
export function standVanUitnodiging(u: {
  readonly zichtbaarheid: Zichtbaarheid;
  readonly teamgroep: boolean;
  readonly ruim_standaard: boolean;
  readonly klassement_aan: boolean | null;
}): Privacystand {
  return {
    zichtbaarheid: u.zichtbaarheid,
    team: u.teamgroep,
    ja: u.ruim_standaard && !u.teamgroep,
    inKlassement: u.klassement_aan === true && !u.teamgroep,
  };
}
