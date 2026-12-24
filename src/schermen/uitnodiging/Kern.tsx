import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { fetchUitnodiging, openstaandeUitnodiging, type Zichtbaarheid } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Body, Button, Subheading, useAsync } from '@/shared/ui';

import { kernZin } from './kern-zin';

/**
 * De kop en de kern van de uitnodiging — QS8-1066, K10 (besluit Quinten 24-12-2026).
 *
 * Eerst "Doe mee met {groep}" en in één zin wat dat voor jou betekent; wat de groep precies ziet staat achter de link
 * "Wat ziet de groep precies?". Daarvóór stonden er vijf kaarten onder elkaar vóór de knop.
 *
 * ⚠️ **De zin over een open groep staat altijd boven de knop**, ook als de rest dicht is. Meedoen met een open groep
 *    maakt jouw gemiste weken zichtbaar voor de anderen (besluit A41), en dat hoort vóór het besluit te staan, niet
 *    achter een link. Hij is niet meer rood: "open" is een keuze van de groep en geen gevaar (K10).
 * ⚠️ **Bij een groep die standaard meer laat zien (`ruim_standaard`, QS8-925) staat de beschermde zin er niet.** Die
 *    zegt dat niemand een gemiste week ziet, en daar zien de anderen na een gemiste week "Weekpas". De uitleg van de
 *    toestemming staat dan open op het scherm en zegt het wel goed.
 */
export function UitnodigingKern({
  naam,
  zichtbaarheid,
  ruimStandaard,
  children,
}: {
  readonly naam: string;
  readonly zichtbaarheid: Zichtbaarheid;
  readonly ruimStandaard: boolean;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const kern = kernZin(zichtbaarheid, ruimStandaard);

  return (
    <View style={{ gap: space.blokGap }}>
      <Subheading>{t('uitnodiging.doe_mee', { groep: naam })}</Subheading>
      {kern === null ? null : <Body>{kern}</Body>}
      {open ? (
        children
      ) : (
        <View style={{ alignItems: 'flex-start' }}>
          <Button variant="link" onPress={() => setOpen(true)}>
            {t('uitnodiging.wat_ziet_de_groep')}
          </Button>
        </View>
      )}
    </View>
  );
}

/**
 * De naam van de groep waar de wachtende uitnodiging naartoe gaat, of `null` — QS8-1066, K10.
 *
 * ⚠️ De naam komt uit `invite_preview()` en niet uit een routeparameter. Een naam in de link zou iedereen een andere
 *    laten typen; de code is wat er bewaard is, en de database zegt bij welke groep hij hoort.
 */
export function useGroepVanUitnodiging(): string | null {
  const { data } = useAsync(async () => {
    const wachtend = await openstaandeUitnodiging();
    if (wachtend === null) return null;
    const u = await fetchUitnodiging(wachtend.code);
    return u?.group_name ?? null;
  }, []);
  return data ?? null;
}
