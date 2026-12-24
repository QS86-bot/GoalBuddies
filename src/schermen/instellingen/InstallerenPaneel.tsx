import { useState } from 'react';
import { Platform } from 'react-native';

import { t } from '@/shared/i18n';
import { useInstalleren, type Installatieuitkomst, type Installatieweergave } from '@/shared/pwa';
import { Button, Caption, Card, Toelichting } from '@/shared/ui';

/**
 * Het onderdeel "App installeren" — QS8-915.
 *
 * ⚠️ **Eén vaste plek, los van Meldingen.** De uitleg stond onder Meldingen en werd daar alleen gelezen door wie
 *    meldingen wilde. Hier staat altijd wat er op dít toestel kan: een knop, de uitleg voor iOS, of de reden dat
 *    er niets is. Een leeg paneel zou niets zeggen; "al geïnstalleerd" en "deze browser kan het niet" zijn twee
 *    verschillende antwoorden.
 *
 * ⚠️ **De knop staat alleen in beeld bij een aanbod van de browser** (`weergave === 'knop'`), niet op de naam van de
 *    browser. De toets staat in `src/shared/pwa/installatie.test.ts`.
 *
 * ⚠️ **Geen eigen kop** (QS8-1069, besluit Quinten 24-12-2026). De kaart droeg `installeren.titel`, met dezelfde tekst
 *    als de schermtitel erboven: smal stond "App installeren" twee keer onder elkaar. De schermtitel blijft. De uitleg
 *    blijft achter de i (QS8-920, `tests/beloftes/toelichting.test.ts`), nu op zichzelf in plaats van naast de kop.
 */
export function InstallerenPaneel() {
  const { weergave, installeer } = useInstalleren();
  const [bezig, setBezig] = useState(false);
  const [uitkomst, setUitkomst] = useState<Installatieuitkomst | null>(null);

  if (Platform.OS !== 'web' || weergave === null) return null;

  async function druk() {
    setBezig(true);
    setUitkomst(await installeer());
    setBezig(false);
  }

  return (
    <Card>
      <Toelichting onderwerp={t('instellingen.installeren_titel')} tekst={uitlegBij(weergave)} />
      {weergave === 'knop' ? (
        <Button busy={bezig} onPress={() => void druk()}>
          {t('installeren.knop')}
        </Button>
      ) : null}
      {uitkomst === 'afgebroken' || uitkomst === 'mislukt' ? (
        <Caption>{t(uitkomst === 'afgebroken' ? 'installeren.afgebroken' : 'installeren.mislukt')}</Caption>
      ) : null}
    </Card>
  );
}

function uitlegBij(weergave: Installatieweergave): string {
  switch (weergave) {
    case 'knop':
      return t('installeren.uitleg_knop');
    case 'ios-uitleg':
      return t('installeren.ios_stappen');
    case 'open-in-safari':
      return t('profiel.beginscherm_safari');
    case 'geinstalleerd':
      return t('installeren.geinstalleerd');
    case 'niet-beschikbaar':
      return t('installeren.niet_beschikbaar');
  }
}
