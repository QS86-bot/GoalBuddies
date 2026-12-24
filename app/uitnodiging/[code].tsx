import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ROUTE_AANMELDEN, useProfiel, useSession } from '@/modules/auth';
import {
  bewaarOpenstaandeUitnodiging,
  bewaarToegetredenGroep,
  fetchMijnLidmaatschap,
  fetchUitnodiging,
  type Uitnodiging,
  huddledagLabel,
  actieVoor,
  neemDeel,
  lidmaatschapStand,
  titelIsVerlopen,
  toontDoelen,
  uitnodigingsStand,
  toetredenMetSlot,
  maakToetredenSlot,
  type ToetredenUitvoer,
  vergeetOpenstaandeUitnodiging,
  zichtbaarheidLabels,
  uitnodigingKlassementTekst,
  legStandaardVast,
  zichtbaarheidUitleg,
} from '@/modules/buddies';
import { ToestemmingUitleg } from '@/schermen/groep';
import { Naamkaart } from '@/schermen/instellingen';
import { PrivacyLijst } from '@/schermen/privacy';
import { standVanUitnodiging, UitnodigingKern } from '@/schermen/uitnodiging';
import { t } from '@/shared/i18n';
import { toonNaam } from '@/shared/naam';
import { space } from '@/shared/theme';
import {
  Accountregel,
  AsyncView,
  Avatar,
  Body,
  Button,
  Caption,
  Card,
  Screen,
  Subheading,
  useAsync,
  Sectie,
  Knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * De gastvrije uitnodigingslink — QS8-59.
 *
 * ⚠️ Dit scherm is de eerste indruk van het product voor iemand die de app nog
 *    nooit gezien heeft. Een uitnodiging die op een loginscherm eindigt, is een
 *    verloren buddy — dat is de goedkoopste retentie-ingreep die er is, en de
 *    reden dat `app/_layout.tsx` deze route bewust buiten de routewacht houdt.
 *
 * ⚠️ De code wordt bewaard vóór er ergens heen genavigeerd wordt. Zonder dat
 *    overleeft hij het aanmelden niet: met e-mailbevestiging aan tikt iemand een
 *    mailtje aan, komt terug in een verse app-sessie, en dit scherm is dan allang
 *    weg. Dat is niet het randgeval maar het hoofdpad, en het scherm belooft er
 *    letterlijk het tegenovergestelde van.
 *
 * ⚠️ **Toetreden is altijd een tik op de knop, zonder uitzondering — QS8-964.** Ook na
 *    "account maken" en ook als de sessie verschijnt terwijl dit scherm openstaat: wie
 *    er dan inlogt, hoeft niet te zijn wie de link opende.
 */
export default function UitnodigingScherm() {
  useVolgTaal();
  const { code, van } = useLocalSearchParams<{ code: string; van?: string }>();
  const router = useRouter();
  const { session, loading: sessieLaadt } = useSession();
  const { profiel, zetProfiel } = useProfiel();
  const zonderNaam = profiel !== null && profiel.display_name === null;

  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [binnen, setBinnen] = useState<string | null>(null);

  // ⚠️ Onthouden vóór alles, en apart van het laden. Gaat de bezoeker hierna
  //    aanmelden, dan overleeft de uitnodiging de bevestigingsmail en de
  //    onboarding — ook als het ophalen mislukt.
  // ⚠️ QS8-964: pas als vaststaat wie er kijkt, want de link wordt op zijn naam bewaard.
  //    Van een ander is hij als de wacht dat zei (`van=ander`; dan is hij al vergeten en
  //    blijft hij dat) of als de opslag een ander account noemt (gewisseld met dit scherm open).
  const userId = session?.user.id ?? null;
  const [eigenaar, setEigenaar] = useState<string | null>(null);
  useEffect(() => {
    if (!code || sessieLaadt || van === 'ander') return;
    void bewaarOpenstaandeUitnodiging(code, userId).then(setEigenaar);
  }, [code, sessieLaadt, van, userId]);
  const vanAnder =
    userId !== null && (van === 'ander' || (eigenaar !== null && eigenaar !== userId));

  const {
    data: uitnodiging,
    loading,
    error,
    herlaad,
  } = useAsync(code ? () => fetchUitnodiging(code) : null, [code]);

  // ⚠️ QS8-708. De uitnodiging draagt het groeps-id; of dít account al lid is,
  //    leest de pagina uit zijn eigen lidmaatschapsrij (RLS: alleen de eigen rij
  //    of die van een groepsgenoot). `invite_preview()` blijft ongemoeid: aan een
  //    niet-lid vertelt dat antwoord niets nieuws.
  const groupId = uitnodiging?.group_id ?? null;
  const lidmaatschap = useAsync(
    groupId && userId ? () => fetchMijnLidmaatschap(groupId, userId) : null,
    [groupId, userId],
  );

  const stand = uitnodigingsStand({
    uitnodiging,
    ingelogd: session !== null,
    sessieLaadt,
    lidmaatschap: lidmaatschapStand({
      gevraagd: groupId !== null && userId !== null,
      laadt: lidmaatschap.loading,
      fout: lidmaatschap.error !== null,
      status: lidmaatschap.data?.status ?? null,
      antwoordVan: lidmaatschap.data?.user_id ?? null,
      gebruiker: userId,
    }),
  });
  const actie = actieVoor(stand, binnen);
  const alLidGroep = stand.soort === 'al-lid' ? stand.groupId : null;

  // Wie al lid is, of een code heeft die niet meer werkt, heeft de bewaarde code niet meer
  // nodig; blijft hij staan, dan stuurt de app hem bij de volgende start weer hierheen.
  // ⚠️ Na het bewaar-effect hierboven, en op dezelfde afhankelijkheden: vergeten komt als laatste.
  const uitgewerkt = alLidGroep !== null || stand.soort === 'ongeldig';
  useEffect(() => {
    if (uitgewerkt && !sessieLaadt) void vergeetOpenstaandeUitnodiging();
  }, [uitgewerkt, sessieLaadt, userId]);

  // ⚠️ QS8-712. Of het scherm er nog is en of het profiel inmiddels binnen is, wordt
  //    bij de afhandeling gevraagd en niet bij het starten van de toetreding: een
  //    effectronde die afloopt terwijl `neemDeel` loopt is geen reden om de
  //    uitkomst van een geslaagde toetreding weg te gooien.
  const gemount = useRef(true);
  const profielRef = useRef(profiel);
  useEffect(() => {
    gemount.current = true;
    return () => {
      gemount.current = false;
    };
  }, []);
  useEffect(() => {
    profielRef.current = profiel;
  }, [profiel]);
  // QS8-805: zelfde reden als `profielRef` — de sessie kan binnenkomen terwijl `neemDeel` loopt.
  const userIdRef = useRef(userId);
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  const uitvoer = useMemo<ToetredenUitvoer>(
    () => ({
      gemount: () => gemount.current,
      onboarded: () => Boolean(profielRef.current?.onboarded_at),
      vergeetCode: () => void vergeetOpenstaandeUitnodiging(),
      // QS8-805: de wacht stuurt na de onboarding naar deze groep.
      onthoudGroep: (groupId) => {
        if (userIdRef.current) void bewaarToegetredenGroep(userIdRef.current, groupId);
      },
      zetFout: setFout,
      zetBinnen: setBinnen,
      naarGroep: (groupId) => router.replace(`/groep/${groupId}`),
    }),
    [router],
  );

  // ⚠️ QS8-716. Eén slot, zodat twee tikken geen twee toetredingen zijn; `bezig` volgt eruit.
  //    `useState` en niet `useMemo`: dit slot is een correctheidsgrendel, en React
  //    mag een memo weggooien (Fast Refresh doet dat altijd). Een nieuw slot
  //    midden in een toetreding laat een tweede toe.
  const [slot] = useState(() => maakToetredenSlot(setBezig));

  // ⚠️ QS8-925. Alleen de knop onder de uitleg legt een ja vast. Vanzelf toetreden, de instapwacht en een ingetypte code
  //    doen dat niet: daar heeft niemand de uitleg voor zich, en dan vraagt de groepskaart het.
  const metStandaard = uitnodiging?.ruim_standaard === true;
  const deelnemen = useCallback(() => {
    if (!code) return;
    setFout(null);
    void toetredenMetSlot(code, { slot, uitvoer, toetreden: metStandaard ? neemDeelMetStandaard : neemDeel });
  }, [code, slot, uitvoer, metStandaard]);

  // Zonder deze knop zou de app je bij elke start opnieuw hierheen sturen.
  const nietNu = useCallback(() => {
    void vergeetOpenstaandeUitnodiging().then(() => router.replace('/'));
  }, [router]);

  return (
    <Screen
      title={titelIsVerlopen(stand) ? t('uitnodiging.titel_verlopen') : t('uitnodiging.titel')}
      eyebrow={t('uitnodiging.eyebrow')}
      terug={{ naar: '/' }}
    >
      <AsyncView
        loading={loading}
        error={error}
        data={uitnodiging ?? undefined}
        isEmpty={() => false}
        onRetry={herlaad}
        empty={{
          symbool: 'onbekend', title: t('uitnodiging.leeg_titel'),
          body: t('uitnodiging.leeg_tekst'),
        }}
      >
        {(u) => (
          <View style={styles.lijst}>
            {stand.soort === 'al-lid' && binnen === null ? (
              <AlLidKaart groupId={stand.groupId} />
            ) : null}

            {stand.soort === 'al-lid' && binnen === null ? null : (
              <UitnodigingKern naam={u.group_name} zichtbaarheid={u.zichtbaarheid} ruimStandaard={u.ruim_standaard}>
                <UitnodigingDetail u={u} />
              </UitnodigingKern>
            )}

            <Card>
              {stand.soort === 'al-lid' && binnen === null ? <Subheading>{u.group_name}</Subheading> : null}
              <Caption>
                {ledenregel(u.member_count, u.huddle_day)}
              </Caption>

              {u.members.map((lid, i) => (
                <View key={`${lid.display_name}-${i}`} style={styles.lid}>
                  <Avatar name={toonNaam(lid.display_name)} url={lid.avatar_url} />
                  <View style={styles.lidTekst}>
                    <Body>{toonNaam(lid.display_name)}</Body>
                    {/*
                      Geen doel gekoppeld is geen tekortkoming: het betekent
                      alleen dat deze persoon niets met de groep deelt. Wie geen lid
                      is, krijgt nooit een doel te zien (migratie 0368).
                    */}
                    {toontDoelen(stand, u.detailed) ? (
                      <Caption>{lid.goal_title ?? t('uitnodiging.geen_gedeeld_doel')}</Caption>
                    ) : null}
                  </View>
                </View>
              ))}

              {toontDoelen(stand, u.detailed) ? null : <Caption>{t('uitnodiging.pas_bij_meedoen')}</Caption>}
            </Card>

            {/*
              ⚠️ **Wat een open groep van jou ziet, staat boven de knop**, in de kern
                 bovenaan (`UitnodigingKern`, QS8-1066 K10). Meedoen met een open
                 groep maakt de gemiste weken van déze bezoeker zichtbaar voor de
                 anderen, zonder systeembericht. Dit scherm is de enige plek waar
                 dat feit kan staan. Besluit A41; migratie 0080 zet `zichtbaarheid`
                 daarom ook in het antwoord voor wie nog geen account heeft.

                 De uitleg van de toestemming blijft open staan, ook nu de rest
                 achter de link zit: meedoen met zo'n groep legt een ja vast.
            */}
            {(stand.soort === 'al-lid' && binnen === null) || !u.ruim_standaard ? null : (
              <Card nested>
                <Sectie kop={t('toestemming.titel_standaard')}>
                  <ToestemmingUitleg />
                  <Caption>{t('toestemming.standaard_uitleg')}</Caption>
                </Sectie>
              </Card>
            )}

            {binnen === null && stand.soort !== 'al-lid' ? <AccountBlok /> : null}

            {actie === 'controleren' ? <Caption>{t('uitnodiging.controleren')}</Caption> : null}

            {actie === 'binnen' ? (
              <Card>
                <Subheading>{t('uitnodiging.al_lid')}</Subheading>
                <Body muted>
                  {profiel?.onboarded_at
                    ? t('uitnodiging.doorsturen')
                    : t('uitnodiging.eerst_profiel')}
                </Body>
                {/*
                  ⚠️ Altijd een knop. Een scherm dat zegt "maak eerst je profiel
                     af" zonder te zeggen waar, is een doodlopend pad — en de
                     routewacht slaat deze route juist bewust over.
                */}
                <Button symbool="arrow-right"
                  variant="primair"
                  block
                  onPress={() =>
                    router.replace(
                      profiel?.onboarded_at ? `/groep/${binnen}` : '/onboarding/uitleg',
                    )
                  }
                >
                  {profiel?.onboarded_at
                    ? t('uitnodiging.naar_groep')
                    : t('uitnodiging.profiel_afmaken')}
                </Button>
              </Card>
            ) : null}

            {actie === 'deelnemen' ? (
              <>
                {vanAnder ? <Body>{t('uitnodiging.van_ander')}</Body> : null}
                {/*
                  ⚠️ QS8-1074: zonder naam doe je niet mee aan een groep, en de database weigert
                     het ook (`lid_heeft_een_naam()`, 0447). Een nieuw account heeft hier nog geen
                     naam: de onboarding komt pas ná het toetreden. Dus eerst de naam, hier.
                */}
                {zonderNaam && userId !== null ? (
                  <Naamkaart naam="" userId={userId} onOpgeslagen={zetProfiel} />
                ) : null}
                <Knoppenrij>
                  <Button symbool="account-multiple-plus-outline" variant="primair" busy={bezig} disabled={zonderNaam} onPress={deelnemen}>
                    {t('uitnodiging.deelnemen')}
                  </Button>
                  <Button symbool="close" variant="secundair" disabled={bezig} onPress={nietNu}>
                    {t('uitnodiging.niet_nu')}
                  </Button>
                </Knoppenrij>
              </>
            ) : null}

            {actie === 'inloggen' ? (
              <>
                {/*
                  ⚠️ Rechtstreeks op het aanmeldformulier (QS8-248). Wie een
                     uitnodiging krijgt is bijna altijd nieuw; het scherm zelf
                     opent standaard op inloggen, want dat is het geval dat
                     honderden keren voorkomt.
                */}
                <Button symbool="account-outline" variant="primair" block onPress={() => router.push(ROUTE_AANMELDEN)}>
                  {t('uitnodiging.inloggen')}
                </Button>
                <Caption>{t('uitnodiging.blijft_bewaard')}</Caption>
              </>
            ) : null}

            {lidmaatschap.error ? <Caption>{t('uitnodiging.lid_onbekend')}</Caption> : null}
            {fout === null ? null : <Caption danger>{fout}</Caption>}
          </View>
        )}
      </AsyncView>

      {titelIsVerlopen(stand) ? (
        <Button variant="secundair" block onPress={() => router.replace('/aanmelden')}>
          {t('uitnodiging.rondkijken')}
        </Button>
      ) : null}
    </Screen>
  );
}

/** Aansluiten via de knop onder de uitleg, en daarna het ja vastleggen. Mislukt dat tweede, dan vraagt de groep het. */
async function neemDeelMetStandaard(code: string): ReturnType<typeof neemDeel> {
  const uitkomst = await neemDeel(code);
  if (uitkomst.ok) await legStandaardVast(uitkomst.waarde);
  return uitkomst;
}

/** Zonder ledental (0417: de link is dit uur vaak geopend) blijft de huddledag over; nooit "null leden". */
function ledenregel(aantal: number | null, huddledag: number): string {
  const dag = huddledagLabel(huddledag).toLowerCase();
  if (aantal === null) return t('uitnodiging.leden_onbekend', { dag });
  return t(aantal === 1 ? 'uitnodiging.leden_een' : 'uitnodiging.leden_meer', { n: aantal, dag });
}

/**
 * Het account staat bij de knop en niet bovenaan — QS8-708. Bovenaan is het op een
 * telefoon al uit beeld op het moment dat je beslist.
 *
 * ⚠️ Niets tonen zolang de sessie laadt: dan zegt "je bent niet ingelogd" iets
 *    wat nog niet vaststaat.
 */
function AccountBlok() {
  const { session, loading } = useSession();
  const { profiel } = useProfiel();
  if (loading) return null;
  return (
    <View>
      <Accountregel
        ingelogd={session !== null}
        naam={profiel?.display_name ?? null}
        adres={session?.user.email ?? null}
      />
      {session ? <Caption>{t('account.verkeerd_account')}</Caption> : null}
    </View>
  );
}

/** Een bestaand lid ziet dit bovenaan, vóór de uitleg voor nieuwkomers. */
function AlLidKaart({ groupId }: { readonly groupId: string }) {
  const router = useRouter();
  return (
    <Card>
      <Sectie kop={t('uitnodiging.al_lid_titel')}>
        <Body muted>{t('uitnodiging.al_lid_tekst')}</Body>
        <AccountBlok />
        <Button symbool="arrow-right" variant="primair" block onPress={() => router.replace(`/groep/${groupId}`)}>
          {t('uitnodiging.naar_groep')}
        </Button>
      </Sectie>
    </Card>
  );
}

const styles = StyleSheet.create({
  lijst: { gap: space.blokGap },
  lid: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  lidTekst: { flex: 1, gap: 2 },
});

/**
 * Wat de groep precies ziet, achter de link van `UitnodigingKern` — QS8-1066, K10.
 *
 * ⚠️ Dezelfde twee kaarten als vóór K10, op één ding na: de zin over een open groep is niet meer rood. "Open" is een
 *    keuze van de groep en geen gevaar. Dat hij er staat, is wel gebleven (besluit A41).
 */
function UitnodigingDetail({ u }: { readonly u: Uitnodiging }) {
  return (
    <>
      <Card nested>
        <Subheading>{zichtbaarheidLabels()[u.zichtbaarheid]}</Subheading>
        <Body muted>{zichtbaarheidUitleg(u.ruim_standaard)[u.zichtbaarheid]}</Body>
        <Caption>{uitnodigingKlassementTekst(u.klassement_aan, u.teamgroep)}</Caption>
        {u.zichtbaarheid === 'open' ? <Caption>{t('uitnodiging.open_waarschuwing')}</Caption> : null}
      </Card>

      {/* QS8-1066, K09: dezelfde lijst als op het groepsscherm en in je privacyinstellingen. */}
      <Card nested>
        <PrivacyLijst stand={standVanUitnodiging(u)} />
      </Card>

      <Card nested>
        <Sectie kop={t('uitnodiging.wat_je_doet')} hulp={t('uitnodiging.uitleg_kern')} hulpNormaal>
          {/*
            ⚠️ Voorwaardelijk sinds besluit A41. Hier stond onvoorwaardelijk "Niemand in de groep ziet het", drie
               kaarten onder de waarschuwing dat een open groep je gemiste weken wél ziet.
          */}
          <Body muted>
            {u.zichtbaarheid === 'open'
              ? t('uitnodiging.uitleg_missen_open')
              : u.ruim_standaard
                ? t('toestemming.standaard_missen_ruim')
                : t('uitnodiging.uitleg_missen_beschermd')}
          </Body>
        </Sectie>
      </Card>
    </>
  );
}
