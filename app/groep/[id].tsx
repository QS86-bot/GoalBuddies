import type { KettingStand } from '@/shared/standen';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { clientEnv } from '@/lib/env';
import { useProfiel, useSession } from '@/modules/auth';
import {
  fetchDezeWeek,
  fetchPauzes,
  fetchGroepXp,
  fetchGroep,
  klassementPlek,
  kijkerOntbreekt,
  leesVanafJa,
  fetchGroepsoverzicht,
  fetchGroepsteller,
  fetchKettingStand,
  fetchKlassement,
  fetchMijnLidmaatschap,
  fetchUitnodigingWeg,
  huddledagLabel,
  huidigeGroepsperiode,
  isHuddledagVandaag,
  koppelDoelAanGroep,
  ontkoppelDoelVanGroep,
  type DezeWeekPerLid,
  type PauzePerLid,
  type NiveauPerLid,
  type Groep,
  type Groepslid,
  type Groepsteller,
  type Klassementsrij,
  type Pagina,
  type Zichtbaarheid,
  deelbaarBericht,
  isTeamgroep,
  verlaatGroep,
  zichtbaarheidLabels,
} from '@/modules/buddies';
import { fetchStrafDoelen } from '@/modules/commitments';
import { fetchGroepsdagzetten, kanDelenIn } from '@/modules/completions';
import { fetchGroepshelden, heldTekstSleutel, type Groepsheldrij } from '@/modules/helden';
import {
  beslisDeadlineVerzoek,
  fetchOpenVerzoekenVoorGroep,
  type DeadlineVerzoek,
} from '@/modules/goals';
import { fetchIsTeamgroep } from '@/modules/organisaties';
import { DeelStap } from '@/schermen/doel/DeelBevestiging';
import {
  DempGroep,
  GedeeldBlok,
  GroepLijst,
  GroepsDagzetten,
  groepInhoud,
  GroepstakenKaart,
  KlassementNiemand,
  KlassementUitnodiging,
  laadKoppelbaar,
  NuBlok,
  ToestemmingVraag,
  UitdagingBanner,
  type DagzettenUitkomst,
} from '@/schermen/groep';
import { PrivacyOverzicht } from '@/schermen/privacy';
import { AlleKlassementenKnop, KlassementRegel } from '@/schermen/klassementen';
import { opmaaktaal, t } from '@/shared/i18n';
import { toonDatum } from '@/shared/time';
import {
  AlleenSchermlezer,
  AsyncView,
  useAsync,
  Blokfout,
  Body,
  Button,
  Pictogramknop,
  bevestigingen,
  Bevestiging,
  Caption,
  Card,
  Choice,
  Groepskaart,
  Field,
  Ketting,
  MemberRow,
  MilestoneProgress,
  Screen,
  Sectie,
  Regel,
  Subheading,
  knoppenrij,
  Knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Het groepsoverzicht — QS8-55, en de diepe link `goalbuddies://groep/<id>`.
 *
 * ⚠️ Dit is het scherm waar domeinregel 7 het scherpst geldt: alles wat hier
 *    staat, gaat over iemand ánders. Wat er staat is daarom uitsluitend wat er
 *    wél is: het gekoppelde doel, mijlpaalvoortgang (loopt alleen omhoog), de
 *    reeks en of iemand deze periode al afgesloten heeft.
 *
 *    Wat er níét staat, staat er met opzet niet: geen puntentotaal, geen gemiste
 *    weken, geen "loopt achter". `points_ledger` blijft eigenaar-only in élke
 *    stand — besluit A42, en dat is apart genomen.
 *
 * ⚠️ **Dit stond hier tot 24-08 anders, en het klopte niet meer.** Er stond dat
 *    de databasefunctie de beste reeks "niet eens teruggeeft" (migratie 0016 en
 *    0019). Sinds besluit A41 en migratie 0078 geeft `group_overview()` hem wél
 *    terug — en dit scherm tóónt hem, via `MemberRow`. De bescherming is
 *    verhuisd van "de kolom bestaat niet" naar "de kolom is leeg": een `case` in
 *    `group_visible_streaks` vult `best_streak` en `last_cycle_start` alleen
 *    voor de eigenaar zelf en voor een lid van een ópen groep, en levert
 *    daarbuiten `null`.
 *
 *    Dat is aantoonbaar zwakker dan wat er stond — een kolom die er niet is, kan
 *    niet lekken; een `case` kan verkeerd geschreven worden. De afweging tegen
 *    een tweede view en tegen een functie staat in de kop van 0078. Wat het
 *    vasthoudt zijn `tests/rls/epic13.test.ts` (beide standen, plus de view
 *    rechtstreeks) en `tests/rls/policies.test.ts` (de beschermde stand).
 *
 *    ⚠️ Wie hier een veld bij wil zetten, gaat dus niet meer af op "de functie
 *    geeft het toch niet terug". Die garantie bestaat niet meer.
 *
 * ⚠️ Alleen de lópende periode. Binnen een periode betekent "nog niet
 *    afgesloten" precies dat en niets meer; zou dit scherm ook oude perioden
 *    tonen, dan wordt afwezigheid met terugwerkende kracht een oordeel.
 *
 * ⚠️ De id in de URL geeft geen toegang. `group_overview` is SECURITY INVOKER en
 *    `groups_select` eist lidmaatschap, dus een niet-lid krijgt niets — en dat
 *    ziet er hetzelfde uit als een groep die niet bestaat.
 */
/**
 * De kop van de pagina — QS8-778. "Jouw groep" zolang de groep laadt, met de naam zodra hij er is, en neutraal
 * "Groep" als de lading klaar is en er geen groep is (geen lid, of weg): "Jouw groep" boven "deze groep is er niet
 * voor jou" spreekt zichzelf tegen (critical-user, 20-11-2026).
 */
function kopVan(stand: { readonly groep: { readonly name: string } | null } | undefined): string {
  if (stand === undefined) return t('groepdetail.titel');
  return stand.groep === null
    ? t('groepdetail.titel_zonder_groep')
    : t('groepdetail.titel_naam', { naam: stand.groep.name });
}

/**
 * De hulptekst bij de ledenlijst. De uitleg over "deze week" staat er alleen als er iemand is die het deelt: in een
 * teamgroep of een groep zonder ja zou ze een regel uitleggen die nergens staat.
 */
function ledenHulp({ groep, dezeWeek, pauzes }: Pick<Stand, 'groep' | 'dezeWeek' | 'pauzes'>): string | undefined {
  // ⚠️ Deze uitleg gaat over wat de groep ziet en blijft dus in beeld (register van QS8-920); de uitleg van het
  //    bolletje staat sinds QS8-920 achter de i. Batch M: de pauzezin van QS8-958 hoort bij wat de groep ziet.
  const zinnen: string[] = [];
  if (groep !== null && dezeWeek !== null && dezeWeek.size > 0) {
    zinnen.push(t('groepdetail.deze_week_uitleg', { dag: huddledagLabel(groep.huddle_day).toLowerCase() }));
  }
  if (pauzes.size > 0) zinnen.push(t('groepdetail.pauze_uitleg'));
  return zinnen.length === 0 ? undefined : zinnen.join(' ');
}

export default function GroepDetail() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { userId } = useSession();
  const { profiel } = useProfiel();

  const {
    data: stand,
    loading,
    error,
    herlaad,
  } = useAsync(id && userId ? () => laadGroep(id, userId) : null, [id, userId]);

  return (
    <Screen
      terug={{ naar: '/groep' }} acties={stand?.beheerder ? <Pictogramknop glyph="cog-outline" accessibilityLabel={t('groepdetail.beheren')} onPress={() => router.push(`/groep/beheer/${id}`)} /> : undefined}
      title={kopVan(stand)}
      eyebrow={
        stand?.groep
          ? // ⚠️ **De dag zelf krijgt een eigen zin en niet een dagnaam (QS8-199).**
            //    De huddledag bepaalt de weekafsluiting, De Ketting en het
            //    groepsoverzicht, en er was niets dat hem markeerde wanneer hij er
            //    was. "HUDDLEDAG ZONDAG" op zondag laat de lezer dat zelf
            //    uitrekenen.
            //
            // ⚠️ De vraag "is het vandaag?" wordt hier niet beantwoord maar
            //    gesteld: `isHuddledagVandaag()` leest de klok van de groep, in de
            //    tijdzone van de groep. Een component die `getDay()` doet, rekent
            //    in de tijdzone van het toestel — correctheidsregel 7.
            isHuddledagVandaag(stand.groep)
            ? t('groepdetail.eyebrow_vandaag')
            : t('groepdetail.eyebrow', {
                dag: huddledagLabel(stand.groep.huddle_day),
              })
          : undefined
      }
    >
      <AsyncView
        loading={loading}
        error={error}
        data={stand ?? undefined}
        isEmpty={(s) => s.overzicht.rijen.length === 0}
        onRetry={herlaad}
        empty={{
          symbool: 'onbekend', title: t('groepdetail.geen_lid_titel'),
          body: t('groepdetail.geen_lid_tekst'),
        }}
      >
        {(s) => (
          <GroepLijst>
            {/* QS8-925: bovenaan, want het is een vraag aan jou. Verdwijnt zodra je ja of nee zei. */}
            <ToestemmingVraag groupId={id ?? ''} />
            {/* QS8-1066 (K34): wat er nu te doen is, bovenaan. Alleen verplaatst, niets nieuws opgehaald (domeinregel 7). */}
            <NuBlok groupId={id ?? ''}>
              {userId ? <DeadlineVerzoeken groupId={id ?? ''} userId={userId} onBeslist={herlaad} /> : null}
            </NuBlok>
            {/*
              ⚠️ **De stand hoort hier te staan en niet alleen op het beheerscherm.**
                 Tot 24-08 kon een gewoon lid nergens zien of zijn groep open of
                 beschermd was: de keuze stond op `groep/nieuw`, op het
                 beheerscherm (alleen beheerders) en op de uitnodigingspagina
                 (alleen vóór het meedoen). Het enige signaal daarna was één
                 chatregel — zonder pushmelding, want `0053_notificaties.sql` kent
                 dat soort niet. Wie drie dagen niet in de chat keek, wist het
                 niet.
                 Grens 3 van besluit A41 legt het omzetten naast een commitment
                 device, en dat is bij uitstek iets wat continu zichtbaar hoort te
                 zijn en niet één keer aangekondigd. Gevonden door beide
                 reviewrondes van 24-08.
            */}
            {s.groep === null ? null : (
              <Caption>
                {t('groepdetail.zichtbaarheid', {
                  stand: zichtbaarheidLabels()[s.groep.zichtbaarheid as Zichtbaarheid],
                })}
              </Caption>
            )}

            {/* QS8-1066 (K34): de inhoudsopgave is alleen voor schermlezers. */}
            {s.groep === null ? null : (
              <AlleenSchermlezer>
              <Caption>
                {t('groepdetail.inhoud', {
                  onderdelen: groepInhoud({
                    klassement: ['lijst', 'niemand'].includes(
                      klassementPlek(s.klassement, s.groep, s.beheerder, s.uitnodigingWeg),
                    ),
                    helden: s.groep.zichtbaarheid === 'open' && !isTeamgroep(s.groep),
                    dagzetten: s.dagzetten.staat === 'ok' && s.dagzetten.pagina.rijen.length > 0,
                    kanUitnodigen:
                      deelbaarBericht(s.groep, clientEnv().appUrl, profiel?.display_name) !== null,
                  })
                    .map((sleutel) => t(sleutel))
                    .join(', '),
                })}
              </Caption>
              </AlleenSchermlezer>
            )}

            {s.groep?.status === 'sleeping' ? (
              <Card nested>
                <Body muted>{t('groepdetail.slaapt')}</Body>
              </Card>
            ) : null}

            {/* De aftelling van een uitdaging (QS8-935). Teamgroep, automatische groep en archief: de database geeft niets. */}
            {s.groep === null ? null : <UitdagingBanner groep={s.groep} />}

            {/*
              ⚠️ Bovenaan, vóór de ledenlijst. QS8-80 vraagt De Ketting als "de
                 belangrijkste gedeelde teller", en dat is een plaatsingskeuze:
                 het eerste wat je ziet is wat jullie sámen hebben, niet hoe
                 iedereen er los voor staat. Zou hij onder de ledenlijst staan,
                 dan lees je eerst de personen en daarna pas de groep.
            */}
            {s.ketting.staat === 'ok' ? (
              <Card>
                <Ketting stand={s.ketting.stand} />
              </Card>
            ) : null}

            {/*
              ⚠️ Een storing zegt dat hij een storing is. Hiervóór verdween De
                 Ketting bij een fout net zo geruisloos als bij "je bent geen
                 lid", en dan weet een lid niet of hij iets kapot ziet of niet.
            */}
            {s.ketting.staat === 'fout' ? <Blokfout inKaart kop={t('groepdetail.ketting_mislukt')} onOpnieuw={herlaad} /> : null}

            {/*
              ⚠️ De teller staat bij De Ketting en niet bij het klassement, want
                 het is hetzelfde soort getal: een optelling over de hele groep
                 zonder namen. Hij staat in béide zichtbaarheidstanden — dat is
                 de vorm die besluit A42 zelf al toestond.
            */}
            {s.groep === null ? null : (
              <Groepskaart
                teller={
                  s.teller.staat === 'ok'
                    ? s.teller.teller
                    : s.teller.staat === 'fout'
                      ? 'fout'
                      : { weken: 0, mijlpalen: 0 }
                }
                leden={s.overzicht.totaal}
                uitnodiging={deelbaarBericht(s.groep, clientEnv().appUrl, profiel?.display_name)}
              />
            )}

            {/* De kaart zegt zelf al dat de teller ontbreekt; dit meldt het aan de bundel, die opnieuw laadt. */}
            {s.teller.staat === 'fout' ? <Blokfout kop={t('klassement.teller_mislukt')} onOpnieuw={herlaad} /> : null}

            <Card>
              {/*
                ⚠️ "Nog niets deze week" is geen oordeel en de rij zegt dat ook
                   niet: MemberRow laat een leeg vak zien in plaats van een grijs
                   kruisje.
              */}
              <Sectie symbool="leden" kop={t('groepscherm.wie_meedoen')} hulp={ledenHulp(s)} toelichting={t('leden.week_rond_uitleg')} acties={<Pictogramknop glyph="account-multiple-outline" accessibilityLabel={t('groepdetail.naar_leden')} onPress={() => router.push(`/groep/leden/${id}`)} />} />

              {s.overzicht.rijen.map((lid) => (
                <MemberRow
                  key={lid.user_id}
                  name={lid.display_name}
                  streak={lid.current_streak ?? 0}
                  closedThisPeriod={lid.closed_this_period}
                  bestStreak={lid.best_streak}
                  // ⚠️ `?? null` en nooit een standaard: wie er niet in staat, deelt dit niet of nog niet (QS8-927).
                  dezeWeek={s.dezeWeek?.get(lid.user_id) ?? null}
                  pauze={s.pauzes.get(lid.user_id) ?? null}
                  niveau={s.niveaus.get(lid.user_id) ?? null}
                />
              ))}

              {/* Eén regel over de lijst en niet per lid: bij een storing weten we van niemand iets. */}
              {s.dezeWeek === null ? <Blokfout kop={t('groepdetail.deze_week_mislukt')} onOpnieuw={herlaad} /> : null}

              {s.overzicht.meer ? (
                <Caption>
                  {t('groepscherm.leden_van_totaal', {
                    getoond: s.overzicht.rijen.length,
                    totaal: s.overzicht.totaal,
                  })}
                </Caption>
              ) : null}

              {/*
                ⚠️ QS8-232. De ingang naar melden, blokkeren en — voor een
                   beheerder — iemand uit de groep zetten. Hij staat hier en niet
                   achter de beheerderinstellingen: die zijn onbereikbaar voor
                   precies de leden die dit nodig hebben.
              */}
            </Card>

            {/* QS8-956: alleen als iemand er een deelde. Een lege kaart zou zeggen dat er iets ontbreekt (domeinregel 9). */}
            <GroepsDagzetten groupId={id ?? ''} uitkomst={s.dagzetten} onHerlaad={herlaad} />

            {/*
              ⚠️ **Ná de ledenlijst en niet ervoor.** Het eerste wat je op dit
                 scherm ziet hoort te zijn wat jullie sámen hebben en wie er
                 meedoet; pas daarna hoe iedereen ervoor staat. Zou het
                 klassement bovenaan staan, dan is het eerste wat een lid van
                 zijn groep leest een ranglijst.

              ⚠️ Dit blok staat er in élke groep, en verbergt niets. Sinds A57 (QS8-666) hangt het klassement
                 aan `groups.klassement_aan` en niet meer aan de zichtbaarheid: heeft de groep het, dan geeft
                 `groep_klassement()` rijen terug en tekent de kaart ze; heeft de groep het niet, dan geeft
                 de RPC nul rijen en komt er voor een beheerder een uitnodiging voor in de plaats. De regel
                 staat in 0333 en niet hier. Een scherm dat de regel zelf zou moeten kennen, is een regel die met
                 één verzoek aan PostgREST te omzeilen valt.
            */}
            {klassementPlek(s.klassement, s.groep, s.beheerder, s.uitnodigingWeg) === 'uitnodiging' ? (
              <KlassementUitnodiging groupId={s.groep?.id ?? ''} userId={userId ?? ''} onTerug={herlaad} />
            ) : klassementPlek(s.klassement, s.groep, s.beheerder, s.uitnodigingWeg) === 'niemand' ? (
              <KlassementNiemand />
            ) : (
              <GroepsklassementKaart
                uitkomst={s.klassement}
                vanafJa={leesVanafJa(s.groep)}
                mijnId={userId ?? ''}
                onOpnieuw={herlaad}
              />
            )}

            {/*
              ⚠⚠ Een éígen kaart, en met opzet niet in of naast het klassement.
                 Besloten bij QS8-493. `trigger = 'misser'` betekent dat iemand
                 iets gemist heeft; dat mag een open groep zien (A41, rij 37),
                 maar naast een ranglijstpositie wordt het een ranglijst mét
                 schandpaal. De regel zegt wát er zichtbaar is, niet wáárnaast
                 het hoort.

              ⚠️ Niet meer dezelfde poort als het klassement (A57, 0333): de heldenlijst blijft aan
                 de zichtbaarheid hangen, het klassement aan een eigen schakelaar. In een
                 beschermde groep geeft `groep_helden()` nul rijen en rendert dit niets.
                 De regel staat in 0268, niet hier.
            */}
            <HeldenKaart
              uitkomst={s.helden}
              open={s.groep?.zichtbaarheid === 'open' && !isTeamgroep(s.groep)}
              onOpnieuw={herlaad}
            />

            {/*
              ⚠️ Twee aparte schermen en niet één. De weekafsluiting is één kaart
                 die als een vergadering hoort te lezen; de chat is een doorlopend
                 gesprek. Zet je ze op één scherm, dan wordt de kaart een bericht
                 tussen de berichten — en dat is precies wat het acceptatiecriterium
                 van 7.5 uitsluit.
            */}

            {isTeamgroep(s.groep) ? null : <GroepstakenKaart key={id} groupId={id ?? ''} userId={userId ?? ''} />}
            {s.groep === null || !kanDelenIn(s.groep) || !userId ? null : (
              <GedeeldBlok groupId={s.groep.id} userId={userId} />
            )}

            <TeamdoelenIngang groupId={id} />

            {s.overzicht.rijen
              .filter((lid) => lid.goal_id !== null)
              .map((lid) => (
                <DoelKaart
                  key={lid.user_id}
                  lid={lid}
                  vanMij={lid.user_id === userId}
                  groupId={id ?? ''}
                  onGewijzigd={herlaad}
                />
              ))}

            <KoppelDoel
              groupId={id ?? ''}
              naam={s.groep?.name ?? ''}
              organisatie={s.groep?.organization_id ?? null}
              zichtbaarheid={(s.groep?.zichtbaarheid ?? 'beschermd') as Zichtbaarheid}
              onGekoppeld={herlaad}
            />

            {/* QS8-1066, K09: wat deze groep van jou ziet, en wat nooit. */}
            <PrivacyOverzicht groupId={id ?? ''} />

            {/*
              ⚠️ **Hier en niet op het beheerscherm.** Dat scherm is alleen voor
                 beheerders, en juist een gewoon lid moet kunnen vertrekken.
                 Onderaan, onder "Groep beheren", om dezelfde reden als de
                 archiefkaart daar onderaan staat: dit is de zwaarste knop op dit
                 scherm.
            */}
            <DempGroep groupId={id ?? ''} userId={userId ?? ''} />

            <VerlaatGroep groupId={id ?? ''} userId={userId ?? ''} leden={s.overzicht.rijen} />
          </GroepLijst>
        )}
      </AsyncView>

      <Button symbool="arrow-left" variant="stil" block onPress={() => router.replace('/groep')}>
        {t('groepdetail.naar_groepen')}
      </Button>
    </Screen>
  );
}

