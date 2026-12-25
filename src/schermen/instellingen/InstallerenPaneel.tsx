import { useState } from 'react';
import { Platform } from 'react-native';

import { t } from '@/shared/i18n';
import { useInstalleren, type Installatieuitkomst, type Installatieweergave } from '@/shared/pwa';
import { Body, Button, Caption, Card, Toelichting } from '@/shared/ui';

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
 *    als de schermtitel erboven: smal stond "App installeren" twee keer onder elkaar. De schermtitel blijft.
 *
 * ⚠️ **Zonder aanbod staat de uitleg in beeld** (QS8-1069, besluit Quinten 25-12-2026, benoemde uitzondering op
 *    QS8-920). Is er geen knop, dan is de uitleg het enige in de kaart, en een i alleen leest als een leeg scherm.
 *    Mét aanbod staat de knop er, en blijft de uitleg achter de i. Register: `FUNCTIE_UITLEG_ZICHTBAAR` in
 *    `tests/beloftes/toelichting-register.ts`.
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
      {weergave === 'knop' ? (
        <Toelichting onderwerp={t('instellingen.installeren_titel')} tekst={t('installeren.uitleg_knop')} />
      ) : (
        <Body>{uitlegZonderAanbod(weergave)}</Body>
      )}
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

function uitlegZonderAanbod(weergave: Exclude<Installatieweergave, 'knop'>): string {
  switch (weergave) {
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
