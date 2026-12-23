import { useState } from 'react';

import {
  zetGroepszichtbaarheid,
  zichtbaarheidLabels,
  zichtbaarheidUitleg,
  type Zichtbaarheid,
} from '@/modules/buddies';
import { leesKlassementTerug } from '@/schermen/groep';
import { t } from '@/shared/i18n';
import { Bevestiging, bevestigingen, Body, Button, Caption, Card, Sectie } from '@/shared/ui';

import type { BeheerContext } from './context';

/**
 * Een eigen kaart en niet een derde `Choice` in het formulier.
 *
 * ⚠️ Dat formulier heeft één opslaanknop, en deze keuze hoort nooit mee te liften op een knop die ook de groepsnaam
 *    opslaat: dan zet je per ongeluk de weken van je buddy's open terwijl je een typefout herstelde.
 *
 * ⚠️ Openklappen en niet meteen doen. Besluit A41 grens 3: omzetten raakt ánderen, dus het krijgt dezelfde zwaarte als een
 *    commitment device (een `Bevestiging` met de prijs erin). De database weigert bovendien zonder `p_bevestigd`, dus
 *    dit scherm is de tweede rem en niet de enige.
 */
function useZichtbaarheid({ groep, bijwerken, meldingen }: BeheerContext) {
  const [vraag, setVraag] = useState(false);
  const [bezig, setBezig] = useState(false);

  async function zet(naar: Zichtbaarheid) {
    setBezig(true);
    meldingen.wis();
    const uitkomst = await zetGroepszichtbaarheid(groep.id, naar, true);
    setBezig(false);
    if (!uitkomst.ok) {
      meldingen.faal(uitkomst.melding);
      return;
    }
    setVraag(false);
    bijwerken({ zichtbaarheid: naar });
    // ⚠️ Een groep die open wordt krijgt het klassement erbij (besluit 45, QS8-666) en dat gebeurt in de database; de
    //    schakelaar leest de stand daarvan terug in plaats van hem na te bouwen.
    void leesKlassementTerug(groep.id, (aan) => bijwerken({ klassement_aan: aan }));
    meldingen.meld(naar === 'open' ? t('beheer.melding_open_gezet') : t('beheer.melding_beschermd_gezet'));
  }
  return { vraag, setVraag, bezig, zet };
}

export function ZichtbaarheidKaart({ ctx }: { readonly ctx: BeheerContext }) {
  const { groep } = ctx;
  const { vraag, setVraag, bezig, zet } = useZichtbaarheid(ctx);
  const stand = (groep.zichtbaarheid ?? 'beschermd') as Zichtbaarheid;
  const open = groep.zichtbaarheid === 'open';
  return (
    <Card>
      <Sectie kop={t('beheer.zichtbaarheid_titel')} hulp={zichtbaarheidUitleg()[stand]} hulpNormaal>
        <Body muted>{t('beheer.zichtbaarheid_nu', { stand: zichtbaarheidLabels()[stand] })}</Body>
        <Caption>{t('beheer.zichtbaarheid_waarschuwing')}</Caption>
        {vraag ? (
          <Bevestiging
            tekst={open ? bevestigingen().groepBeschermen : bevestigingen().groepOpenzetten}
            bezig={bezig}
            onBevestig={() => void zet(open ? 'beschermd' : 'open')}
            onAnnuleer={() => setVraag(false)}
          />
        ) : (
          <Button variant="secundair" block onPress={() => setVraag(true)}>
            {open ? t('beheer.naar_beschermd') : t('beheer.naar_open')}
          </Button>
        )}
      </Sectie>
    </Card>
  );
}