/**
 * Een groep verlaten — QS8-57, PRD 5.6.
 *
 * ⚠️ **De uitleg noemt wat er blíjft en niet alleen wat er weggaat.** Dat is de
 *    helft die iemand nodig heeft: wie niet weet of zijn reeks en zijn punten
 *    het vertrek overleven, blijft uit voorzorg in een groep zitten waar hij
 *    niet meer wil zijn. Domeinregel 10 zegt dat de reeks de gebruiker dient.
 *
 * ⚠️ **"Ben ik de laatste beheerder" is hier een UI-hint en geen autorisatie.**
 *    De afleiding uit de al geladen ledenlijst bepaalt alleen óf de
 *    opvolgerkeuze getoond wordt. Heeft dit scherm het mis — een verouderde
 *    lijst, een tweede tabblad dat net iemand promoveerde — dan weigert de RPC
 *    met `last_admin` en staat die melding eronder. De grens ligt in de
 *    database, zoals altijd.
 *
 * ⚠️ **Geen tweede query voor de opvolgerkeuze.** De ledenlijst is al geladen en
 *    een groep is op twaalf leden gemaximeerd, dus pagina 0 bevat ze altijd. Een
 *    eigen `fetch` hier zou een N+1 zijn op het drukste scherm van de app
 *    (schaalbaarheidsregel 12).
 */
