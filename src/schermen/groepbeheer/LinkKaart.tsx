import { useState } from 'react';

import { clientEnv } from '@/lib/env';
import { useProfiel } from '@/modules/auth';
import {
  deelbaarBericht,
  toonCode,
  uitnodigingsLink,
  vernieuwUitnodiging,
  zetUitnodigingIngetrokken,
} from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { Button, Caption, Card, Deelknop, Field, Knoppenrij, Sectie, Toelichting } from '@/shared/ui';

import { Deelkaart } from './Deelkaart';

import type { BeheerContext } from './context';

/**
 * De deelknop met het bericht van QS8-706: uitleg, groepsnaam en de link.
 *
 * ⚠️ Via `deelbaarBericht()` en nooit rechtstreeks: een gesloten link geeft daar `null`, en dan staat er geen knop. De
 *    database verbergt de groep voor wie een gesloten link opent; een bericht met de groepsnaam erin zou dat omzeilen.
 */
function DeelUitnodiging({ ctx }: { readonly ctx: BeheerContext }) {
  const { profiel } = useProfiel();
  const bericht = deelbaarBericht(ctx.groep, clientEnv().appUrl, profiel?.display_name);
  if (bericht === null) return null;
  return <Deelknop label={t('beheer.deel')} titel={bericht.onderwerp} tekst={bericht.tekst} />;
}

function useLinkActies({ groep, bijwerken, meldingen }: BeheerContext) {
  const [bezig, setBezig] = useState<'vernieuwen' | 'sluiten' | null>(null);

  async function vernieuw() {
    setBezig('vernieuwen');
    meldingen.wis();
    const uitkomst = await vernieuwUitnodiging(groep.id);
    setBezig(null);
    if (!uitkomst.ok) {
      meldingen.faal(uitkomst.melding);
      return;
    }
    bijwerken({ invite_code: uitkomst.waarde });
    meldingen.meld(t('beheer.melding_nieuwe_link'));
  }

  async function zetGesloten(gesloten: boolean) {
    setBezig('sluiten');
    meldingen.wis();
    const uitkomst = await zetUitnodigingIngetrokken(groep.id, gesloten);
    setBezig(null);
    if (!uitkomst.ok) {
      meldingen.faal(uitkomst.melding);
      return;
    }
    bijwerken({ invite_revoked: gesloten });
    meldingen.meld(gesloten ? t('beheer.melding_gesloten') : t('beheer.melding_open'));
  }
  return { bezig, vernieuw, zetGesloten };
}

function LinkKnoppen({ ctx }: { readonly ctx: BeheerContext }) {
  const { bezig, vernieuw, zetGesloten } = useLinkActies(ctx);
  const gesloten = ctx.groep.invite_revoked;
  return (
    <>
      <Knoppenrij>
        <Button variant="secundair" busy={bezig === 'vernieuwen'} onPress={() => void vernieuw()}>
          {t('beheer.nieuwe_link')}
        </Button>
        <Button variant="stil" busy={bezig === 'sluiten'} onPress={() => void zetGesloten(!gesloten)}>
          {gesloten ? t('beheer.link_openzetten') : t('beheer.link_sluiten')}
        </Button>
      </Knoppenrij>
      <Toelichting onderwerp={t('beheer.link_sluiten')} tekst={t('beheer.sluiten_uitleg')} />
    </>
  );
}

export function LinkKaart({ ctx }: { readonly ctx: BeheerContext }) {
  const g = ctx.groep;
  return (
    <Card>
      <Sectie kop={t('beheer.link_titel')} hulp={t('beheer.link_uitleg')}>
        <DeelUitnodiging ctx={ctx} />
        <Deelkaart ctx={ctx} />
        <Field
          label={t('beheer.kopieer')}
          value={uitnodigingsLink(clientEnv().appUrl, g.invite_code)}
          editable={false}
          selectTextOnFocus
          multiline
        />
        <Caption>{t('beheer.voorlezen', { code: toonCode(g.invite_code) })}</Caption>
        {g.invite_revoked ? <Caption danger>{t('beheer.link_gesloten')}</Caption> : null}
        <LinkKnoppen ctx={ctx} />
      </Sectie>
    </Card>
  );
}
