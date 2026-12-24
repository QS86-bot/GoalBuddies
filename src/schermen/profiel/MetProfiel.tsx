import type { ReactNode } from 'react';

import { useProfiel } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { Blokfout, Laadstaat } from '@/shared/ui';

/**
 * Alles wat zonder profiel niet klopt, hoort hierin — QS8-950.
 *
 * ⚠️ **Een scherm dat op het profiel wacht, wachtte zonder dit voor altijd.**
 *    `useAsync(profiel ? … : null)` blijft terecht op laden staan zolang de invoer er
 *    niet is. Maar mislukt het profiel, dan komt die invoer nooit, en niemand las de
 *    fout: Vandaag toonde lege dagrondjes, "Nog geen weekdoelen" en een spinner
 *    zonder einde. Hier krijgt dat de drie staten van onwrikbare regel 16.
 *
 * ⚠️ Is er een profiel, dan blijft de inhoud staan, ook als een herlaadronde
 *    mislukt. Een fout over iets wat er al staat, mag geen half ingevuld formulier
 *    weghalen.
 */
export function MetProfiel({ children }: { readonly children: ReactNode }) {
  const { profiel, loading, herlaad } = useProfiel();
  if (profiel !== null) return <>{children}</>;

  if (loading) return <Laadstaat />;
  // ⚠️ Geen profiel zonder fout is voor de gebruiker hetzelfde als een fout: hij kan niet verder (QS8-1072).
  return (
    <Blokfout kop={t('onboarding.profiel_leeg_titel')} uitleg={t('onboarding.profiel_leeg_tekst')} onOpnieuw={herlaad} />
  );
}