function VerlaatGroep({
  groupId,
  userId,
  leden,
}: {
  readonly groupId: string;
  readonly userId: string;
  readonly leden: readonly Groepslid[];
}) {
  const router = useRouter();
  const [vraag, setVraag] = useState(false);
  const [opvolger, setOpvolger] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  // ⚠️ `!== 'inactive'` en niet `=== 'active'`. Dat is de definitie die migratie
  //    0066 (M1) als de enige juiste heeft vastgelegd, en het is dezelfde die
  //    `verlaat_groep()` gebruikt. Zouden deze twee uiteenlopen, dan toont dit
  //    scherm een keuze die de database weigert, of andersom.
  const anderen = leden.filter((l) => l.user_id !== userId && l.member_status !== 'inactive');
  const ikBenBeheerder = leden.some((l) => l.user_id === userId && l.role === 'admin');
  const andereBeheerders = anderen.filter((l) => l.role === 'admin').length;
  const laatsteBeheerder = ikBenBeheerder && andereBeheerders === 0 && anderen.length > 0;
  const laatsteLid = anderen.length === 0;

  async function verlaat() {
    setBezig(true);
    setFout(null);

    const uitkomst = await verlaatGroep(groupId, true, opvolger ?? undefined);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    // ⚠️ Weglopen en niet herladen, dezelfde reden als bij `archiveerGroep()`:
    //    `is_group_member()` is direct hierna onwaar, dus elke query op dit
    //    scherm geeft leeg terug en de gebruiker zou een lege staat zien als
    //    antwoord op een geslaagde handeling. `bezig` blijft staan tot de
    //    navigatie voorbij is.
    router.replace('/groep');
  }

  return (
    <Card>
      <Sectie symbool="verlaten" kop={t('verlaten.titel')} hulp={t('verlaten.uitleg')} />
      <Caption>{t('verlaten.blijft')}</Caption>

      {laatsteLid ? <Caption>{t('verlaten.laatste_lid')}</Caption> : null}

      {vraag ? (
        <>
          {laatsteBeheerder ? (
            <Choice
              label={t('verlaten.opvolger_titel')}
              hint={t('verlaten.opvolger_uitleg')}
              opties={anderen.map((l) => ({ waarde: l.user_id, label: l.display_name }))}
              waarde={opvolger ?? ''}
              onKies={(waarde) => setOpvolger(waarde)}
              disabled={bezig}
            />
          ) : null}

          <Bevestiging
            tekst={bevestigingen().groepVerlaten}
            bezig={bezig}
            fout={fout}
            // ⚠️ Bevestigen kan pas als er een opvolger gekozen is. De RPC
            //    weigert het anders alsnog met `last_admin`, maar een knop die
            //    je mag indrukken en dan een fout geeft, is een slechtere knop
            //    dan een knop die wacht.
            onBevestig={() => {
              if (laatsteBeheerder && opvolger === null) {
                setFout(t('verlaten.laatste_beheerder'));
                return;
              }
              void verlaat();
            }}
            onAnnuleer={() => {
              setVraag(false);
              setFout(null);
            }}
          />
        </>
      ) : (
        <Button variant="secundair" block onPress={() => setVraag(true)}>
          {t('verlaten.knop')}
        </Button>
      )}
    </Card>
  );
}

