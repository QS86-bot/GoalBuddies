import { useLocalSearchParams } from 'expo-router';

import { useSession } from '@/modules/auth';
import { GoedkeuringSchakelaar, KlassementSchakelaar, OntdekKaart, UitdagingBeheer } from '@/schermen/groep';
import {
  BeheerFormulier,
  LinkKaart,
  StatusKaart,
  useBeheerGroep,
  useMeldingen,
  VerzoekenKaart,
  ZichtbaarheidKaart,
  type BeheerContext,
} from '@/schermen/groepbeheer';
import { t } from '@/shared/i18n';
import { AsyncView, Button, Caption, Card, Screen, Sectie, useTerug } from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Groepsinstellingen voor de beheerder — QS8-52 en QS8-58.
 *
 * ⚠️ Wie hier komt zonder beheerder te zijn, ziet de knoppen wel maar krijgt van
 *    de server een weigering. Dat is met opzet de volgorde: de UI verbergt, de
 *    database beslist (CLAUDE.md, beveiligingsregel 2). Zou de UI de enige
 *    controle zijn, dan is een aangepaste client genoeg.
 *
 * ⚠️ De uitnodigingscode staat in een veld en niet in lopende tekst. Op web én
 *    native is dat de enige manier om hem te kunnen selecteren en kopiëren zonder
 *    een nieuwe dependency (`expo-clipboard`) toe te voegen — en dependencies
 *    gaan niet zonder overleg.
 */
/**
 * Wat de beheerder ziet: het formulier en daaronder de kaarten die elk hun eigen handeling met een eigen bevestiging
 * dragen (QS8-917: de kaarten staan in `src/schermen/groepbeheer/`).
 *
 * ⚠️ `KlassementSchakelaar` en `OntdekKaart` staan hier en niet in dat onderdeel: het zijn kaarten van `src/schermen/groep`
 *    (QS8-666, A57) en `GoedkeuringSchakelaar` (QS8-926), en dit scherm is waar de uitnodigingskaart naartoe wijst. Alle toestand staat in die kaarten zelf; dit
 *    scherm bewaart alleen de stand terug.
 *
 * ⚠️ De zichtbaarheid is een eigen kaart onder het formulier, en het klassement weer een eigen kaart daaronder: elke
 *    handeling die ánderen raakt mag nooit meeliften op een knop van een ander formulier.
 */
function BeheerInhoud({ ctx }: { readonly ctx: BeheerContext }) {
  const { groep, bijwerken, meldingen } = ctx;
  return (
    <>
      <BeheerFormulier ctx={ctx} />
      <ZichtbaarheidKaart ctx={ctx} />
      <KlassementSchakelaar groep={groep} beheerder onGewijzigd={(aan) => bijwerken({ klassement_aan: aan })} />
      <GoedkeuringSchakelaar groep={groep} beheerder />
      <UitdagingBeheer groep={groep} />
      <OntdekKaart groep={groep} onGewijzigd={bijwerken} />
      <VerzoekenKaart ctx={ctx} />
      <LinkKaart ctx={ctx} />
      <StatusKaart ctx={ctx} />
      {meldingen.melding === null ? null : <Caption muted={false}>{meldingen.melding}</Caption>}
      {meldingen.fout === null ? null : <Caption danger>{meldingen.fout}</Caption>}
    </>
  );
}

export default function GroepBeheer() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  const terug = useTerug(`/groep/${id}`);
  const { userId } = useSession();
  const geladen = useBeheerGroep(id, userId);
  const meldingen = useMeldingen();

  return (
    <Screen title={t('beheer.titel')} eyebrow={t('beheer.eyebrow')} terug={{ naar: `/groep/${id}` }}>
      <AsyncView
        loading={geladen.loading}
        error={geladen.error}
        data={geladen.groep ?? undefined}
        isEmpty={() => false}
        empty={{ symbool: 'onbekend', title: t('beheer.leeg_titel'), body: t('beheer.leeg_tekst') }}
      >
        {(g) =>
          /*
            ⚠️ Een gewoon lid krijgt geen formulier te zien dat de server daarna weigert. De database is en blijft de
               bescherming (beveiligingsregel 2), maar een scherm dat je drie keer laat falen voordat het zegt dat je er
               niets te zoeken hebt, is een slecht scherm.
          */
          !geladen.beheerder ? (
            <Card>
              <Sectie kop={t('beheer.geen_beheerder_titel')} hulp={t('beheer.geen_beheerder_tekst')} />
            </Card>
          ) : (
            <BeheerInhoud key={g.id} ctx={{ groep: g, bijwerken: geladen.bijwerken, vervang: geladen.vervang, meldingen }} />
          )
        }
      </AsyncView>

      <Button symbool="arrow-left" variant="stil" block onPress={terug}>
        {t('beheer.terug')}
      </Button>
    </Screen>
  );
}
