import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { useProfiel } from '@/modules/auth';

import { fetchOpenstaandeMeldingen } from '@/modules/buddies';

import { t } from '@/shared/i18n';

import { space } from '@/shared/theme';

import {
  AsyncView,
  Avatar,
  Body,
  Pictogramknop,
  Caption,
  Card,
  Paginakop,
  Screen,
  Subheading,
  useAsync,
  zetMeldingWacht,
  Sectie,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';
import { KAARTAFSTAND, Onderdelenlijst } from '@/schermen/instellingen';
import { FeedbackIngang } from '@/schermen/feedback';

/**
 * Profiel — jezelf, en daaronder de acht onderdelen die tot QS8-1038 Instellingen waren (besluit Quinten 23-12-2026).
 *
 * ⚠️ Dit is de enige plek waar punten mogen staan. `points_ledger` en het
 *    puntentotaal zijn uitsluitend voor de eigenaar leesbaar (domeinregel 10):
 *    een dalend totaal is zichtbaar bewijs van een gemiste week, en dat botst
 *    met domeinregel 7. De groep ziet De Ketting en mijlpalen, nooit dit scherm.
 */
export default function Profiel() {
  useVolgTaal();
  const { profiel, loading, error, herlaad } = useProfiel();

  return (
    <Screen title={t('profiel.titel')} kop={<Paginakop titel={t('profiel.titel')} />}>
      {/*
        ⚠️ `onRetry` stond hier niet, en dat maakte dit scherm bij een laadfout
           volledig dood. Sinds QS8-1038 staat de lijst met onderdelen (en dus
           Account, met Uitloggen) hierbinnen; de retry is de uitweg.
      */}
      <AsyncView
        loading={loading}
        error={error}
        data={profiel ?? undefined}
        isEmpty={() => false}
        onRetry={herlaad}
        empty={{ symbool: 'onbekend', title: t('profiel.leeg_titel'), body: t('profiel.leeg_tekst') }}
      >
        {(p) => (
          <View style={styles.blokken}>
            {/*
              ⚠️ **Bovenaan en niet onderaan** — QS8-777 (besluit Quinten 20-11-2026). Wie hier komt omdat de stip op
                 de tab het zei, moet de kaart zien zonder te scrollen. Ook boven de lijst van QS8-1038.
            */}
            <MeldingenIngang />
            <Card>
              <View style={styles.kop}>
                <Avatar name={p.display_name} url={p.avatar_url} size={44} />
                <View style={styles.kopTekst}>
                  <Subheading>{p.display_name}</Subheading>
                  <Caption>
                    {p.wants_own_goal ? t('profiel.eigen_doel') : t('profiel.als_buddy')}
                  </Caption>
                </View>
              </View>
            </Card>
            {/*
              ⚠️ QS8-1038 en QS8-1039 (besluit Quinten 23-12-2026, indeling A): Profiel en Instellingen zijn één
                 scherm. Onder de naamkaart staan de acht onderdelen als rijen, zoals het profielmenu van InfluCoach;
                 elke rij opent `/instellingen/<id>`. Uitloggen staat sindsdien onder Account.
            */}
            <Onderdelenlijst />
            {/* QS8-1065 (K48): hier, want op een telefoon komt niemand op `/instellingen` zelf. */}
            <FeedbackIngang />
          </View>
        )}
      </AsyncView>
    </Screen>
  );
}


/**
 * De ingang naar `/meldingen` — QS8-586.
 *
 * ⚠️⚠️ **Dit is het schakeltje dat ontbrak.** `reports` had sinds QS8-232 een
 *    schrijfpad, policies, indexen en grendels, en 📏 **geen enkele lezer**: een
 *    melding werd netjes weggeschreven en er keek niemand naar. Een scherm
 *    zonder ingang is precies even onbereikbaar — dat is waarom
 *    `npm run schermingang:controle` bestaat — dus de lezer en zijn knop horen
 *    in dezelfde wijziging.
 *
 * ⚠️ **De vraag is "is er iets voor mij" en niet "ben ik beheerder".** Deze kaart
 *    vraagt de RPC om één rij en verschijnt alleen als die er is. Zo staat de rol
 *    nergens in de schermlaag: wie niets mag beoordelen, krijgt een lege lijst
 *    terug en ziet dus niets — en dat is dezelfde waarheid als op het scherm
 *    erachter, omdat het dezelfde functie is die hem geeft.
 *
 * ⚠️ Bij een storing blijft de kaart weg in plaats van met een foutbalk te
 *    staan, zelfde afweging als bij `Blokkades` (nu in `src/schermen/instellingen/PrivacyPaneel.tsx`): dit is een blok naast de
 *    instellingen, en wie hier komt kwam voor iets anders. De fout wordt wél
 *    gemeld — `fetchOpenstaandeMeldingen()` stuurt hem naar Sentry voordat hij
 *    werpt.
 */
function MeldingenIngang() {
  const router = useRouter();
  const { data, loading, error, herlaad } = useAsync(
    () => fetchOpenstaandeMeldingen({ limiet: 1 }),
    [],
  );

  // ⚠️ Alleen een geslaagde lading zet de stip om (`meldingstip.ts`): een storing is geen "er wacht niets".
  useEffect(() => {
    if (!loading && error === null && data !== undefined) zetMeldingWacht(data.length > 0);
  }, [loading, error, data]);

  if (loading) return null;

  /*
    ⚠️⚠️ **Een fout maakt deze kaart níet onzichtbaar, en dat is een bewuste
       afwijking van `Blokkades` hierboven.** Daar is wegblijven goed: wie op dit
       scherm komt, kwam voor iets anders. Hier is stilte de gevaarlijke
       richting — de moderator hoort dan nooit dát er iets wacht, en dat is
       precies het gat dat QS8-586 dichtte, één laag hoger. De beloftetest zegt
       het zelf: *de gevaarlijke richting is dat de knop te wéinig verschijnt.*
       Onwrikbare regel 16 vraagt bovendien een error-state, en `null` is er geen.
  */
  if (error !== null) {
    return (
      <Card>
        <Sectie symbool="meldingen" kop={t('meldingen.ingang_kop')}>
          <Body muted>{t('meldingen.ingang_storing')}</Body>
          <Pictogramknop glyph="refresh" accessibilityLabel={t('meldingen.ingang_opnieuw')} onPress={herlaad} />
        </Sectie>
      </Card>
    );
  }

  if (data === undefined || data.length === 0) return null;

  return (
    <Card>
      <Sectie symbool="meldingen" kop={t('meldingen.ingang_kop')} acties={<Pictogramknop glyph="bell-outline" accessibilityLabel={t('meldingen.ingang_knop')} onPress={() => router.push('/meldingen')} />}>
        <Body muted>{t('meldingen.ingang_tekst')}</Body>
      </Sectie>
    </Card>
  );
}

const styles = StyleSheet.create({
  // Dezelfde afstand als tussen de rijen eronder en de kaarten op een subpagina (#1061).
  blokken: { gap: KAARTAFSTAND },
  kop: { flexDirection: 'row', gap: space.blokGap, alignItems: 'center' },
  kopTekst: { gap: 2, flex: 1 },
});

// ⚠️ QS8-705: een renderfout op dit tabblad is een foutstaat met herstelknop en
//    geen wit scherm. Zie `src/shared/ui/TabFout.tsx`.
export { TabFout as ErrorBoundary } from '@/shared/ui';
