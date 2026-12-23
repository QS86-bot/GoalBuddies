import { useRouter } from 'expo-router';
import { useState } from 'react';

import { archiveerGroep, heropenGroep, vervaltBijArchiveren } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { Bevestiging, bevestigingen, Button, Caption, Card, Sectie } from '@/shared/ui';

import type { BeheerContext } from './context';

/** De prijs van archiveren en terughalen, in allebei de bevestigingen (MC6, QS8-959). */
function metVervalt(tekst: ReturnType<typeof bevestigingen>['groepArchiveren'], ctx: BeheerContext) {
  const wat = vervaltBijArchiveren(ctx.groep);
  if (wat === null) return tekst;
  const zin = t(wat === 'antwoord' ? 'beheer.archief_opnieuw_oud' : 'beheer.archief_opnieuw');
  return { ...tekst, uitleg: `${tekst.uitleg} ${zin}` };
}

/**
 * Archiveren, met het tegenovergestelde eronder voor een gearchiveerde groep.
 *
 * ⚠️ Onderaan en met opzet. Dit is de zwaarste knop in dit scherm: hij vervangt sinds 0092 het verwijderen van een groep,
 *    en dat is vanuit de app niet terug te draaien. Hij neemt de groep weg bij álle leden, dus eerst een `Bevestiging`.
 *
 * ⚠️ **Niet herladen maar weglopen.** `is_group_member()` is sinds 0092 onwaar voor een gearchiveerde groep, dus elke
 *    query op dit scherm geeft vanaf nu leeg terug. Zou dit scherm blijven staan, dan zag de beheerder een lege staat of
 *    een foutmelding voor een handeling die juist geslaagd is. `bezig` blijft daarom staan tot we weg zijn.
 */
function ArchiefKaart({ ctx }: { readonly ctx: BeheerContext }) {
  const router = useRouter();
  const [vraag, setVraag] = useState(false);
  const [bezig, setBezig] = useState(false);

  async function archiveer() {
    setBezig(true);
    ctx.meldingen.wis();
    const uitkomst = await archiveerGroep(ctx.groep.id, true);
    if (!uitkomst.ok) {
      setBezig(false);
      ctx.meldingen.faal(uitkomst.melding);
      return;
    }
    router.replace('/groep');
  }

  return (
    <Card>
      <Sectie kop={t('beheer.archief_titel')} hulp={t('beheer.archief_uitleg')} hulpNormaal>
        <Caption>{t('beheer.archief_waarschuwing')}</Caption>
        {vraag ? (
          <Bevestiging
            tekst={metVervalt(bevestigingen().groepArchiveren, ctx)}
            bezig={bezig}
            onBevestig={() => void archiveer()}
            onAnnuleer={() => setVraag(false)}
          />
        ) : (
          <Button variant="secundair" block onPress={() => setVraag(true)}>
            {t('beheer.archiveren')}
          </Button>
        )}
      </Sectie>
    </Card>
  );
}

/**
 * ⚠️ **Blijven staan en niet weglopen** — het spiegelbeeld van `archiveer()`. Daar loopt het scherm weg omdat je daarna op
 *    een groep zit die niets meer doet; hier is de groep juist weer volledig in bedrijf, en dan is de beheerpagina precies
 *    waar je wilt staan. De status gaat lokaal mee: de database heeft hem al, en daar hangt van af welke van de twee
 *    kaarten getoond wordt.
 */
function HeropenKaart({ ctx }: { readonly ctx: BeheerContext }) {
  const [vraag, setVraag] = useState(false);
  const [bezig, setBezig] = useState(false);

  async function heropen() {
    setBezig(true);
    ctx.meldingen.wis();
    const uitkomst = await heropenGroep(ctx.groep.id, true);
    setBezig(false);
    setVraag(false);
    if (!uitkomst.ok) {
      ctx.meldingen.faal(uitkomst.melding);
      return;
    }
    ctx.bijwerken({ status: 'active' });
    ctx.meldingen.meld(t('beheer.melding_heropend'));
  }

  return (
    <Card>
      <Sectie
        kop={t('beheer.heropen_titel')}
        hulp={t('beheer.heropen_uitleg')}
        hulpNormaal
        acties={vraag ? null : <Button symbool="archive-arrow-up-outline" onPress={() => setVraag(true)}>{t('beheer.heropenen')}</Button>}
      >
        {vraag ? (
          <Bevestiging
            tekst={metVervalt(bevestigingen().groepHeropenen, ctx)}
            bezig={bezig}
            onBevestig={() => void heropen()}
            onAnnuleer={() => setVraag(false)}
          />
        ) : null}
      </Sectie>
    </Card>
  );
}

/**
 * ⚠️ **Eén van de twee, nooit allebei.** Een scherm dat "archiveren" én "terughalen" naast elkaar toont, laat de
 *    gebruiker raden in welke toestand hij staat. De status van de groep bepaalt het, en dat is dezelfde bron als de
 *    database gebruikt om de knop te weigeren: geen tweede waarheid in de UI.
 */
export function StatusKaart({ ctx }: { readonly ctx: BeheerContext }) {
  return ctx.groep.status === 'archived' ? <HeropenKaart ctx={ctx} /> : <ArchiefKaart ctx={ctx} />;
}