/**
 * Verzoeken om een streefdatum te verschuiven — Q-TODO A7.
 *
 * ⚠️ Dit is een uitzondering op domeinregel 7 die Quinten zelf gemaakt heeft, en
 *    hij past in het patroon dat de regel beschrijft: de tegenslag komt via de
 *    persoon zélf. Hij schrijft het argument en drukt op verzenden. Wat hier
 *    staat is dus zijn mededeling, geen afgeleide van zijn falen.
 *
 * ⚠️ Je eigen verzoek staat er niet bij; dat zie je op je eigen doel. En je kunt
 *    het niet zelf goedkeuren — dat weigert de RPC, niet dit scherm.
 *
 * ⚠️ Alleen open verzoeken. Een lijst met afgewezen verzoeken erbij zou van deze
 *    kaart een register maken van wie het niet gehaald heeft, en dat is precies
 *    wat er niet mag.
 */
function DeadlineVerzoeken({
  groupId,
  userId,
  onBeslist,
}: {
  readonly groupId: string;
  readonly userId: string;
  readonly onBeslist: () => void;
}) {
  const [verzoeken, setVerzoeken] = useState<readonly DeadlineVerzoek[] | null>(null);
  /**
   * De doelen uit deze lijst waar een straf op staat — QS8-370.
   *
   * ⚠️ **Drie toestanden en geen twee.** `null` is "we weten het nog niet of we
   *    konden het niet ophalen"; een lege verzameling is de mededeling "op geen
   *    van deze doelen staat een straf". Die twee door elkaar halen laat de
   *    waarschuwing stilzwijgend verdwijnen als de vraag mislukt, en dan drukt
   *    iemand op "Akkoord" terwijl het scherm zegt dat er niets aan de hand is.
   *    Uit de security-ronde van 09-09-2026.
   *
   * ⚠️ De knop wacht niet op deze uitkomst: een verzoek dat onbeslisbaar wordt
   *    omdat een extra vraag hapert, is erger dan een waarschuwing die een tel
   *    later verschijnt. Vandaar de regel "dit konden we niet ophalen" en geen
   *    blokkade.
   */
  const [strafDoelen, setStrafDoelen] = useState<ReadonlySet<string> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [afwijzen, setAfwijzen] = useState<string | null>(null);
  const [reden, setReden] = useState('');
  const [ronde, setRonde] = useState(0);

  useEffect(() => {
    if (groupId === '' || userId === '') return;
    let levend = true;

    fetchOpenVerzoekenVoorGroep(groupId, userId)
      .then(async (rijen) => {
        if (!levend) return;
        setVerzoeken(rijen);
        setError(null);
        // ⚠️ Eén query voor de hele lijst (regel 12), en pas nadat de lijst er
        //    is: zonder verzoeken is er niets om naar te vragen.
        const straffen = await fetchStrafDoelen(rijen.map((r) => r.goal_id));
        if (levend) setStrafDoelen(straffen);
        // ⚠️ `straffen` mag `null` zijn — dat is "onbekend" en geen "geen". De
        //    weergave hieronder maakt dat verschil zichtbaar.
      })
      .catch((f: unknown) => {
        if (levend) setError(f);
      })
      .finally(() => {
        if (levend) setLoading(false);
      });

    return () => {
      levend = false;
    };
  }, [groupId, userId, ronde]);

  async function beslis(verzoekId: string, akkoord: boolean) {
    setBezig(verzoekId);
    setFout(null);

    const uitkomst = await beslisDeadlineVerzoek(
      verzoekId,
      akkoord,
      akkoord ? null : reden,
    );
    setBezig(null);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    setAfwijzen(null);
    setReden('');
    setVerzoeken((rijen) => (rijen ?? []).filter((r) => r.id !== verzoekId));
    onBeslist();
  }

  // ⚠️ Geen lege kaart als er niets te beslissen valt. Dit blok hoort alleen te
  //    bestaan als iemand iets gevraagd heeft; anders is het een vaste
  //    herinnering aan een uitzondering die zelden voorkomt.
  if (!loading && error === null && (verzoeken === null || verzoeken.length === 0)) {
    return null;
  }

  return (
    <Card>
      <Sectie symbool="meerTijd" kop={t('groepscherm.meer_tijd')} />

      <AsyncView
        loading={loading}
        error={error}
        data={verzoeken ?? undefined}
        isEmpty={(v) => v.length === 0}
        onRetry={() => setRonde((n) => n + 1)}
        empty={{
          title: t('deadlineverzoek.leeg_titel'),
          body: t('deadlineverzoek.leeg_tekst'),
        }}
      >
        {(rijen) => (
          <>
            {rijen.map((verzoek) => (
              <Card key={verzoek.id} nested>
                <Body>
                  {t('deadlineverzoek.van_naar', {
                    oud: toonDatum(verzoek.old_date, opmaaktaal()),
                    nieuw: toonDatum(verzoek.new_date, opmaaktaal()),
                  })}
                </Body>
                <Body muted>&ldquo;{verzoek.reason}&rdquo;</Body>
                {/*
                  ⚠️ **De kern van QS8-370, en niet een extraatje.** Zonder deze
                     regel maakt het lid dat "Akkoord" indrukt een commitment
                     device losser zonder te weten dat het er staat: de rem van
                     0184 houdt de eigenaar tegen, en langs deze route wordt hij
                     opgeheven door iemand die hem niet ziet. Domeinregel 5 wil
                     dat een consequentie nooit stilzwijgend aan gaat; de
                     spiegelzijde is dat hij ook nooit stilzwijgend uit gaat.

                     Wat erachter zit is `straffen_bij_uitstelverzoek()`
                     (migratie 0218) — een RPC met één kolom en géén tak op
                     `commitments_select`, want RLS kan geen kolommen beperken.
                     Deze regel is het enige wat er in de app iets mee doet:
                     zonder haar is de keten af op elk schakeltje en onderbroken
                     als geheel.

                     ⚠️ Geen `muted`: dit is het zwaarste wat op deze kaart
                        staat, en het staat vóór de knoppen en niet erna.
                */}
                {strafDoelen === null ? (
                  <Body muted>{t('deadlineverzoek.straf_onbekend')}</Body>
                ) : strafDoelen.has(verzoek.goal_id) ? (
                  <Body>{t('deadlineverzoek.straf_staat_erop')}</Body>
                ) : null}
                {/*
                  ⚠️ Allebei `secundair`, net als op het beoordeelscherm. Geen
                     primair/secundair-verhouding, want die maakt van de ene knop
                     het goede antwoord.
                */}
                {afwijzen === verzoek.id ? (
                  <>
                    {/*
                      ⚠️ Afwijzen zonder één woord uitleg is het soort nee dat een
                         groep van drie kapotmaakt. De kolom bestond al en werd
                         nergens gevuld; nu wel, en optioneel — een verplicht veld
                         levert "nee" op als tekst.
                    */}
                    <Field
                      label={t('deadlineverzoek.reden_label')}
                      hint={t('deadlineverzoek.reden_hint')}
                      value={reden}
                      onChangeText={setReden}
                      multiline
                      maxLength={1000}
                      placeholder={t('deadlineverzoek.reden_voorbeeld')}
                      knoppen={
                        <>
                          <Button symbool="send"
                            variant="secundair"
                            busy={bezig === verzoek.id}
                            onPress={() => void beslis(verzoek.id, false)}
                          >
                            {t('deadlineverzoek.versturen')}
                          </Button>
                          <Button
                            variant="stil"
                            disabled={bezig !== null}
                            onPress={() => {
                              setAfwijzen(null);
                              setReden('');
                            }}
                          >
                            {t('deadlineverzoek.toch_niet')}
                          </Button>
                        </>
                      }
                    />
                  </>
                ) : (
                  <View style={styles.knoppen}>
                    <Button
                      variant="secundair"
                      busy={bezig === verzoek.id}
                      onPress={() => void beslis(verzoek.id, true)}
                    >
                      {t('deadlineverzoek.akkoord')}
                    </Button>
                    <Button
                      variant="secundair"
                      disabled={bezig !== null}
                      onPress={() => setAfwijzen(verzoek.id)}
                    >
                      {t('deadlineverzoek.liever_niet')}
                    </Button>
                  </View>
                )}
              </Card>
            ))}
          </>
        )}
      </AsyncView>

      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

/** Het doel van één lid, zoals de groep het mag zien. */
function DoelKaart({
  lid,
  vanMij,
  groupId,
  onGewijzigd,
}: {
  readonly lid: Groepslid;
  readonly vanMij: boolean;
  readonly groupId: string;
  readonly onGewijzigd: () => void;
}) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function ontkoppel() {
    if (lid.goal_id === null) return;
    setBezig(true);
    setFout(null);

    const uitkomst = await ontkoppelDoelVanGroep(lid.goal_id, groupId);
    setBezig(false);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    onGewijzigd();
  }

  return (
    <Card nested>
      <Regel markering={{ soort: 'leeg' }} titel={lid.display_name} meta={<Body muted>{lid.goal_title}</Body>}>

      {/*
        ⚠️ MilestoneProgress en geen scorebalk. Voortgang is mijlpaalgebaseerd en
           loopt alleen omhoog; de score kan dalen en is bovendien privé
           (domeinregel 10). Die twee in één balk proppen is precies het gevoel
           dat mensen deze app laat verwijderen.
      */}
      <MilestoneProgress done={lid.milestones_done} total={lid.milestones_total} />

      {lid.goal_target_date === null ? null : (
        <Caption>{t('algemeen.streefdatum', { datum: toonDatum(lid.goal_target_date, opmaaktaal()) })}</Caption>
      )}

      {/*
        ⚠️ Alleen op je eigen kaart, en hij moet er zijn. De hele module leunt op
           "koppelen is de toestemming"; een toestemming die je niet kunt
           intrekken is er geen. Ontkoppelen wist niets — het stopt alleen de
           zichtbaarheid in déze groep.
      */}
      {vanMij ? (
        <>
          <Button variant="stil" busy={bezig} onPress={() => void ontkoppel()}>
            {t('koppel.ontkoppel')}
          </Button>
          {fout === null ? null : <Caption danger>{fout}</Caption>}
        </>
      ) : null}
      </Regel>
    </Card>
  );
}

/**
 * Een eigen doel aan deze groep koppelen — QS8-54.
 *
 * ⚠️ Koppelen is de toestemming, en daarom een aparte handeling. Tot dit gebeurt
 *    staat je doel in geen enkele ledenlijst, ook niet van een groep waar je wél
 *    in zit. Hetzelfde doel kan in groep A staan en in groep B niet.
 *
 * ⚠️ Ook dit blok heeft alle drie de staten. Een eerdere versie slikte een
 *    laadfout in en gaf dan hetzelfde beeld als "je hebt geen doelen": niets. Dat
 *    is een stille storing met een zichtbaar gevolg — je kunt je doel niet delen
 *    en je weet niet waarom.
 */
function KoppelDoel({
  groupId,
  naam,
  organisatie,
  zichtbaarheid,
  onGekoppeld,
}: {
  readonly groupId: string;
  readonly naam: string;
  readonly organisatie: string | null;
  /**
   * ⚠️ **Deze prop bestaat omdat de uitleg erboven anders liegt.** Tot 24-08 stond
   *    er onvoorwaardelijk "niet je weken"; sinds migratie 0077 deelt koppelen in
   *    een open groep élke weekdoelrij, inclusief de gemiste. De zin staat boven
   *    de knop, dus de app deed die belofte precies op het moment van toestemming.
   *
   *    Onbekend valt terug op `beschermd` — dan is de zin hooguit te
   *    voorzichtig, en dat is de goede kant om fout te zitten.
   */
  readonly zichtbaarheid: Zichtbaarheid;
  readonly onGekoppeld: () => void;
}) {
  const router = useRouter();
  const { userId } = useSession();

  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  /** Het doel waarvoor de database eerst een antwoord of een bevestiging wil (QS8-977). */
  const [gevraagd, setGevraagd] = useState<string | null>(null);
  const groep = { group_id: groupId, name: naam, zichtbaarheid, organization_id: organisatie };

  // ⚠️ **Eén vraag die serverzijdig uitsluit, en geen aftrekking op pagina 0 —
  //    QS8-342.** Hier stond `fetchDoelen(userId)` met de gekoppelde doelen
  //    eraf gestreept. Die functie geeft twintig doelen; had je er eenentwintig
  //    waarvan de eerste twintig al gekoppeld waren, dan bleef er niets over en
  //    concludeerde dit scherm "Je hebt nog geen doel om te delen" — met een knop
  //    "Nieuw doel" eronder en geen weg terug. `fetchKoppelbareDoelen()` sluit de
  //    gekoppelde doelen in de query uit.
  //
  // ⚠️ **En leeg is nog geen "geen doel" — QS8-1058.** Wie al zijn doelen aan
  //    deze groep gekoppeld had, kreeg dezelfde zin, onder zijn eigen doelkaart.
  //    `laadKoppelbaar()` vraagt bij een lege lijst of er een actief doel is.
  const { data: koppelbaar, loading, error, herlaad: herlaadLijst } = useAsync(
    userId && groupId !== '' ? () => laadKoppelbaar(groupId, userId) : null,
    [userId, groupId],
  );

  /** Na een bevestiging: dezelfde verversing als na een gewone koppeling. */
  function gedeeld() {
    setGevraagd(null);
    herlaadLijst();
    onGekoppeld();
  }

  async function koppel(goalId: string) {
    setBezig(goalId);
    setFout(null);

    const uitkomst = await koppelDoelAanGroep(goalId, groupId);
    setBezig(null);

    if (!uitkomst.ok) {
      if (uitkomst.vraagtBevestiging) setGevraagd(goalId);
      else setFout(uitkomst.melding);
      return;
    }


    // ⚠️ **Deze lijst herlaadt zichzelf, en dat is niet dubbelop — QS8-342
    //    criterium 3.** `onGekoppeld` is de `herlaad` van het gróepsscherm, en die
    //    telt daar een ronde op. Deze lijst hangt aan een eigen `useAsync` met
    //    `[userId, groupId]` als deps, en die veranderen er niet van; `AsyncView`
    //    houdt zijn kinderen bovendien staan zolang er data is, dus dit blok
    //    wordt niet opnieuw opgebouwd. Zonder deze regel bleef het zojuist
    //    gekoppelde doel gewoon in de lijst staan: je tikt, je krijgt succes, en
    //    er verandert niets zichtbaars. Tik je dan nog eens, dan meldt
    //    `koppelDoelAanGroep` opnieuw succes — `ignoreDuplicates` maakt van de
    //    tweede poging een stille no-op. Dat is de klasse "succes dat er geen is",
    //    en de reparatie is dat het scherm de werkelijkheid ophaalt in plaats van
    //    dat de melding hem beschrijft.
    herlaadLijst();
    onGekoppeld();
  }

  return (
    <Card>
      <Sectie symbool="doelDelen" kop={t('koppel.titel')} hulp={zichtbaarheid === 'open' ? t('koppel.uitleg_open') : t('koppel.uitleg_beschermd')} />

      <AsyncView
        loading={loading}
        error={error}
        data={koppelbaar ?? undefined}
        isEmpty={(k) => k.stand !== 'lijst'}
        onRetry={herlaadLijst}
        empty={koppelbaar?.stand === 'alles_gekoppeld' ? {
          title: t('koppel.alles_gekoppeld_titel'),
          body: t('koppel.alles_gekoppeld_tekst'),
        } : {
          title: t('koppel.geen_doel_titel'),
          body: t('koppel.geen_doel_tekst'),
        }}
      >
        {({ rijen: lijst }) => (
          <>
            <Knoppenrij>
              {lijst.filter((doel) => doel.id !== gevraagd).map((doel) => (
                <Button
                  key={doel.id}
                  variant="secundair"
                  busy={bezig === doel.id}
                  onPress={() => void koppel(doel.id)}
                >
                  {doel.title}
                </Button>
              ))}
            </Knoppenrij>
            {/* De deelvraag van QS8-977 staat onder de rij, in een eigen kaart (de rij van main draagt alleen knoppen). */}
            {lijst
              .filter((doel) => doel.id === gevraagd)
              .map((doel) => (
                <Card nested key={doel.id}>
                  <Subheading>{doel.title}</Subheading>
                  <DeelStap goalId={doel.id} groep={groep} onKlaar={gedeeld} onVerouderd={onGekoppeld}>
                    <Button variant="secundair" busy={bezig === doel.id} onPress={() => void koppel(doel.id)}>
                      {doel.title}
                    </Button>
                  </DeelStap>
                </Card>
              ))}
          </>
        )}
      </AsyncView>

      {/*
        ⚠️ Naar `/doel/plan` en niet naar `/doel/nieuw` (QS8-383): anders hangt het
           van je vertrekpunt af welk pad je krijgt, en dan is "de nieuwe weg" een
           toevalligheid in plaats van de weg.
      */}
      {koppelbaar !== undefined && koppelbaar.stand !== 'lijst' ? (
        <Button symbool="plus" variant="secundair" block onPress={() => router.push('/doel/plan')}>
          {t('koppel.nieuw_doel')}
        </Button>
      ) : null}

      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

/**
 * Het klassement van een groep die er een heeft — QS8-254 (A54), sinds QS8-666 (A57) aan `groups.klassement_aan`.
 *
 * ⚠️ **Niet dezelfde als `KlassementKaart` in `src/schermen/klassementen`** (QS8-856). Die toont één groep op "Alle klassementen", met de
 *    bovenste vijf en je eigen plek; deze toont de hele eerste pagina van één groep, met een foutstand. Tot QS8-856 heetten ze allebei
 *    `KlassementKaart`; de naam is het enige dat ze deelden.
 *
 * ⚠️ **Er is geen tak voor "beschermde groep".** Dit component weet niet wat
 *    `groups.zichtbaarheid` of `klassement_aan` is en hoeft dat niet te weten: heeft de
 *    groep geen klassement, dan komen er nul rijen binnen en rendert het niets. Zou het scherm de
 *    stand zélf lezen en de kaart verbergen, dan zou de RPC hem alsnog uitleveren
 *    aan wie er rechtstreeks om vraagt.
 *
 * ⚠️ **Er staat geen enkel minteken op dit scherm, en dat kán ook niet.** Een
 *    `Klassementsrij` heeft een totaal en een positie en verder niets — geen
 *    delta, geen datum. Die kolommen bestaan niet in `groep_klassement()`.
 */
function GroepsklassementKaart({
  uitkomst,
  vanafJa,
  mijnId,
  onOpnieuw,
}: {
  readonly uitkomst: KlassementUitkomst;
  /** Kiest alleen de uitleg erboven (0371); wie erin staat beslist de RPC. */
  readonly vanafJa: boolean;
  readonly mijnId: string;
  readonly onOpnieuw: () => void;
}) {
  if (uitkomst.staat === 'fout') {
    return <Blokfout inKaart kop={t('klassement.laden_mislukt')} onOpnieuw={onOpnieuw} />;
  }

  const { rijen, totaal, meer } = uitkomst.pagina;

  // Nul rijen betekent "deze groep heeft geen klassement" of "je bent geen lid". Allebei
  // is de juiste uitkomst niets, en niet een lege kaart met een kop erboven.
  if (rijen.length === 0) return null;

  const iedereenOpNul = rijen.every((rij) => rij.punten === 0);

  return (
    <Card>
      <Sectie
        symbool="klassement"
        kop={t('klassement.kop')}
        hulp={vanafJa ? t('klassement.uitleg_ja') : t('klassement.uitleg')}
        acties={<AlleKlassementenKnop />}
      />

      {iedereenOpNul ? (
        <Body muted>{t('klassement.leeg')}</Body>
      ) : (
        rijen.map((rij) => <KlassementRegel key={rij.userId} rij={rij} />)
      )}
      {kijkerOntbreekt(rijen.map((r) => r.userId), !meer, mijnId) ? <Caption>{t('klassement.jij_niet')}</Caption> : null}

      {meer ? (
        <Caption>{t('klassement.van_totaal', { getoond: rijen.length, totaal })}</Caption>
      ) : null}
    </Card>
  );
}

/**
 * De heldenlijst van een open groep — QS8-493.
 *
 * ⚠️ Dezelfde drie standen als `GroepsklassementKaart` en om dezelfde reden: nul
 *    rijen betekent "beschermde groep" óf "geen lid", en dat is allebei
 *    terecht niets. Een fout is iets anders en zegt dat ook.
 */
function HeldenKaart({
  uitkomst,
  open,
  onOpnieuw,
}: {
  readonly uitkomst: HeldenUitkomst;
  readonly open: boolean;
  readonly onOpnieuw: () => void;
}) {
  if (uitkomst.staat === 'fout') {
    return <Blokfout inKaart kop={t('groepshelden.laden_mislukt')} onOpnieuw={onOpnieuw} />;
  }

  const { rijen } = uitkomst.pagina;

  /**
   * ⚠⚠ **Nul rijen betekent hier één ding méér dan bij het klassement, en die
   *    kopie was fout.** `groep_klassement()` geeft een rij per lid, ook op nul
   *    punten — daarom heeft die kaart een `klassement.leeg`. `groep_helden()`
   *    joint **inner**: nul rijen betekent "beschermde groep", "geen lid", óf
   *    "open groep, ik ben lid, maar deze zeven dagen kwam er bij niemand een
   *    held langs". Dat derde geval kent het klassement niet.
   *
   *    Gevonden in de gebruikersreview: wie net op "zet hem open" heeft gedrukt
   *    en gelezen heeft dát hij dit gaat zien, scrolt anders langs niets en weet
   *    niet of het stuk is. Onwrikbare regel 16 vraagt een lege staat.
   *
   * ⚠️ `open` is een weergavehint en geen autorisatiegrens. De rijen komen nog
   *    steeds uitsluitend uit de RPC, die `lid_van_open_groep()` in zijn `where`
   *    draagt. Een beschermde groep en een niet-lid zien nog steeds niets — ook
   *    niet deze zin.
   */
  if (rijen.length === 0) {
    if (!open) return null;

    return (
      <Card>
        <Sectie symbool="helden" kop={t('groepshelden.kop')} hulp={t('groepshelden.leeg')} />
      </Card>
    );
  }

  return (
    <Card>
      <Sectie symbool="helden" kop={t('groepshelden.kop')} toelichting={t('groepshelden.uitleg')} />

      {rijen.map((rij) => (
        <HeldenRij key={rij.userId} rij={rij} />
      ))}
    </Card>
  );
}

/**
 * Eén regel, als zin en niet als twee kolommen.
 *
 * ⚠⚠ **Hier stond eerst "held en trigger zijn één op één, dus de naam van de
 *    held draagt de reden al" — en 0268 weerlegt dat in zijn eigen kop.** De
 *    bijectie houdt voor víjf van de zes triggers; `tussendoor` draagt iemands
 *    quízheld en geen gebeurtenis. 0279 laat daarom alleen `mijlpaal` en
 *    `stilte` door, en vóór die twee is de bewering wél waar.
 *
 * ⚠️ De zin loopt van de held naar de persoon, omdat de kop dat ook doet. Met
 *    de naam voorop las "Wie er langs is geweest → Anna" als het tegendeel van
 *    wat er bedoeld is. Gevonden in de gebruikersreview.
 *
 * ⚠️ `heldTekstSleutel()` en geen samengestelde sleutel: dat is sinds QS8-474
 *    de afspraak, juist omdat `catalogus:controle` een template-literal niet kan
 *    volgen.
 */
function HeldenRij({ rij }: { readonly rij: Groepsheldrij }) {
  const regel = t('groepshelden.rij', {
    naam: rij.naam,
    held: t(heldTekstSleutel(rij.held, 'naam')),
  });

  return (
    <View style={styles.heldenRij}>
      <Body>{regel}</Body>
    </View>
  );
}

/**
 * De uitkomst van De Ketting, met drie standen in plaats van twee.
 *
 * ⚠️ `geen-lid` en `fout` zagen er eerst hetzelfde uit — allebei een leeg
 *    scherm zonder uitleg. Een lid dat door een storing niets zag, kon niet
 *    weten of dat normaal was. Bevinding van de gebruikersreview.
 */
type KettingUitkomst =
  | { readonly staat: 'ok'; readonly stand: KettingStand }
  | { readonly staat: 'geen-lid' }
  | { readonly staat: 'fout' };

/**
 * De teller en het klassement, met dezelfde drie standen als De Ketting.
 *
 * ⚠️ Dat `geen-lid` en `fout` uit elkaar gehouden worden, is hier geen kopie van
 *    de vorm maar dezelfde bevinding: een lid dat door een storing niets ziet,
 *    hoort iets anders te zien dan een buitenstaander.
 *
 * ⚠️ Het klassement heeft een vierde geval dat de Ketting niet kent, en dat is
 *    het belangrijkste van dit scherm: **een beschermde groep krijgt nul rijen**.
 *    Dat is geen fout en geen leegte, maar de regel van besluit A54 — en het
 *    scherm hoeft die regel niet te kennen, want de RPC geeft dan gewoon niets.
 */
type TellerUitkomst =
  | { readonly staat: 'ok'; readonly teller: Groepsteller }
  | { readonly staat: 'geen-lid' }
  | { readonly staat: 'fout' };

type KlassementUitkomst =
  | { readonly staat: 'ok'; readonly pagina: Pagina<Klassementsrij> }
  | { readonly staat: 'fout' };

/** Zelfde twee standen als het klassement, en om dezelfde reden. */
type HeldenUitkomst =
  | { readonly staat: 'ok'; readonly pagina: Pagina<Groepsheldrij> }
  | { readonly staat: 'fout' };

interface Stand {
  readonly groep: Groep | null;
  readonly overzicht: Pagina<Groepslid>;
  readonly beheerder: boolean;
  readonly ketting: KettingUitkomst;
  /** Wie deze groepsweek al iets deed, van wie dat deelt (QS8-927). `null` is een storing. */
  readonly dezeWeek: DezeWeekPerLid | null;
  /** Wie een adempauze of een weekpas heeft, van wie dat deelt (QS8-958). */
  readonly pauzes: PauzePerLid;
  /** Niveau en XP van wie dat deelt (QS8-957). Leeg bij een storing. */
  readonly niveaus: NiveauPerLid;
  readonly teller: TellerUitkomst;
  readonly klassement: KlassementUitkomst;
  readonly helden: HeldenUitkomst;
  readonly dagzetten: DagzettenUitkomst;
  /** QS8-784: heeft deze beheerder de uitnodigingskaart hier weggeklikt? Een mislukte lezing is `false`. */
  readonly uitnodigingWeg: boolean;
}

/** De stand als de groep niet bestaat of niet van jou is. */
const GEEN_GROEP: Stand = {
  groep: null,
  overzicht: { rijen: [], totaal: 0, meer: false },
  beheerder: false,
  ketting: { staat: 'geen-lid' },
  dezeWeek: new Map(),
  pauzes: new Map(),
  niveaus: new Map(),
  teller: { staat: 'geen-lid' },
  klassement: { staat: 'ok', pagina: { rijen: [], totaal: 0, meer: false } },
  helden: { staat: 'ok', pagina: { rijen: [], totaal: 0, meer: false } },
  dagzetten: { staat: 'ok', pagina: { rijen: [], meer: false } },
  uitnodigingWeg: false,
};

/**
 * Wat er per lid over nu te zeggen is: iets gedaan (QS8-927) en een adempauze of weekpas (QS8-958). Werpt niet.
 *
 * ⚠️ `periode` is die van het overzicht: de database accepteert alleen de lopende groepsweek.
 * ⚠️ Weten we niet wie er pauzeert, dan zeggen we van niemand "nog niet": dat kan iemand met een adempauze zijn.
 */
async function laadWeekrijen(
  groupId: string,
  periode: ReturnType<typeof huidigeGroepsperiode>,
): Promise<Pick<Stand, 'dezeWeek' | 'pauzes'>> {
  const [dezeWeek, pauzes] = await Promise.all([fetchDezeWeek(groupId, periode), fetchPauzes(groupId)]);
  return pauzes === null ? { dezeWeek: null, pauzes: new Map() } : { dezeWeek, pauzes };
}

/**
 * De groep, zijn overzicht en je eigen rol.
 *
 * ⚠️ De groepsperiode wordt hier bepaald met `huidigeGroepsperiode()` uit
 *    `shared/time`, en niet in SQL. De database kent de huddledag en de tijdzone
 *    wel, maar mag er niet mee rekenen (CLAUDE.md, correctheidsregel 7).
 *
 * ⚠️ Het beheerderschap komt uit `fetchMijnLidmaatschap()` en niet uit een regel
 *    van het overzicht. Dat scheelt geen verzoek, maar het koppelt een
 *    autorisatie-afgeleide niet aan de vraag of je toevallig op pagina één staat.
 */
async function laadGroep(groupId: string, userId: string): Promise<Stand> {
  const groep = await fetchGroep(groupId);

  if (groep === null) {
    return GEEN_GROEP;
  }

  // ⚠️ Dezelfde periode voor het overzicht én voor De Ketting. Zou elk zijn
  //    eigen `huidigeGroepsperiode()` aanroepen, dan kan er een cyclusgrens
  //    tussen vallen en toont het scherm twee verschillende weken naast elkaar.
  const periode = huidigeGroepsperiode(groep);

  // ⚠️ De Ketting draagt zijn eigen fout en trekt het scherm niet mee. Zat hij
  //    kaal in deze `Promise.all`, dan zette één hik in `ketting_stand()` het
  //    hele groepsoverzicht in de foutstand — ledenlijst, chat en al. Bevinding
  //    van de security- en de gebruikersreview, allebei.
  const [overzicht, lidmaatschap, ketting, teller, klassement, helden, dagzetten, uitnodigingWeg, weekrijen, niveaus] = await Promise.all([
    fetchGroepsoverzicht(groupId, periode),
    fetchMijnLidmaatschap(groupId, userId),
    fetchKettingStand(groupId, periode)
      .then((stand): KettingUitkomst =>
        stand === null ? { staat: 'geen-lid' } : { staat: 'ok', stand },
      )
      .catch((): KettingUitkomst => ({ staat: 'fout' })),
    // ⚠️ Om dezelfde reden als De Ketting dragen deze twee hun eigen fout: één
    //    hik in een teller hoort de ledenlijst en de chat niet mee te nemen.
    fetchGroepsteller(groupId)
      .then((teller): TellerUitkomst =>
        teller === null ? { staat: 'geen-lid' } : { staat: 'ok', teller },
      )
      .catch((): TellerUitkomst => ({ staat: 'fout' })),
    fetchKlassement(groupId)
      .then((pagina): KlassementUitkomst => ({ staat: 'ok', pagina }))
      .catch((): KlassementUitkomst => ({ staat: 'fout' })),
    // ⚠️ Draagt zijn eigen fout, net als de drie hierboven: één hik in de
    //    heldenlijst hoort de ledenlijst en de chat niet mee te nemen.
    fetchGroepshelden(groupId)
      .then((pagina): HeldenUitkomst => ({ staat: 'ok', pagina }))
      .catch((): HeldenUitkomst => ({ staat: 'fout' })),
    fetchGroepsdagzetten(groupId)
      .then((pagina): DagzettenUitkomst => ({ staat: 'ok', pagina }))
      .catch((): DagzettenUitkomst => ({ staat: 'fout' })),
    // ⚠️ QS8-784: één opzoeking op de primaire sleutel, voor elk lid; een niet-beheerder heeft er nooit een rij.
    //    Werpt niet: een mislukte lezing is `false`, en dan staat de kaart er (zie `fetchUitnodigingWeg`).
    fetchUitnodigingWeg(groupId, userId),
    laadWeekrijen(groupId, periode),
    fetchGroepXp(groupId),
  ]);

  return {
    groep,
    overzicht,
    beheerder: lidmaatschap?.role === 'admin',
    ketting,
    ...weekrijen,
    niveaus,
    teller,
    klassement,
    helden,
    dagzetten,
    uitnodigingWeg,
  };
}

/**
 * De ingang naar de teamdoelen, alleen in een groep van een organisatie — QS8-658.
 *
 * ⚠️ **Een eigen verzoek en niet in `laadGroep()`.** Een mislukte vraag "is dit
 *    een teamgroep" hoort het groepsscherm niet leeg te maken, en een gewone
 *    groep toont hier niets: geen kaart, geen laadbalk, geen foutregel.
 */
function TeamdoelenIngang({ groupId }: { readonly groupId: string }) {
  const router = useRouter();
  const teamgroep = useAsync(() => fetchIsTeamgroep(groupId), [groupId]);

  if (teamgroep.error !== undefined && teamgroep.error !== null) {
    return <Blokfout kop={t('teamdoel.ingang_storing')} onOpnieuw={teamgroep.herlaad} />;
  }
  if (teamgroep.data !== true) return null;

  return (
    <Card>
      <Sectie symbool="teamdoelen" kop={t('teamdoel.ingang_kop')} toelichting={t('teamdoel.ingang_uitleg')} acties={<Button symbool="bullseye-arrow" onPress={() => router.push(`/groep/teamdoelen/${groupId}`)}>{t('teamdoel.ingang_knop')}</Button>} />
    </Card>
  );
}

const styles = StyleSheet.create({
  volleBreedte: { width: '100%' },
  // ⚠️ Eén zin en geen twee kolommen, dus geen `space-between`: een naam mag
  //    80 tekens zijn (`profiles.display_name`) en duwde de held anders van het
  //    scherm. Gevonden in de gebruikersreview.
  heldenRij: { flexDirection: 'row' },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  knoppen: knoppenrij,
});

// ⚠️ QS8-705: "Naar mijn groepen" stond op dit scherm, en een renderfout hier gaf
//    hetzelfde witte scherm als op het tabblad.
export { TabFout as ErrorBoundary } from '@/shared/ui';
