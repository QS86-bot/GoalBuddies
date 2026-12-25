import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useProfiel, useSession, userClock } from '@/modules/auth';
import { BelofteIngang } from '@/schermen/belofte';
import {
  ADEMPAUZE_PARAM,
  achterafIngesteld,
  BuddyzoekRegel,
  adempauzeWeekUit,
  bevestigingNaInplannen,
  Dagenkeuze,
  meldingBijKeuze,
  NIETS_GEKOZEN,
  useVerplichteDagen,
  pauzeVoorbij,
  useWeekpasVerbruikt,
  type WeekpasBijAdempauze,
  MijlpaalStatusknop,
  MijlpaalTerugUitleg,
  useMeldtInGroep,
  MomentViering,
  useMoment,
} from '@/schermen/doel';
import { Koppelactie, Koppelvraag, laadDeelstand } from '@/schermen/doel/DeelBevestiging';
import { GevoeligheidsVraag } from '@/schermen/doel/GevoeligheidsVraag';
import { StrafIntrekken, StrafVraag } from '@/schermen/straf';
import { LosAandeel } from '@/schermen/teamdoel';
import {
  beslissendeGroep,
  enigeOfGekozen,
  fetchGroepenVanDoel,
  fetchMijnGroepen,
  koppelbareGroepen,
  koppelDoelAanGroep,
  ontkoppelDoelVanGroep,
  stuurBericht,
  zichtbaarheidLabels,
  type DoelGroep,
  type Lijstgroep,
  type Resultaat,
} from '@/modules/buddies';
import {
  fetchBegunstigdeNaam,
  stuurlozeReden,
  type BegunstigdeNaam,
  type StuurlozeReden,
  fetchCommitments,
  fetchCommitmentSpoor,
  herstelStuurlozeStraf,
  fetchMogelijkeBegunstigden,
  fetchStrafKeuzes,
  GEEN_STRAFKEUZES,
  type StrafGroep,
  isDoelstraf,
  strafNaastBelofte,
  isOpenstaand,
  magStrafVastleggen,
  spoorLabels,
  tekstVoor,
  wordtZichtbaarBijUitstelverzoek,
  zetBeloning,
  zetStraf,
  type Commitment,
  type Begunstigde,
  type MogelijkeBegunstigde,
} from '@/modules/commitments';
import {
  annuleerAdempauze,
  ARGUMENT_MAX,
  berichtGroepen,
  berichtMagBij,
  ARGUMENT_MIN,
  categorieLabels,
  fetchAdempauzes,
  fetchDoel,
  fetchLaatsteBesluit,
  fetchMijlpalen,
  fetchOpenVerzoek,
  fetchRisico,
  fetchWeekplan,
  herordenMijlpalen,
  herordenWeekplan,
  dagenUitKeuze,
  leesRitme,
  maakMijlpaal,
  maakWeekdoel,
  pauzeMetBericht,
  periodeUitDatums,
  planAdempauze,
  RITMES,
  ritmeLabels,
  ritmeUitleg,
  trekDeadlineVerzoekIn,
  stelWeekplanstapBij,
  startWeekplanstapNu,
  stuurLosMetRem,
  verplaats,
  verwijderDoel,
  verwijderMijlpaal,
  verwijderWeekplanstap,
  vraagDeadlineVerschuiving,
  rondDoelAf,
  zetArchief,
  wijzigMijlpaal,
  zetMijlpaalStatus,
  zetStreefdatum,
  type Adempauze,
  type AdempauzePeriode,
  type BerichtGroep,
  type BerichtUitkomst,
  type Categorie,
  type Dagvelden,
  type DeadlineVerzoek,
  type DoelMetVoortgang,
  type Mijlpaal,
  type MijlpaalOpDoel,
  type Weekplanstap,
  type Risico,
  type Ritme,
  uitstelGevraagd,
} from '@/modules/goals';
import { opmaaktaal, t, tAantal } from '@/shared/i18n';
import { schoneEneRegel, telTekens } from '@/shared/tekst';
import { space } from '@/shared/theme';
import {
  addDays,
  apparaatTijdzone,
  localDateIn,
  now,
  toonDatum,
  toonMoment,
  userCycle,
  type IsoDate,
  type UserClock,
  type Weekday,
} from '@/shared/time';
import {
  Blokfout,
  AdempauzeBericht,
  adempauzeBerichtVoorstel,
  AsyncView,
  bevestigingen,
  Bevestiging,
  Body,
  Button,
  Pictogramknop,
  Caption,
  CategorieMerk,
  Card,
  Choice,
  DatumKeuze,
  Field,
  HULPVRAAG_MAX,
  hulpvraagVoorstel,
  MilestoneProgress,
  RisicoBadge,
  risicoUitleg,
  Screen,
  Subheading,
  Regel,
  Regellijst,
  Sectie,
  useHulpvraagVerborgen,
  knoppenrij,
  useAsync,
  useAsyncMetTerugval,
  Weekplanblok,
  Toelichting,
  Knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * De lege terugval voor `useAsyncMetTerugval` — QS8-219.
 *
 * ⚠️ **Een constante en geen `[]` op de aanroepplek.** Een literaal is elke
 *    render een nieuwe array; die hook houdt de terugval daarom buiten `deps`,
 *    en dan hoort de waarde ook echt constant te zijn.
 */
const LEGE_MIJLPALEN: readonly MijlpaalOpDoel[] = [];

/** Zelfde reden als hierboven: `useAsyncMetTerugval` houdt de terugval buiten `deps`. */
const GEEN_BEGUNSTIGDEN: readonly MogelijkeBegunstigde[] = [];

/**
 * Wat een stuurloze straf kan doen — QS8-651. Een gediscrimineerde vorm, zodat
 * "aanwijzen" alleen mét een getuige bestaat en dat aan het type hangt en niet
 * aan de knop die toevallig uit staat.
 */
type HerstelStap = { readonly actie: 'nieuwe_getuige'; readonly getuige: string } | { readonly actie: 'afwikkelen' };

/**
 * ⚠️ De waarde die "geen mijlpaal" betekent in de keuzelijst. Een lege string
 *    zou hier niet werken: `Choice` gebruikt de waarde als sleutel, en leeg is
 *    niet te onderscheiden van "nog niets gekozen".
 */
const LOS_VAN_MIJLPAAL = 'los';

/**
 * Eén doel: voortgang, deadline verzetten, archiveren, beloning en straf.
 *
 * ⚠️ De id in de URL geeft geen toegang. Wie hier komt zonder recht op dit doel,
 *    krijgt van de database nul rijen — RLS bepaalt dat, niet dit scherm. "Niet
 *    gevonden" en "mag je niet zien" tonen daarom hetzelfde: het verschil
 *    verraadt dat het doel bestaat.
 */
export default function DoelDetail() {
  useVolgTaal();
  const params = useLocalSearchParams<{ id: string; [ADEMPAUZE_PARAM]?: string }>();
  const id = params.id;
  const router = useRouter();
  const { userId } = useSession();
  const { profiel } = useProfiel();

  const [doel, setDoel] = useState<DoelMetVoortgang | null>(null);
  const [commitments, setCommitments] = useState<readonly Commitment[]>([]);
  // ⚠️ `Lijstgroep`: wat `fetchMijnGroepen()` écht oplevert (QS8-387).
  const [groepen, setGroepen] = useState<readonly Lijstgroep[]>([]);
  const [doelGroepen, setDoelGroepen] = useState<readonly DoelGroep[]>([]);
  const [verzoek, setVerzoek] = useState<DeadlineVerzoek | null>(null);
  const [besluit, setBesluit] = useState<DeadlineVerzoek | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [ronde, setRonde] = useState(0);
  // ⚠️ QS8-873: de bevestiging na het inplannen staat hier en niet in het adempauzeblok. Na een planning via het
  //    weekpasaanbod gaat de week uit de route en mount het blok opnieuw op zijn gewone plek; state daarin zou de
  //    bevestiging meteen weer wissen.
  const [adempauzeGelukt, setAdempauzeGelukt] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let levend = true;

    Promise.all([
      fetchDoel(id),
      fetchCommitments(id),
      fetchMijnGroepen(),
      fetchGroepenVanDoel(id),
      fetchOpenVerzoek(id),
      fetchLaatsteBesluit(id),
    ])
      .then(([gevonden, vastgelegd, mijnGroepen, gekoppeld, lopend, laatste]) => {
        if (!levend) return;
        setDoel(gevonden);
        setCommitments(vastgelegd);
        setGroepen(mijnGroepen);
        setDoelGroepen(gekoppeld);
        setVerzoek(lopend);
        setBesluit(laatste);
        setError(null);
      })
      .catch((fout: unknown) => {
        if (levend) setError(fout);
      })
      .finally(() => {
        if (levend) setLoading(false);
      });

    return () => {
      levend = false;
    };
  }, [id, ronde]);

  // ⚠️ Apart opgehaald en apart falend: de Risico-radar is een blok op dit
  //    scherm, en een storing daarin hoort het doel zelf niet mee te slepen.
  //    Staat hier en niet in het radarblok, omdat de hulpvraag-kaart (QS8-95)
  //    dezelfde stand nodig heeft — twee keer ophalen zou twee keer hetzelfde
  //    verzoek zijn.
  const risico = useAsyncMetTerugval(id ? () => fetchRisico(id) : null, null, [id, ronde]);

  const herlaad = useCallback(() => setRonde((n) => n + 1), []);
  const vandaag = profiel ? localDateIn(profiel.tz, now()) : null;
  const klok = profiel ? userClock(profiel) : null;
  // ⚠️ QS8-849: het weekpasaanbod op Vandaag stuurt de gemiste week mee. Dan staat het adempauzeformulier bovenaan,
  //    al ingevuld voor díé week; zonder (gesloten) week is het scherm zoals altijd. Zie
  //    `src/schermen/doel/adempauzeparameter.ts`.
  const adempauzeWeek = adempauzeWeekUit(params[ADEMPAUZE_PARAM], klok, now());
  const adempauze = {
    klok,
    userId,
    voorWeek: adempauzeWeek,
    // ⚠️ Na een gelukte planning de week uit de route halen (naadreview 08-12-2026). Anders opent verversen of
    //    terugbladeren het formulier opnieuw, ingevuld op een week die al gepauzeerd is (`overlapt`). Het blok
    //    verhuist dan naar zijn gewone plek; er gaat geen state verloren, want een pauze in het verleden krijgt geen
    //    groepsbericht (`berichtMagBij`).
    onKlaar:
      adempauzeWeek === null
        ? herlaad
        : () => {
            router.setParams({ [ADEMPAUZE_PARAM]: undefined });
            herlaad();
          },
    gedeeld: doelGroepen.length > 0,
    berichtGroepen: userId ? berichtGroepen(doelGroepen, groepen) : [],
    gelukt: adempauzeGelukt,
    onGelukt: setAdempauzeGelukt,
  };

  return (
    <Screen title={t('doelscherm.titel')} terug={{ naar: '/doelen' }}>
      <AsyncView
        loading={loading}
        error={error}
        data={doel ?? undefined}
        isEmpty={() => false}
        onRetry={herlaad}
        empty={{
          symbool: 'onbekend', title: t('doelscherm.leeg_titel'),
          body: t('doelscherm.leeg_body'),
        }}
      >
        {(d) => (
          <View style={styles.blokken}>
            <Card hoofd>
              {/*
                ⚠️ **Twee potloden op dit scherm, onderscheiden door hun plek (QS8-912).** Dit is het potlood van het
                   hele doel: het staat in de kop van de kaart, naast de titel. Het potlood van een mijlpaal staat in
                   de rij van die mijlpaal, verderop. Elk heeft een eigen label ("Doel bewerken" tegenover
                   "Mijlpaal {titel} bewerken").
              */}
              <View style={styles.titelrij}>
                <View style={styles.titelkolom}>
                  <Subheading>{d.title}</Subheading>
                </View>
                <Pictogramknop
                  glyph="pencil-outline"
                  accessibilityLabel={t('doelbewerken.knop')}
                  onPress={() => router.push(`/doel/bewerk/${d.id}`)}
                />
              </View>
              {/*
                ⚠️ Het gebied krijgt zijn eigen merk (QS8-255) en staat daarom
                   niet meer in dezelfde zin als de streefdatum: één zin met een
                   pictogram er middenin leest slechter dan twee elementen naast
                   elkaar, en een schermlezer zou het icoon dan tussen twee
                   woorden aantreffen.
              */}
              <View style={styles.kopregel}>
                <CategorieMerk
                  categorie={d.category ?? 'other'}
                  label={categorieLabels()[(d.category ?? 'other') as Categorie]}
                />
                <Caption>{t('doelscherm.streefdatum', { datum: toonDatum(d.target_date ?? '', opmaaktaal()) })}</Caption>
              </View>

              {d.identity_statement ? (
                <Body muted>&ldquo;{d.identity_statement}&rdquo;</Body>
              ) : null}
              {d.description ? <Body muted>{d.description}</Body> : null}

              <MilestoneProgress
                done={d.milestones_done ?? 0}
                total={d.milestones_total ?? 0}
              />
              <Caption>
                {tAantal('doelscherm.weekdoelen_afgerond', d.weekly_total ?? 0, {
                  gedaan: d.weekly_approved ?? 0,
                  totaal: d.weekly_total ?? 0,
                })}
              </Caption>

              {/*
                ⚠️ De knop bij `wijzigDoel()`, die tot 28-08 ontbrak. De functie
                   stond er sinds QS8-106 met nul aanroepers, dus een typefout in
                   een doeltitel was permanent. De streefdatum zit er bewust niet
                   in — die verschuif je hieronder via `DeadlineVerzetten` (A7).
              */}
            </Card>

            {/* Aangekomen via het weekpasaanbod (QS8-849): het formulier eerst, zodat je niet hoeft te zoeken. */}
            {adempauzeWeek === null ? null : <Adempauzes key="adempauze-boven" doel={d} {...adempauze} />}

            <LosAandeel goalId={d.id} />

            {d.owner_id === userId ? (
              // ⚠️ K30: zonder groep vraagt het doelscherm niets, de vraag komt bij het delen. Een gekoppeld doel
              //    waarvan het antwoord verviel (0395, 0435) krijgt hem hier wél weer, anders is er geen route terug.
              <GevoeligheidsVraag key={d.id} goalId={d.id} onGewijzigd={herlaad} alleenGegeven={doelGroepen.length === 0} />
            ) : null}

            {d.owner_id === userId ? (
              <StrafVraag
                goalId={d.id}
                commitments={commitments}
                metUitstelverzoek={uitstelGevraagd(verzoek, besluit)}
                onKlaar={herlaad}
              />
            ) : null}

            <GedeeldMet
              goalId={d.id}
              gekoppeld={doelGroepen}
              mijnGroepen={groepen}
              onKlaar={herlaad}
            />

            {/* QS8-233: de enige ingang naar je buddyzoekopdracht na het eerste bezoek. */}
            <BuddyzoekRegel goalId={d.id} doelStatus={d.status ?? ''} vanMij={d.owner_id === userId} />

            {vandaag && klok ? (
              <DeadlineVerzetten
                doel={d}
                vandaag={vandaag}
                startDag={klok.weekStartDay}
                groepen={doelGroepen}
                verzoek={verzoek}
                besluit={besluit}
                /*
                  ⚠️ **Elke straf telt, ook een ingetrokken** — en dat is met
                     opzet ruimer dan de `heeftStraf` van `Herplannen`
                     hieronder. `straffen_bij_uitstelverzoek()` (0218) kent geen
                     statuslijst, dus zodra dit verzoek bestaat weet de groep van
                     élke straf op dit doel. Een waarschuwing die smaller is dan
                     het oppervlak dat hij aankondigt, is geen waarschuwing.
                */
                heeftStraf={commitments.some(wordtZichtbaarBijUitstelverzoek)}
                onKlaar={herlaad}
              />
            ) : null}

            <Risicoradar risico={risico} />

            <Herplannen
              risico={risico}
              heeftStraf={commitments.some((c) => isDoelstraf(c) && c.status !== 'cancelled')}
            />

            <HulpVragen doel={d} risico={risico} groepen={doelGroepen} userId={userId} />

            <Mijlpalen
              doel={d}
              groepen={doelGroepen}
              onKlaar={herlaad}
              onCoach={() => router.push(`/doel/coach/${d.id}`)}
            />

            {/*
              ⚠️ Onder de mijlpalen en bóven "weekdoel toevoegen" — QS8-203. Dat
                 is de leesvolgorde van het scherm: de mijlpalen zijn het doel
                 opgeknipt, het plan is de eerstvolgende weken daarvan, en pas
                 daaronder maak je er zelf een. Staat het plan eronder, dan maakt
                 de gebruiker een weekdoel dat er de volgende cyclus alsnog bij
                 komt.
            */}
            <Weekplan doel={d} klok={klok} onKlaar={herlaad} />

            <WeekdoelToevoegen doel={d} klok={klok} onKlaar={herlaad} />

            {adempauzeWeek === null ? <Adempauzes key="adempauze-onder" doel={d} {...adempauze} /> : null}

            {userId ? <Afronden doel={d} userId={userId} onKlaar={herlaad} /> : null}

            <Beloning
              goalId={d.id}
              bestaand={commitments.find((c) => c.type === 'reward')}
              onKlaar={herlaad}
            />

            <Straf
              goalId={d.id}
              commitments={commitments}
              streefdatumVoorbij={!magStrafVastleggen(d.target_date, vandaag)}
              vanMij={d.owner_id === userId}
              metUitstelverzoek={uitstelGevraagd(verzoek, besluit)}
              onKlaar={herlaad}
            />

            {/* QS8-761: de weekbelofte heeft een eigen scherm; hier alleen de ingang. */}
            <BelofteIngang
              goalId={d.id}
              doelStatus={d.status ?? ''}
              streefdatum={d.target_date ?? ''}
              vandaag={vandaag}
              klok={klok}
              commitments={commitments}
              heeftGroep={groepen.length > 0}
              vanMij={d.owner_id === userId}
            />

            {/* ⚠️ Niet op een afgerond doel — 0211 §4 weigert de wissel daar, en een
                knop tonen die altijd faalt is erger dan geen knop. Afronden is
                onomkeerbaar, en dat staat ook zo in de bevestigingstekst. */}
            {userId && d.status !== 'completed' ? (
              <Archiveren doel={d} userId={userId} onKlaar={herlaad} />
            ) : null}

            {/*
              Na het weggooien bestaat dit scherm niet meer — herladen zou een
              "niet gevonden" opleveren op een doel dat je zelf net hebt
              weggegooid. Terug naar de lijst is het enige zinnige vervolg.
            */}
            <Weggooien doel={d} onWeg={() => router.replace('/doelen')} />
          </View>
        )}
      </AsyncView>

      {/*
        ⚠️ Buiten de `AsyncView` — QS8-211. Staat de uitgang binnen de data-tak,
           dan is hij er precies niet in de twee toestanden waarin je hem het
           hardst nodig hebt: aan het laden en na een fout. Dit scherm heeft geen
           tabbalk onder zich, dus dan is er niets.
      */}
      <Button symbool="arrow-right" variant="stil" block onPress={() => router.replace('/')}>
        {t('nav.naar_overzicht')}
      </Button>
    </Screen>
  );
}

/**
 * De deadline verzetten — QS8-32, en sinds Q-TODO A7 met twee routes.
 *
 * ⚠️ Deel je dit doel met een groep, dan verschuif je de datum niet alleen. Je
 *    dient een verzoek in met een argument, en een ander lid beslist. Deel je
 *    het met niemand, dan is er niemand om iets aan te vragen en zet je hem
 *    gewoon.
 *
 *    Het onderscheid wordt niet hier gemaakt maar in de database: `target_date`
 *    is sinds migratie 0032 niet meer client-schrijfbaar, en `zet_streefdatum()`
 *    weigert zodra het doel aan een groep hangt. Dit scherm kiest alleen welk
 *    formulier je ziet.
 *
 * ⚠️ Loopt er al een verzoek, dan staat dat er en kun je geen tweede indienen.
 *    Tien verzoeken openzetten tot er eentje langskomt die ja zegt, is het
 *    tegenovergestelde van een argument indienen; er staat ook een unieke index
 *    op.
 */
function DeadlineVerzetten({
  doel,
  vandaag,
  startDag,
  groepen,
  verzoek,
  besluit,
  heeftStraf,
  onKlaar,
}: {
  readonly doel: DoelMetVoortgang;
  readonly vandaag: IsoDate;
  /** De week-startdag uit het profiel — `DatumKeuze` verzint hem nooit zelf. */
  readonly startDag: Weekday;
  readonly groepen: readonly DoelGroep[];
  readonly verzoek: DeadlineVerzoek | null;
  readonly besluit: DeadlineVerzoek | null;
  /** Staat er een straf op dit doel? Bepaalt de waarschuwing hieronder (QS8-370). */
  readonly heeftStraf: boolean;
  readonly onKlaar: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [datum, setDatum] = useState(doel.target_date ?? '');
  const [argument, setArgument] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  const gedeeld = groepen.length > 0;

  /**
   * ⚠️ **De keuze wordt niet hier bedacht maar in `beslissendeGroep()`, en dat is
   *    de hele reden dat die functie bestaat.** Tot QS8-56 stond hier
   *    `groepen[0]`: het verzoek ging naar de eerste groep uit de lijst, en die
   *    lijst had niet eens een `order by`. Welke dat was, beloofde Postgres niet.
   *
   *    De regel staat in `modules/buddies/deling.ts` omdat een regel in een
   *    component alleen te toetsen is door het component te renderen of door in de
   *    broncode naar een letterlijke regel te grijpen — en dat tweede is precies
   *    de testvorm die bij QS8-85 stilletjes ophield iets te bewaken.
   *
   * ⚠️ **De keuze wordt opgeslagen als losse id en niet als groep.** Ontkoppel je
   *    de gekozen groep in het blok hierboven, dan geeft `beslissendeGroep()`
   *    `undefined` terug en staat de verstuurknop uit — in plaats van dat het
   *    verzoek stilzwijgend naar een ándere groep verhuist.
   */
  const [groepId, setGroepId] = useState('');
  const groep = beslissendeGroep(groepen, groepId);
  // ⚠️ Ook bij één groep zodra de keuze wegviel (QS8-651): anders staat de knop
  //    uit zonder dat er iets te kiezen valt.
  const kiesbaar = groepen.length > 1 || (gedeeld && groep === undefined);
  const magVersturen = !gedeeld || groep !== undefined;

  // ⚠️ **`trekVerzoekIn` en niet `trekIn`, en dat is geen smaak** (QS8-340). Dit
  //    scherm importeerde óók `trekIn()` uit `@/modules/commitments` — een straf
  //    intrekken, een heel andere handeling — en die lokale naam schaduwde de
  //    import. (Sinds QS8-814 loopt een straf intrekken via `StrafIntrekken` en
  //    `trekStrafIn()`; de naamregel blijft staan.) Twee handelingen met één naam in één bestand is de plek waar een
  //    bug zich verstopt, en hier was dat ook zo: de geïmporteerde `trekIn()`
  //    gooide zijn uitkomst weg en de grendel kon de twee niet uit elkaar houden.
  async function trekVerzoekIn() {
    if (verzoek === null) return;
    setBezig(true);
    setFout(null);

    const uitkomst = await trekDeadlineVerzoekIn(verzoek.id);
    setBezig(false);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    onKlaar();
  }

  async function bewaar() {
    setBezig(true);
    setFout(null);

    // ⚠️ Niet `groep?.group_id ?? ''`. Een lege id stuurde het verzoek naar de
    //    server om daar op `not_linked` af te ketsen, en de gebruiker las een
    //    storingsmelding waar hij een keuze had moeten maken.
    if (gedeeld && groep === undefined) {
      setFout(t('deling.kies_eerst'));
      setBezig(false);
      return;
    }

    const uitkomst = groep
      ? await vraagDeadlineVerschuiving(
          doel.id,
          groep.group_id,
          { new_date: datum, reason: argument },
          vandaag,
        )
      : await zetStreefdatum(doel.id, datum, vandaag);

    if (!uitkomst.ok) setFout(uitkomst.melding);
    else {
      setOpen(false);
      setArgument('');
      onKlaar();
    }
    setBezig(false);
  }

  // ⚠️ Een lopend verzoek is geen wachtkamer maar een stand van zaken: je ziet
  //    wat je gevraagd hebt en wat je erbij geschreven hebt. Zonder dit is
  //    "verzonden" het laatste wat je hoort.
  //
  // ⚠️ Mét een knop om het in te trekken. Zonder die knop is een buddy die niet
  //    reageert een blokkade zonder uitweg: er kan geen tweede verzoek open
  //    staan, dus je streefdatum ligt vast tot iemand toevallig kijkt.
  if (verzoek !== null) {
    return (
      <Card nested>
        <Sectie
          symbool="deadline" kop={t('deadline.verzoek_loopt')}
          hulp={t('deadline.verzoek_uitleg', { oud: toonDatum(verzoek.old_date, opmaaktaal()), nieuw: toonDatum(verzoek.new_date, opmaaktaal()) })}
          hulpNormaal
        />
        <Card nested>
          <Body muted>&ldquo;{verzoek.reason}&rdquo;</Body>
        </Card>
        <Caption>{t('deadline.buddy_beslist')}</Caption>
        <Button variant="stil" busy={bezig} onPress={() => void trekVerzoekIn()}>
          {t('deadline.verzoek_intrekken')}
        </Button>
        {fout === null ? null : <Caption danger>{fout}</Caption>}
      </Card>
    );
  }

  if (!open) {
    return (
      <Card nested>
        <Sectie symbool="deadline" kop={t('deadline.kop')} acties={<Button symbool="calendar-edit" onPress={() => setOpen(true)}>{gedeeld ? t('deadline.vraag_knop') : t('deadline.verzet_knop')}</Button>} />

        {/*
          ⚠️ Een afgewezen verzoek moet je te zien krijgen. Zonder dit verdwijnt
             het gewoon van je scherm zodra iemand "Liever niet" kiest, staat er
             weer een leeg formulier alsof je nooit iets gevraagd hebt, en typ je
             het een tweede keer zonder te weten dat er al nee gezegd is.

             Dit staat uitsluitend op je eigen doelscherm. Een lijst met
             afgewezen verzoeken vóór de groep zou precies het tegenslagsignaal
             over een ander zijn dat domeinregel 7 verbiedt.
        */}
        {besluit === null ? null : (
          <Card nested>
            <Body>
              {besluit.status === 'approved'
                ? t('deadline.akkoord', { datum: toonDatum(besluit.new_date, opmaaktaal()) })
                : t('deadline.afgewezen')}
            </Body>
            {besluit.decision_note === null ? null : (
              <Body muted>&ldquo;{besluit.decision_note}&rdquo;</Body>
            )}
            {besluit.status === 'rejected' ? (
              <Caption>{t('deadline.opnieuw_vragen')}</Caption>
            ) : null}
          </Card>
        )}

        <Body muted>
          {gedeeld ? t('deadline.gedeeld_uitleg') : t('deadline.alleen_uitleg')}
        </Body>
      </Card>
    );
  }

  return (
    <Card nested>
      <Sectie symbool="deadline" kop={t('deadline.nieuwe_datum')} />
      {/*
        ⚠️ Een kalender en geen tekstveld — QS8-223. `min` is morgen en niet
           vandaag: `zetStreefdatum()` eist een datum in de toekomst, en die
           grens hoort een dag te zijn die je niet kunt aantikken in plaats van
           een melding achteraf.
      */}
      <DatumKeuze
        label={t('deadline.datum_label')}
        waarde={datum}
        onKies={setDatum}
        startDag={startDag}
        vandaag={vandaag}
        min={addDays(vandaag, 1)}
      />

      {kiesbaar ? (
        <Choice
          label={t('deling.welke_groep')}
          hint={t('deling.welke_groep_hint')}
          opties={groepen.map((g) => ({ waarde: g.group_id, label: g.name }))}
          waarde={groepId}
          onKies={setGroepId}
        />
      ) : null}

      {gedeeld ? (
        <>
          {/*
            ⚠️ "Wat is er veranderd" en niet "waarom haal je het niet". De vraag
               gaat over de omstandigheid en niet over de persoon — dezelfde
               toon als vraag 2 van de weekafsluiting, en om dezelfde reden.
          */}
          <Field
            label={t('deadline.wat_veranderd')}
            hint={t('deadline.wat_veranderd_hint', {
              groep: groep?.name ?? t('deadline.jouw_groep'),
            })}
            value={argument}
            onChangeText={setArgument}
            multiline
            maxLength={ARGUMENT_MAX}
            placeholder={t('deadline.argument_voorbeeld')}
          />
          {/*
            ⚠️ `telTekens()` en niet `.length` — QS8-118. De teller moet in
               dezelfde eenheid tellen als de grens die hem afdwingt, anders
               zegt hij "Lang genoeg" op een ander moment dan het schema en de
               database. Met emoji scheelde dat een factor twee.
          */}
          <Caption>
            {telTekens(argument.trim()) < ARGUMENT_MIN
              ? tAantal('deadline.nog_tekens', ARGUMENT_MIN - telTekens(argument.trim()))
              : t('deadline.lang_genoeg')}
          </Caption>
          {/*
            ⚠️ **Vóór de verzendknop en niet erna** — QS8-370. Dit verzoek opent
               een oppervlak: vanaf het moment dat het bestaat, weet de groep dát
               er een straf op dit doel staat (migratie 0218,
               `straffen_bij_uitstelverzoek()`). Dat is zelf een consequentie, en
               domeinregel 5 verbiedt een stilzwijgende. Je hoort het dus te weten
               vóórdat je verstuurt, niet erna.

               ⚠️ **De tekst zegt allebei de helften, en dat is geen omhaal.** Wat
                  er opengaat is het bestáán van de straf; wat erin staat gaat
                  niet mee. De eerste versie van dit oppervlak gaf de `body`, de
                  `image_url` en het id van de getuige weg, omdat het een policy
                  was en RLS geen kolommen kan beperken. Een waarschuwing die
                  meer belooft dicht te houden dan de database dichthoudt, is
                  erger dan geen waarschuwing — dus als iemand dit oppervlak ooit
                  verruimt, hoort deze zin mee te veranderen.

               ⚠️ Het oppervlak sluit weer zodra je het doel niet meer met die
                  groep deelt: ontkoppelen trekt de toestemming in
                  (beslisdocument 002). Zolang je het wél deelt, blijft het open,
                  ook nadat er beslist is — anders raakt de beslisser het zicht
                  kwijt op wat hij heeft toegestaan.
          */}
          {heeftStraf ? <Body>{t('deadline.straf_wordt_zichtbaar')}</Body> : null}
        </>
      ) : null}

      {fout === null ? null : <Caption danger>{fout}</Caption>}
      <View style={styles.knoppen}>
        <Button symbool="send"
          variant="primair"
          busy={bezig}
          disabled={!magVersturen}
          onPress={() => void bewaar()}
        >
          {gedeeld ? t('deadline.versturen') : t('deadline.vastleggen')}
        </Button>
        <Button symbool="close" variant="stil" onPress={() => setOpen(false)}>
          {t('deadline.annuleren')}
        </Button>
      </View>
    </Card>
  );
}

/** De beloning — QS8-34. Voor jezelf, dus geen groep en geen bevestigingsstap. */
function Beloning({
  goalId,
  bestaand,
  onKlaar,
}: {
  readonly goalId: string;
  readonly bestaand: Commitment | undefined;
  readonly onKlaar: () => void;
}) {
  const { profiel } = useProfiel();
  const [tekst, setTekst] = useState('');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  if (bestaand) {
    // ⚠️ De uitleg komt uit `tekstVoor()` en staat niet hier. Dat is geen
    //    netheid: de toon bij een straf die afgegaan is, is een
    //    acceptatiecriterium van QS8-84, en teksten die verspreid door schermen
    //    staan, lopen uit elkaar zodra er een tweede scherm bijkomt.
    const stand = tekstVoor(bestaand);

    return (
      <Card>
        <Sectie symbool="beloning" kop={t('beloning.jouw')} />
        <Body>{bestaand.body}</Body>
        <Caption>{t('commitment.stand', { titel: stand.titel, uitleg: stand.uitleg })}</Caption>
        <Caption>
          {/*
            ⚠️ **In de zone van de lézer en niet in UTC.** Hier stond
               `confirmed_at.slice(0, 10)`, en dat is de UTC-dag: wie in Los
               Angeles om 17:00 een commitment vastlegt, zag daar de dag erna
               staan. Een datum bij een afspraak die een consequentie draagt
               (domeinregel 5) hoort te kloppen.
          */}
          {t('beloning.vastgelegd_op', {
            datum: toonMoment(bestaand.confirmed_at, profiel?.tz ?? apparaatTijdzone(), opmaaktaal()),
          })}
        </Caption>
        <Spoor commitmentId={bestaand.id} />
      </Card>
    );
  }

  async function bewaar() {
    setBezig(true);
    setFout(null);
    const uitkomst = await zetBeloning(goalId, { body: tekst, image_url: null });
    if (!uitkomst.ok) setFout(uitkomst.melding);
    else onKlaar();
    setBezig(false);
  }

  return (
    <Card>
      <Sectie symbool="beloning" kop={t('beloning.kop')} toelichting={t('beloning.uitleg')} />
      {/*
        ⚠️ QS8-85: dit moet er letterlijk staan. Iemand die een bedrag invult,
           hoort niet te hoeven raden of de app zijn rekening gaat plunderen.
           Er staat een test op deze zin.
      */}
      <Caption>{t('commitment.geen_afrekening')}</Caption>
      <Field
        label={t('beloning.veld')}
        value={tekst}
        onChangeText={setTekst}
        placeholder={t('beloning.voorbeeld')}
        error={fout ?? undefined}
        knoppen={
          <Button symbool="content-save-outline" busy={bezig} onPress={() => void bewaar()}>
            {t('beloning.vastleggen')}
          </Button>
        }
      />
    </Card>
  );
}

/**
 * Met welke groepen dit doel gedeeld wordt — QS8-56 (PRD 5.5).
 *
 * ⚠️ **Dit blok voegt geen recht toe, het maakt een bestaand recht zichtbaar.**
 *    `goal_group_links` heeft sinds migratie 0001 een samengestelde sleutel
 *    `(goal_id, group_id)`, dus twee groepen per doel kon altijd al. Ook het
 *    groepsscherm stond het al toe: `KoppelDoel` filtert alleen op de koppelingen
 *    van díé groep, dus wie in twee groepen achter elkaar hetzelfde doel koos,
 *    had het. Wat ontbrak was de kant van het doel — nergens stond wat je met wie
 *    deelt, en dus kon je het ook niet overzien of terugdraaien zonder eerst naar
 *    elk groepsscherm apart te lopen.
 *
 * ⚠️ **Elke groep is een aparte toestemming, en dat is waarom er per rij een
 *    ontkoppelknop staat en niet één "stop met delen".** Ontkoppelen van A hoort
 *    B ongemoeid te laten; dat is de belofte die de RLS ook maakt
 *    (`goal_group_links_delete` kijkt naar één rij) en die dit scherm niet mag
 *    versimpelen.
 *
 * ⚠️ **De zin over wat je deelt staat per groep en niet boven de lijst.** Een
 *    doel mag tegelijk in een open en een beschermde groep staan — EPIC 13 toetst
 *    precies die stand — en dan is één zin boven de lijst voor de helft onwaar.
 *    Dat is exact de fout die de critical-user-ronde van 24-08 vond bij
 *    `koppel.uitleg`, alleen op een ander scherm.
 */
function GedeeldMet({
  goalId,
  gekoppeld,
  mijnGroepen,
  onKlaar,
}: {
  readonly goalId: string;
  readonly gekoppeld: readonly DoelGroep[];
  readonly mijnGroepen: readonly Lijstgroep[];
  readonly onKlaar: () => void;
}) {
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  const koppelbaar = koppelbareGroepen(mijnGroepen, gekoppeld);
  const labels = zichtbaarheidLabels();
  // `gekoppeld` is na elke herlaadronde een nieuwe lijst, dus een nieuw antwoord of een nieuwe koppeling leest opnieuw.
  const { data: stand, loading } = useAsync(() => laadDeelstand(goalId), [goalId, gekoppeld]);
  const deel = { goalId, stand, laden: loading, onKlaar, onVerouderd: onKlaar };

  async function voer(groupId: string, handeling: () => Promise<Resultaat<true>>) {
    setBezig(groupId);
    setFout(null);

    const uitkomst = await handeling();
    setBezig(null);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    onKlaar();
  }

  return (
    <Card>
      <Sectie symbool="gedeeldMet" kop={t('deling.kop')} hulp={t('deling.uitleg')} />

      {gekoppeld.length === 0 ? (
        <Body muted>{t('deling.nergens')}</Body>
      ) : (
        gekoppeld.map((groep) => (
          <Card nested key={groep.group_id}>
            <Subheading>{groep.name}</Subheading>
            <Caption>{labels[groep.zichtbaarheid]}</Caption>
            <Body muted>
              {groep.zichtbaarheid === 'open'
                ? t('deling.uitleg_open')
                : t('deling.uitleg_beschermd')}
            </Body>
            <Koppelvraag {...deel} groep={groep}>
              <Button
                variant="stil"
                busy={bezig === groep.group_id}
                disabled={bezig !== null && bezig !== groep.group_id}
                onPress={() =>
                  void voer(groep.group_id, () => ontkoppelDoelVanGroep(goalId, groep.group_id))
                }
              >
                {t('koppel.ontkoppel')}
              </Button>
            </Koppelvraag>
          </Card>
        ))
      )}

      {/*
        ⚠️ Drie uitkomsten en alle drie hebben een eigen zin. "Geen groepen" en
           "al je groepen hebben het al" zien er zonder tekst identiek uit — een
           lege ruimte — terwijl het tegenovergestelde antwoorden zijn op de vraag
           waarom je hier niets kunt.
      */}
      <Sectie symbool="ookDelenMet" kop={t('deling.koppel_kop')} />

      {mijnGroepen.length === 0 ? (
        <Body muted>{t('deling.geen_groepen')}</Body>
      ) : koppelbaar.length === 0 ? (
        <Body muted>{t('deling.overal')}</Body>
      ) : (
        koppelbaar.map((groep) => (
          <Card nested key={groep.group_id}>
            <Subheading>{groep.name}</Subheading>
            <Caption>{labels[groep.zichtbaarheid]}</Caption>
            <Body muted>
              {groep.zichtbaarheid === 'open'
                ? t('deling.uitleg_open')
                : t('deling.uitleg_beschermd')}
            </Body>
            <Koppelactie {...deel} groep={groep}>
              <Button symbool="share-variant-outline" metTekst
                busy={bezig === groep.group_id}
                disabled={bezig !== null && bezig !== groep.group_id}
                onPress={() =>
                  void voer(groep.group_id, () => koppelDoelAanGroep(goalId, groep.group_id))
                }
              >
                {t('deling.koppel', { naam: groep.name })}
              </Button>
            </Koppelactie>
          </Card>
        ))
      )}

      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

/**
 * De straf — QS8-35.
 *
 * ⚠️ Domeinregel 5: nooit stilzwijgend geactiveerd. Er zit daarom een aparte
 *    bevestigingsstap tussen, waarin de consequentie letterlijk uitgeschreven
 *    staat. Eén knop die meteen vastlegt zou de regel technisch halen en
 *    inhoudelijk breken.
 *
 * ⚠️ De keuzelijst toont alleen groepen waar je lid van bent en mensen met wie
 *    je een groep deelt. Dat is gebruiksgemak — de echte grens ligt in
 *    `commitments_insert` (migratie 0006, uitgebreid in 0168).
 *
 * ⚠️ **Een persoon als getuige is een kleinere kring, geen lege kring** (QS8-228).
 *    Domeinregel 11 verandert niet: de getuige krijgt leesrecht op het moment
 *    dat de straf verschuldigd wordt, en geen seconde eerder. Wat verandert is
 *    hoevéél mensen dat zijn.
 */
/**
 * Een verschuldigde straf waarvan de getuige verdween — QS8-333, migratie 0212.
 *
 * ⚠️ **Dit is de enige knop naar `herstel_stuurloze_straf()`.** Zonder hem staat
 *    er een straf die in werking is en die de eigenaar niet meer kan bedienen —
 *    precies het gat dat het issue beschrijft. `exports:controle` wordt rood
 *    zodra deze kaart verdwijnt en de functie blijft staan.
 *
 * ⚠️ **De kaart verschijnt alléén als de straf werkelijk stuurloos is.** Dezelfde
 *    toets als de server doet: verschuldigd én zonder begunstigde. Een knop tonen
 *    die de server met `heeft_nog_een_begunstigde` afwijst, leert alleen dat de
 *    app onbetrouwbaar is — dezelfde redenering als bij de intrekknop hierboven.
 *
 * ⚠️ **Afwikkelen vraagt een bevestiging, en die zit niet alleen hier.** De
 *    server weigert met `niet_bevestigd` als het scherm hem overslaat: een
 *    commitment device gaat nooit stilzwijgend uit (domeinregel 5).
 */
/**
 * De bevestiging vóór het afwikkelen van een stuurloze straf — QS8-333.
 *
 * ⚠️ **Apart component en niet een tak in `StuurlozeStraf`.** Die functie kwam
 *    anders boven de vijftig regels uit, en `regel15:controle` telt dat in de
 *    schermlaag als ratel: het aantal mag alleen dalen. De splitsing is hier
 *    bovendien inhoudelijk juist — dit is een eigen stap met een eigen vraag.
 */
function StuurlozeStrafBevestiging({
  bezig,
  fout,
  onBevestig,
  onTerug,
}: {
  readonly bezig: boolean;
  readonly fout: string | null;
  readonly onBevestig: () => void;
  readonly onTerug: () => void;
}) {
  return (
    <Card nested>
      <Sectie symbool="straf" kop={t('stuurloos.zeker')} hulp={t('stuurloos.afwikkelen_uitleg')} hulpNormaal />
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      <View style={styles.knoppen}>
        <Button symbool="check" variant="primair" busy={bezig} onPress={onBevestig}>
          {t('stuurloos.ja_afwikkelen')}
        </Button>
        <Button variant="stil" onPress={onTerug}>
          {t('stuurloos.terug')}
        </Button>
      </View>
    </Card>
  );
}

/**
 * De keuze die een stuurloze straf aanbiedt — QS8-333.
 *
 * ⚠️ **Zonder groepsgenoot geen dood veld maar uitleg** (regel 16): staat er
 *    niemand om aan te wijzen, dan zegt de kaart dat, en blijft afwikkelen over.
 */
function StuurlozeStrafKeuze({
  reden,
  mensen,
  gekozen,
  bezig,
  fout,
  onKies,
  onAanwijzen,
  onAfwikkelen,
}: {
  readonly reden: StuurlozeReden;
  readonly mensen: readonly MogelijkeBegunstigde[];
  readonly gekozen: MogelijkeBegunstigde | undefined;
  readonly bezig: boolean;
  readonly fout: string | null;
  readonly onKies: (id: string) => void;
  readonly onAanwijzen: () => void;
  readonly onAfwikkelen: () => void;
}) {
  return (
    <Card nested>
      <Sectie symbool="straf" kop={t(reden === 'groep_verlaten' ? 'stuurloos.kop_groep' : 'stuurloos.kop')} hulp={t(reden === 'groep_verlaten' ? 'stuurloos.uitleg_groep' : 'stuurloos.uitleg')} />
      {mensen.length > 0 ? (
        <>
          <Choice
            label={t('stuurloos.wie')}
            opties={mensen.map((m) => ({ waarde: m.id, label: m.naam }))}
            waarde={gekozen?.id ?? ''}
            onKies={onKies}
            hint={gekozen === undefined ? t('stuurloos.kies_eerst') : undefined}
          />
        </>
      ) : (
        <Body muted>{t('stuurloos.niemand')}</Body>
      )}
      <Knoppenrij>
        {mensen.length === 0 ? null : (
          <Button symbool="account-outline" variant="primair" busy={bezig} disabled={gekozen === undefined} onPress={onAanwijzen}>
            {t('stuurloos.aanwijzen')}
          </Button>
        )}
        <Button variant="stil" onPress={onAfwikkelen}>
          {t('stuurloos.afwikkelen')}
        </Button>
      </Knoppenrij>
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

type StuurlozeStrafProps = { readonly straf: Commitment; readonly reden: StuurlozeReden; readonly onKlaar: () => void };

function StuurlozeStraf({ straf, reden, onKlaar }: StuurlozeStrafProps) {
  const [bevestigen, setBevestigen] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [gekozen, setGekozen] = useState('');

  const mensen = useAsyncMetTerugval(fetchMogelijkeBegunstigden, GEEN_BEGUNSTIGDEN, []);
  // ⚠️ QS8-651: bij één kandidaat is dat de getuige, bij twee of meer alleen wie
  //    de gebruiker aanwees — en tot dan niemand. Een getuige leest je straf
  //    zodra hij verschuldigd is (domeinregel 11); die kiest de app niet voor je.
  const nieuweGetuige = enigeOfGekozen(mensen, gekozen, (m) => m.id);

  async function voer(stap: HerstelStap) {
    setBezig(true);
    setFout(null);
    const opties = stap.actie === 'afwikkelen' ? { bevestigd: true } : { getuige: stap.getuige };
    const uitkomst = await herstelStuurlozeStraf(straf.id, stap.actie, opties);
    setBezig(false);
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }
    setBevestigen(false);
    onKlaar();
  }

  if (bevestigen) {
    return (
      <StuurlozeStrafBevestiging
        bezig={bezig}
        fout={fout}
        onBevestig={() => void voer({ actie: 'afwikkelen' })}
        onTerug={() => setBevestigen(false)}
      />
    );
  }

  return (
    <StuurlozeStrafKeuze
      reden={reden}
      mensen={mensen}
      gekozen={nieuweGetuige}
      bezig={bezig}
      fout={fout}
      onKies={setGekozen}
      onAanwijzen={() => {
        if (nieuweGetuige !== undefined) void voer({ actie: 'nieuwe_getuige', getuige: nieuweGetuige.id });
      }}
      onAfwikkelen={() => setBevestigen(true)}
    />
  );
}

/**
 * Wie de straf te lezen krijgt, of `null` zolang dat niet gekozen is — QS8-651.
 *
 * ⚠️ Eén plek die van `soort` plus de twee afgeleide keuzes een `Begunstigde`
 *    maakt. `kanVerder`, de bevestigknop en `bewaar()` lezen alle drie dezelfde
 *    `const begunstigde`; dat zij nooit uiteenlopen komt door die ene binding,
 *    deze functie houdt `Straf` alleen korter.
 */
function gekozenBegunstigde(
  soort: 'groep' | 'persoon',
  groep: StrafGroep | undefined,
  persoon: MogelijkeBegunstigde | undefined,
): Begunstigde | null {
  if (soort === 'groep') return groep === undefined ? null : { soort, id: groep.id };
  return persoon === undefined ? null : { soort, id: persoon.id };
}

/**
 * De bevestiging van een straf op een teamaandeel — QS8-698, besluit van Quinten
 * 20-11-2026: drie vaste regels en één knop, in de vorm van de weekbelofte.
 *
 * ⚠️ Het gevolg, wie het ziet en wanneer, en hoe je intrekt, elk op een eigen regel.
 *    De tekst belooft geen melding aan het team, en zegt dat het aandeel zelf dicht
 *    blijft. Apart component en niet een tak in `Straf`, zodat `Straf` niet
 *    langer wordt.
 */
function TeamStrafBevestiging({
  soort,
  naam,
  tekst,
  kanBevestigen,
  bezig,
  fout,
  onBevestig,
  onTerug,
}: {
  readonly soort: 'groep' | 'persoon';
  readonly naam: string;
  readonly tekst: string;
  readonly kanBevestigen: boolean;
  readonly bezig: boolean;
  readonly fout: string | null;
  readonly onBevestig: () => void;
  readonly onTerug: () => void;
}) {
  const teamGroep = soort === 'groep';
  const wie = teamGroep ? t('straf.team.collegas') : naam;
  const kiesEerst = teamGroep ? 'straf.kies_groep_eerst' : 'straf.kies_persoon_eerst';
  return (
    <Card>
      <Sectie
        symbool="straf" kop={t('straf.team.kop')}
        hulp={teamGroep ? t('straf.team.haal_niet_groep', { groep: naam }) : t('straf.team.haal_niet_persoon', { naam })}
        hulpNormaal
      />
      <Body muted>{t('straf.team.gevolg', { tekst: schoneEneRegel(tekst) })}</Body>
      <Caption>{teamGroep ? t('straf.team.wie_groep', { groep: naam }) : t('straf.team.wie_persoon', { naam })}</Caption>
      <Caption>{t('straf.team.wanneer', { wie })}</Caption>
      <Caption>{t('straf.team.niet_zien')}</Caption>
      <Caption>{t('straf.team.intrekken')}</Caption>
      {kanBevestigen ? null : <Caption>{t(kiesEerst)}</Caption>}
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      <View style={styles.knoppen}>
        <Button symbool="check" variant="primair" busy={bezig} disabled={!kanBevestigen} onPress={onBevestig}>
          {t('straf.ja_vastleggen')}
        </Button>
        <Button variant="stil" onPress={onTerug}>{t('straf.terug')}</Button>
      </View>
    </Card>
  );
}

/**
 * Wie je straf te zien krijgt zodra hij verschuldigd is — QS8-800.
 *
 * ⚠️ **Alleen voor de eigenaar**, en dat is de aanroeper die het afdwingt
 *    (`vanMij`) én de bron: de naam komt uit `groups` en `profiles` met de
 *    policies van vandaag, dus niemand leest via dit blok iets wat hij vóór
 *    QS8-800 niet al kon. Geen nieuw groepszichtbaar oppervlak (domeinregel 7).
 *
 * ⚠️ Apart component, want het haalt zelf op: een hook hoort niet in de tak
 *    van `Straf` die alleen bij een bestaande straf loopt.
 *
 * ⚠️ **QS8-820 (0343): de stuurloze kaart hangt hier ook aan.** Een groep waar de
 *    eigenaar geen lid meer van is, maakt een verschuldigde straf stuurloos, en
 *    dat is precies wanneer de naam niet te lezen is. Eén ophaalactie voor beide,
 *    zodat de regel en de kaart nooit iets anders zeggen. Voor een ander dan de
 *    eigenaar wordt niets opgehaald.
 */
function StrafBegunstigde({
  straf,
  stand,
  vanMij,
  onKlaar,
}: {
  readonly straf: Commitment;
  readonly stand: { readonly titel: string; readonly uitleg: string };
  readonly vanMij: boolean;
  readonly onKlaar: () => void;
}) {
  const wie = useAsyncMetTerugval(
    () => (vanMij ? fetchBegunstigdeNaam(straf) : Promise.resolve(null)),
    null,
    [straf.id, straf.beneficiary_group_id, straf.beneficiary_user_id, vanMij],
  );
  // ⚠️ QS8-820: de stuurloze kaart leest dezelfde naam. Zie `stuurlozeReden()`.
  const reden = stuurlozeReden(straf, wie);
  // ⚠️ QS8-820: "de groep kan dit nu lezen" is onwaar zolang je er geen lid van bent.
  const uitleg = reden === 'groep_verlaten' ? t('commitment.penalty.due.uitleg_groep_verlaten') : stand.uitleg;
  return (
    <>
      <Caption>{t('commitment.stand', { titel: stand.titel, uitleg })}</Caption>
      {vanMij ? <BegunstigdeRegel wie={wie} /> : null}
      {reden === null ? null : <StuurlozeStraf straf={straf} reden={reden} onKlaar={onKlaar} />}
    </>
  );
}

function BegunstigdeRegel({ wie }: { readonly wie: BegunstigdeNaam | null }) {
  if (wie === null) return null;
  if (wie.fout) return <Caption>{t('straf.begunstigde.fout')}</Caption>;
  if (wie.naam === null) {
    return (
      <Caption>
        {t(wie.soort === 'groep' ? 'straf.begunstigde.groep_onzichtbaar' : 'straf.begunstigde.persoon_onzichtbaar')}
      </Caption>
    );
  }
  return (
    <Caption>
      {wie.soort === 'groep'
        ? t('straf.begunstigde.groep', { groep: wie.naam })
        : t('straf.begunstigde.persoon', { naam: wie.naam })}
    </Caption>
  );
}

export function Straf({
  goalId,
  commitments,
  streefdatumVoorbij,
  vanMij,
  metUitstelverzoek,
  onKlaar,
}: {
  readonly goalId: string;
  readonly commitments: readonly Commitment[];
  readonly streefdatumVoorbij: boolean;
  /** QS8-800: de naam van de getuige staat alleen op de kaart van de eigenaar. */
  readonly vanMij: boolean;
  /** QS8-814: is er een niet-ingetrokken uitstelverzoek op dit doel? Dan noemt de intrekvraag de groep. */
  readonly metUitstelverzoek: boolean;
  readonly onKlaar: () => void;
}) {
  const router = useRouter();
  const [tekst, setTekst] = useState('');
  const [soort, setSoort] = useState<'groep' | 'persoon'>('groep');
  const [groepId, setGroepId] = useState('');
  const [gekozenPersoon, setGekozenPersoon] = useState('');
  const [bevestigen, setBevestigen] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  // QS8-698: de lijst komt van `fetchStrafKeuzes` en biedt alleen wat de database
  //    toelaat (0325). Op een aandeel alleen het eigen team, op een gewoon doel
  //    geen teamgroep. De database blijft de grendel; dit is het gemak.
  const keuzes = useAsyncMetTerugval(() => fetchStrafKeuzes(goalId), GEEN_STRAFKEUZES, [goalId]);
  const groepen = keuzes.groepen;
  const mensen = keuzes.personen;
  const aandeel = keuzes.aandeel;

  // ⚠️ Afgeleid en niet in state gezet vanuit de lading: twee plekken die
  //    hetzelfde weten gaan uit de pas lopen, en dan verstuurt het scherm een
  //    andere persoon dan het toont. En sinds QS8-651 zonder stille eerste: bij
  //    één kandidaat is het die ene, bij twee of meer alleen wie de gebruiker
  //    aanwees. De begunstigde is wie je straf te lezen krijgt zodra hij
  //    verschuldigd is (domeinregel 11), en dat kiest de app niet voor je.
  const gekozenGroep = enigeOfGekozen(groepen, groepId, (g) => g.id);
  const persoon = enigeOfGekozen(mensen, gekozenPersoon, (m) => m.id);
  const bestaand = commitments.find(isDoelstraf);

  if (bestaand) {
    const stand = tekstVoor(bestaand);
    const magIntrekken = isOpenstaand(bestaand);
    const straf = bestaand;

    return (
      <Card>
        <Sectie symbool="straf" kop={t('straf.jouw')} />
        <Body>{bestaand.body}</Body>
        {/* ⚠️ QS8-333 en QS8-820: de stand, de getuige en de stuurloze kaart staan hierin. */}
        <StrafBegunstigde straf={straf} stand={stand} vanMij={vanMij} onKlaar={onKlaar} />
        {/*
          ⚠️ De knop verdwijnt zodra de straf verschuldigd is, en dat is geen
             cosmetiek: `commitments_update` weigert het dan sowieso (0057). Een
             knop tonen die de server afwijst, leert iemand alleen dat de app
             onbetrouwbaar is — en hier is het juist de bedoeling dat je merkt
             dat je er niet meer onderuit komt.
        */}
        {/*
          ⚠️ QS8-814: intrekken vraagt een tweede bevestiging, in de vorm van QS8-799.
             De eerste tik schrijft niets; zie `StrafIntrekken`. QS8-340 (de uitkomst
             van het intrekken bereikte niemand) blijft gedekt: de melding staat daar.
             `key`: een openstaande vraag hoort nooit bij een andere straf.
        */}
        {magIntrekken ? (
          <StrafIntrekken key={straf.id} strafId={straf.id} metUitstelverzoek={metUitstelverzoek} onKlaar={onKlaar} />
        ) : null}
        <Spoor commitmentId={bestaand.id} />
      </Card>
    );
  }

  // ⚠️ **Dezelfde reden als bij de intrekknop hierboven: geen knop tonen die de
  //    server afwijst.** Sinds migratie 0170 weigert `commitments_insert` een
  //    straf op een doel waarvan de streefdatum al voorbij is — die zou bij de
  //    eerstvolgende rollover meteen verschuldigd zijn, en dat was de
  //    spamvector van QS8-293. Uitleg én een uitweg: de streefdatum verzetten
  //    staat een kaart hoger op ditzelfde scherm.
  if (streefdatumVoorbij) {
    return (
      <Card nested>
        <Sectie symbool="straf" kop={t('straf.kop')} hulp={t('straf.datum_voorbij')} />
      </Card>
    );
  }

  // QS8-1060: naast een lopende of verschuldigde weekbelofte weigert de database een straf (0314).
  //    Zichtbaar en niet achter de uitlegknop, want deze zin vervangt het formulier.
  //    Alleen bij de eigenaar: de zin zegt "je weekbelofte", en een getuige leest de rij wel.
  const naastBelofte = vanMij ? strafNaastBelofte(commitments) : null;
  if (naastBelofte !== null) {
    return (
      <Card nested>
        <Sectie symbool="straf" kop={t('straf.kop')} />
        <Body>{t(naastBelofte)}</Body>
      </Card>
    );
  }

  // ⚠️ Uitleg én een uitweg, geen dood veld. Zonder groep is er ook geen
  //    groepsgenoot om als getuige te kiezen — de band lóópt via de groep.
  if (groepen.length === 0 && mensen.length === 0) {
    return (
      <Card nested>
        <Sectie symbool="straf" kop={t('straf.kop')} hulp={t('straf.geen_groep')} />
        <Button onPress={() => router.push('/(tabs)/groep')}>{t('straf.naar_groepen')}</Button>
      </Card>
    );
  }

  const getuige = soort === 'groep' ? gekozenGroep?.name : persoon?.naam;
  const begunstigde = gekozenBegunstigde(soort, gekozenGroep, persoon);
  const kanVerder = tekst.trim().length >= 3 && begunstigde !== null;

  async function bewaar() {
    if (begunstigde === null) return;
    setBezig(true);
    setFout(null);
    const uitkomst = await zetStraf(goalId, { body: tekst, image_url: null }, begunstigde);
    if (!uitkomst.ok) setFout(uitkomst.melding);
    else {
      setBevestigen(false);
      onKlaar();
    }
    setBezig(false);
  }

  // QS8-698: een aandeel krijgt zijn eigen bevestiging, met het team of de teamgenoot erin.
  if (bevestigen && aandeel) {
    return (
      <TeamStrafBevestiging
        soort={soort}
        naam={soort === 'groep' ? (gekozenGroep?.name ?? '') : (persoon?.naam ?? '')}
        tekst={tekst}
        kanBevestigen={begunstigde !== null}
        bezig={bezig}
        fout={fout}
        onBevestig={() => void bewaar()}
        onTerug={() => setBevestigen(false)}
      />
    );
  }

  if (bevestigen) {
    return (
      <Card>
        <Sectie
          symbool="straf" kop={t('straf.zeker')}
          hulp={t('straf.bevestig_uitleg', { groep: getuige ?? t('straf.jouw_groep') })}
          hulpNormaal
        />
        {/* ⚠️ **De geschoonde tekst en niet de rauwe state** — gevonden in de
            security-review op QS8-507. `zetStraf()` haalt hem door
            `commitmentSchema`, dat sinds 0284 strijkt; zou dit scherm de rauwe
            waarde tonen, dan bevestigt de gebruiker A en slaat de app B op.
            Domeinregel 5 eist dat een consequentie expliciet bevestigd én
            auditeerbaar is, en de begunstigde groep leest later `body` — niet
            wat hier stond. */}
        <Body muted>{t('straf.dan_geldt', { tekst: schoneEneRegel(tekst) })}</Body>
        <Caption>{t('straf.tot_dan')}</Caption>
        {/* ⚠️ Valt de begunstigde weg terwijl dit scherm openstaat (de lijst
            ververst na een andere kaart), dan staat de knop uit en zegt de zin
            waarom — geen knop die stil niets doet (regel 14). */}
        {begunstigde === null ? (
          <Caption>{t(soort === 'groep' ? 'straf.kies_groep_eerst' : 'straf.kies_persoon_eerst')}</Caption>
        ) : null}
        {fout === null ? null : <Caption danger>{fout}</Caption>}
        <View style={styles.knoppen}>
          <Button symbool="check" variant="primair" busy={bezig} disabled={begunstigde === null} onPress={() => void bewaar()}>
            {t('straf.ja_vastleggen')}
          </Button>
          <Button variant="stil" onPress={() => setBevestigen(false)}>
            {t('straf.terug')}
          </Button>
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <Sectie symbool="straf" kop={t('straf.kop')} hulp={t('straf.uitleg')} />
      <Caption>{t('straf.geen_geld')}</Caption>

      <Field
        label={t('straf.veld')}
        value={tekst}
        onChangeText={setTekst}
        placeholder={t('straf.voorbeeld')}
      />

      {/*
        ⚠️ De keuze tussen groep en persoon staat er alleen als er ook echt wat te
           kiezen valt. Eén optie aanbieden is een vraag stellen waarvan het
           antwoord al vaststaat.
      */}
      {groepen.length > 0 && mensen.length > 0 ? (
        <Choice
          label={t('straf.wie_getuige')}
          opties={[
            { waarde: 'groep', label: t('straf.een_groep') },
            { waarde: 'persoon', label: t('straf.een_persoon') },
          ]}
          waarde={soort}
          onKies={setSoort}
        />
      ) : null}

      {soort === 'groep' && groepen.length > 0 ? (
        <Choice
          label={t('straf.welke_groep')}
          opties={groepen.map((g) => ({ waarde: g.id, label: g.name }))}
          waarde={gekozenGroep?.id ?? ''}
          onKies={setGroepId}
          hint={gekozenGroep === undefined ? t('straf.kies_groep_eerst') : undefined}
        />
      ) : null}

      {soort === 'persoon' && mensen.length > 0 ? (
        <>
          <Choice
            label={t('straf.welke_persoon')}
            opties={mensen.map((m) => ({ waarde: m.id, label: m.naam }))}
            waarde={persoon?.id ?? ''}
            onKies={setGekozenPersoon}
            hint={persoon === undefined ? t('straf.kies_persoon_eerst') : undefined}
          />
          <Caption>{t('straf.persoon_uitleg')}</Caption>
        </>
      ) : null}

      <Button disabled={!kanVerder} onPress={() => setBevestigen(true)}>
        {t('straf.verder')}
      </Button>
    </Card>
  );
}

/**
 * Een doel afronden — QS8-83.
 *
 * ⚠️ **Dit is het moment waar EPIC 9 op wachtte.** Vóór migratie 0057 kon een
 *    doel nooit `completed` worden, en dus kwam er ook nooit een beloning vrij.
 *
 * ⚠️ Onomkeerbaar, met een bevestiging die zegt wát het kost — dezelfde eis als
 *    bij afsluiten en weggooien (QS8-106). De tekst staat in `BEVESTIGING` en
 *    staat daar onder test.
 *
 * ⚠️ De knop verschijnt niet zolang er een mijlpaal openstaat. De server weigert
 *    het dan óók (`open_milestones`), en dat is de echte grens; dit is het
 *    vriendelijke gezicht ervan. Dat er dan een uitleg staat in plaats van niets,
 *    is met opzet: "de knop is er niet" laat iemand raden waarom.
 */
function Afronden({
  doel,
  userId,
  onKlaar,
}: {
  readonly doel: DoelMetVoortgang;
  readonly userId: string;
  readonly onKlaar: () => void;
}) {
  const [vraagt, setVraagt] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const moment = useMoment();

  const open = (doel.milestones_total ?? 0) - (doel.milestones_done ?? 0);

  if (doel.status === 'completed') {
    return (
      <Card>
        <MomentViering m={moment} />
        <Sectie symbool="afronden" kop={t('afronden.afgerond')} toelichting={t('afronden.afgerond_uitleg')} />
      </Card>
    );
  }

  // Gearchiveerd: eerst terughalen. De server zegt hetzelfde (`not_active`).
  if (doel.status !== 'active') return null;

  async function rond() {
    setBezig(true);
    setFout(null);

    const uitkomst = await rondDoelAf(doel.id, userId);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    setBezig(false);
    setVraagt(false);
    moment.vier('doel');
    onKlaar();
  }

  if (vraagt) {
    return (
      <Bevestiging
        tekst={bevestigingen().doelAfronden}
        bezig={bezig}
        fout={fout}
        onBevestig={() => void rond()}
        onAnnuleer={() => {
          setVraagt(false);
          setFout(null);
        }}
      />
    );
  }

  if (open > 0) {
    return (
      <Card nested>
        <Sectie symbool="afronden" kop={t('afronden.kop')} toelichting={open === 1 ? t('afronden.een_open') : t('afronden.meer_open', { aantal: open })} />
      </Card>
    );
  }

  return (
    <Card>
      <Sectie symbool="afronden" kop={t('afronden.kop')} toelichting={t('afronden.alles_af')} />
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      <Button
        onPress={() => setVraagt(true)}
        accessibilityLabel={t('afronden.knop_label', { titel: doel.title ?? '' })}
      >
        {t('afronden.knop')}
      </Button>
    </Card>
  );
}

/** Archiveren — QS8-32. Omkeerbaar, en dat verschil moet zichtbaar zijn. */
function Archiveren({
  doel,
  userId,
  onKlaar,
}: {
  readonly doel: DoelMetVoortgang;
  readonly userId: string;
  readonly onKlaar: () => void;
}) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const gearchiveerd = doel.status === 'archived';

  // ⚠️ **De uitkomst werd hier weggegooid — QS8-350.** Mislukte het archiveren,
  //    dan stopte de spinner, ververste het scherm, stond het doel onveranderd en
  //    volgde er geen woord uitleg. `zetArchief()` bóuwde de melding netjes op;
  //    hij bereikte alleen niemand. Dezelfde vorm als `void signOut()` in QS8-245,
  //    maar dan met een kaal `await` in plaats van een `void` — en dat is precies
  //    de vorm die de grendel toen niet kende.
  async function schakel() {
    setBezig(true);
    setFout(null);

    const uitkomst = await zetArchief(doel.id, userId, !gearchiveerd);

    setBezig(false);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    onKlaar();
  }

  return (
    <Card nested>
      <Sectie symbool="archiveren" kop={gearchiveerd ? t('archief.terughalen_kop') : t('archief.kop')} hulp={gearchiveerd ? t('archief.terughalen_uitleg') : t('archief.uitleg')} />
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      <Button busy={bezig} onPress={() => void schakel()}>
        {gearchiveerd ? t('archief.terughalen') : t('archief.archiveren')}
      </Button>
    </Card>
  );
}

/**
 * Herplannen bij een onhaalbare deadline — QS8-96.
 *
 * ⚠️ Dit is het moment waarop mensen apps als deze weggooien: het doel is dood,
 *    de app blijft herinneringen sturen, en de gebruiker verwijdert hem. De
 *    issue zegt het zo, en dat is de hele reden dat dit blok bestaat — een uitweg
 *    in plaats van stilte.
 *
 * ⚠️ **Toon: nuchter en behulpzaam, geen verwijt** (acceptatiecriterium 6). Er
 *    staat nergens dat je iets fout hebt gedaan. Een deadline die niet meer
 *    klopt, is informatie en geen oordeel.
 *
 * ⚠️ Bijstellen breekt je reeks niet en wist niets (criterium 3). Dat kán ook
 *    niet: een deadline verzetten raakt `goals.target_date` en niet
 *    `weekly_goals`, mijlpalen laten vallen zet ze op `dropped` in plaats van ze
 *    te verwijderen, en `goal_events` legt elke wijziging append-only vast
 *    (criterium 4). Deze kaart wijst alleen de weg naar bestaande handelingen;
 *    hij voert zelf niets uit. Dat scheelt een tweede plek waar dezelfde
 *    wijziging langs kan.
 */
function Herplannen({
  risico,
  heeftStraf,
}: {
  readonly risico: Risico | null;
  readonly heeftStraf: boolean;
}) {
  if (risico?.stand !== 'unreachable') return null;

  const weken = risico.reden?.weken_over ?? null;
  const open = risico.reden?.open_mijlpalen ?? null;

  /**
   * ⚠️ Vier sleutels en geen ternair middenin de zin. Er stonden er twee —
   *    `is`/`zijn` en `week`/`weken` — en die vorm werkt alleen in een taal met
   *    precies twee meervoudsvormen. Bovendien las hij "Er staan 1 mijlpalen
   *    open" zodra er nog één over was: het meervoud van de mijlpalen was
   *    helemaal niet meegenomen.
   */
  const stand =
    open === null || weken === null
      ? ''
      : open === 1
        ? weken === 1
          ? t('herplannen.stand_1_1')
          : t('herplannen.stand_1_n', { weken })
        : weken === 1
          ? t('herplannen.stand_n_1', { open })
          : t('herplannen.stand_n_n', { open, weken });

  return (
    <Card nested>
      <Sectie symbool="herplannen" kop={t('herplannen.kop')} />

      <Body muted>
        {stand}
        {t('herplannen.geen_ramp')}
      </Body>

      <Body>{t('herplannen.drie_dingen')}</Body>

      <View style={styles.uitwegen}>
        <View style={styles.uitweg}>
          <Body>{t('herplannen.datum_kop')}</Body>
          <Caption>{t('herplannen.datum_uitleg')}</Caption>
        </View>

        <View style={styles.uitweg}>
          <Body>{t('herplannen.mijlpalen_kop')}</Body>
          <Toelichting onderwerp={t('herplannen.mijlpalen_kop')} tekst={t('herplannen.mijlpalen_uitleg')} />
        </View>

        <View style={styles.uitweg}>
          <Body>{t('herplannen.kleiner_kop')}</Body>
          <Toelichting onderwerp={t('herplannen.kleiner_kop')} tekst={t('herplannen.kleiner_uitleg')} />
        </View>
      </View>

      {/*
        ⚠️ Acceptatiecriterium 5: is er een straf ingesteld, dan hoort de
           gebruiker vóór het verzetten te weten wat dat daarvoor betekent.
           Domeinregel 11 zegt dat een straf pas in werking treedt bij een
           verstreken deadline — dus de datum verzetten is precies de handeling
           die dat moment verschuift, en dat mag geen verrassing zijn.
      */}
      {heeftStraf ? (
        <Caption danger>{t('herplannen.let_op_straf')}</Caption>
      ) : null}

      <Toelichting onderwerp={t('herplannen.mijlpalen_kop')} tekst={t('herplannen.reeks_blijft')} />
    </Card>
  );
}

/**
 * "Vraag je groep om hulp" — QS8-95, het scharnierpunt van EPIC 12.
 *
 * ⚠️ **Nooit automatisch** (acceptatiecriterium 1). De kaart verschijnt bij
 *    stand "achterstand" en verder gebeurt er niets: er gaat pas iets naar de
 *    groep als de gebruiker de tekst gelezen heeft, hem eventueel aangepast
 *    heeft, en op verzenden drukt. Dat is wat deze functie tot een geldige
 *    uitzondering op domeinregel 7 maakt — de route loopt via de persoon.
 *
 * ⚠️ Het bericht is een **gewoon chatbericht**, geen systeembericht. Dat scheelt
 *    een migratie (de allowlist hoeft niet open), reageren werkt vanzelf, en het
 *    klopt inhoudelijk: een systeembericht is iets dat de app zegt, dit is iets
 *    dat de gebruiker zegt.
 *
 * ⚠️ Wegklikken blijft weg (acceptatiecriterium 5). De keuze staat op het
 *    apparaat en niet in de database: het is een schermvoorkeur, en een kolom
 *    toevoegen vraagt eerst toestemming. Gevolg: op een nieuwe telefoon komt de
 *    kaart één keer terug.
 */
function HulpVragen({
  doel,
  risico,
  groepen,
  userId,
}: {
  readonly doel: DoelMetVoortgang;
  readonly risico: Risico | null;
  readonly groepen: readonly DoelGroep[];
  readonly userId: string | null;
}) {
  const [tekst, setTekst] = useState('');
  const [groepId, setGroepId] = useState('');
  const [open, setOpen] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [verstuurd, setVerstuurd] = useState(false);
  const { weg, verberg, geladen } = useHulpvraagVerborgen(doel.id);

  // ⚠️ Afgeleid en niet in een effect gezet, en sinds QS8-651 zonder stille
  //    standaard: bij één groep is dat die groep, bij twee of meer alleen de
  //    groep die de gebruiker aanwees — tot dan is er geen ontvanger en staat de
  //    verstuurknop uit. Dit is route 2 van domeinregel 7: de gebruiker kiest
  //    zelf wie zijn achterstand te zien krijgt, en "de eerste" is geen keuze.
  const gekozenGroep = enigeOfGekozen(groepen, groepId, (g) => g.group_id);

  // Alleen bij achterstand, alleen met een groep om het aan te vragen, en
  // alleen als hij niet weggeklikt is.
  if (risico?.stand !== 'behind' || groepen.length === 0 || !geladen || weg || userId === null) {
    return null;
  }

  if (verstuurd) {
    return (
      <Card nested>
        <Sectie symbool="hulp" kop={t('hulpvraag.verstuurd_kop')} hulp={t('hulpvraag.verstuurd_uitleg')} />
      </Card>
    );
  }

  async function verstuur() {
    if (userId === null || gekozenGroep === undefined) return;
    setBezig(true);
    setFout(null);

    const uitkomst = await stuurBericht(gekozenGroep.group_id, userId, tekst);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    setBezig(false);
    setVerstuurd(true);
  }

  if (!open) {
    return (
      <Card nested>
        <Sectie symbool="hulp" kop={t('hulpvraag.kop')} hulp={t('hulpvraag.uitleg')} />

        <View style={styles.knoppen}>
          <Button symbool="lifebuoy"
            variant="primair"
            onPress={() => {
              setTekst(
                hulpvraagVoorstel({
                  doeltitel: doel.title,
                  wekenOver: risico?.reden?.weken_over ?? null,
                }),
              );
              setOpen(true);
            }}
          >
            {t('hulpvraag.vraag_knop')}
          </Button>
          <Button variant="stil" onPress={verberg}>
            {t('hulpvraag.niet_nu')}
          </Button>
        </View>
      </Card>
    );
  }

  return (
    <Card nested>
      <Sectie symbool="hulp" kop={t('hulpvraag.wat_vragen')} />

      <Field
        label={t('hulpvraag.bericht')}
        hint={t('hulpvraag.bericht_hint')}
        value={tekst}
        onChangeText={setTekst}
        multiline
        numberOfLines={4}
        maxLength={HULPVRAAG_MAX}
      />

      {/* ⚠️ Bij één groep géén lijst maar de naam, zodat de gebruiker leest wie
          zijn achterstand te zien krijgt. De lijst komt terug zodra er niets
          gekozen is — ook bij één groep, want dat is de stand na "kies Vrienden,
          ontkoppel Vrienden": de keuze is dan weg en de knop staat uit tot hij
          de overgebleven groep zelf aanwijst (security-ronde QS8-651). */}
      {groepen.length === 1 && gekozenGroep !== undefined ? (
        <Caption>{t('hulpvraag.gaat_naar', { groep: gekozenGroep.name })}</Caption>
      ) : (
        <Choice
          label={t('hulpvraag.welke_groep')}
          opties={groepen.map((g) => ({ waarde: g.group_id, label: g.name }))}
          waarde={gekozenGroep?.group_id ?? ''}
          onKies={setGroepId}
          hint={gekozenGroep === undefined ? t('hulpvraag.kies_eerst') : undefined}
        />
      )}

      {fout === null ? null : <Caption danger>{fout}</Caption>}

      <View style={styles.knoppen}>
        <Button symbool="send"
          variant="primair"
          busy={bezig}
          disabled={tekst.trim().length < 3 || gekozenGroep === undefined}
          onPress={() => void verstuur()}
        >
          {t('hulpvraag.versturen')}
        </Button>
        <Button symbool="close" variant="stil" disabled={bezig} onPress={() => setOpen(false)}>
          {t('hulpvraag.annuleren')}
        </Button>
      </View>
    </Card>
  );
}

/**
 * De Risico-radar op het doelscherm — QS8-94.
 *
 * ⚠️ **Uitsluitend voor de eigenaar**, en dat is criterium 3 van de issue. De
 *    afdwinging zit in de database: `goal_risk` is eigenaar-only sinds migratie
 *    0050. Dit scherm is sowieso van de eigenaar, maar het component staat
 *    bewust niet in een gedeelde kaart die ooit op een groepsscherm kan belanden
 *    — dat is de valkuil "een component dat op het verkeerde scherm kan
 *    belanden" uit de overdracht.
 *
 * ⚠️ Rendert niets zonder rij. Een doel dat net is aangemaakt heeft nog geen
 *    stand: de radar draait bij de rollover en bij elke goedkeuring, niet bij
 *    het openen van een scherm (criterium 2 van QS8-93).
 */
function Risicoradar({ risico }: { readonly risico: Risico | null }) {
  const [waarom, setWaarom] = useState(false);

  if (risico === null) return null;

  return (
    <Card nested>
      <Sectie symbool="haalbaarheid" kop={t('radar.kop')} />

      <RisicoBadge
        stand={risico.stand}
        uitleg={waarom ? risicoUitleg(risico.stand, risico.reden) : undefined}
      />

      {waarom ? (
        <Button symbool="chevron-up" variant="stil" onPress={() => setWaarom(false)}>
          {t('radar.verbergen')}
        </Button>
      ) : (
        <Button variant="stil" onPress={() => setWaarom(true)}>
          {t('radar.waarom')}
        </Button>
      )}

      <Coachwoord stand={risico.stand} />

      {/*
        ⚠️ Deze zin staat er omdat de gebruiker anders moet raden hoeveel hij
           deelt. Een risicostand is een afgeleide van gemiste weken, en dat is
           precies waar domeinregel 7 over gaat — vandaar dat hij nergens in de
           groep terechtkomt. Wil je je groep om hulp vragen, dan is dat een
           knop die jij indrukt (QS8-95).
      */}
      <Caption>{t('radar.alleen_jij')}</Caption>
    </Card>
  );
}

/**
 * Het woord van de Doelcoach bij een tegenvallende stand — besluit 28-08-2026.
 *
 * ⚠️ **Variant B, en dat is een keuze van Quinten met een reden erbij.** Er lag
 *    een regel dat de coach *"nooit ongevraagd bij stilstand"* spreekt, omdat
 *    een coach die uit zichzelf begint een controleur wordt. Quinten heeft die
 *    afgewogen en gekozen voor ongevraagd aanmoedigen, met de testronde als
 *    ijkpunt: valt het verkeerd, dan gaat het alsnog naar variant A (alleen als
 *    je de coach zelf aanspreekt). Zie `docs/GROENE-NOTITIES.md` §3b.
 *
 * ⚠️ **Waarom dit domeinregel 7 niet raakt, en waarom dat gemeten is en niet
 *    aangenomen.** Dit blok hangt aan `risico`, en dat komt uit `goal_risk`.
 *    Die tabel draagt sinds migratie 0050 één policy — `goal_risk_select` met
 *    `owner_id = auth.uid()` — dus een groepsgenoot krijgt hier `null` en ziet
 *    niets. De grens ligt in de database en niet in dit scherm.
 *
 * ⚠️ **Aanmoedigen is hier niet "je kunt het".** Elke zin wijst naar iets wat de
 *    app écht kan: de vloer (domeinregel 8), de adempauze, of het bijstellen van
 *    de streefdatum. Een aanmoediging zonder handvat is een dooddoener, en die
 *    leert een gebruiker het blok over te slaan.
 */
function Coachwoord({ stand }: { readonly stand: Risico['stand'] }) {
  // Op koers is er niets aan te moedigen. Een coach die ook dán iets zegt,
  // wordt behang.
  if (stand === 'on_track') return null;

  return (
    <>
      <Caption>{t('coach.woord_kop')}</Caption>
      <Body>{t(`coach.woord.${stand}`)}</Body>
    </>
  );
}

/**
 * Het auditspoor van één commitment — de knop die bij `fetchCommitmentSpoor()` ontbrak.
 *
 * ⚠️ **Domeinregel 5 eist dit met zoveel woorden:** alles wat een consequentie
 *    oplegt moet expliciet bevestigd zijn, **auditeerbaar**, en nooit
 *    stilzwijgend geactiveerd. De tabel `commitment_events` bestaat sinds EPIC 9
 *    en `fetchCommitmentSpoor()` sinds QS8-106 — met nul aanroepers. Het spoor
 *    was er dus wel en niemand kon het zien, en dat is precies zo goed als geen
 *    spoor.
 *
 * ⚠️ **Alleen de eigenaar leest dit, en dat komt van RLS en niet van dit
 *    scherm.** `commitment_events_select` eist dat het commitment aan een doel
 *    van `auth.uid()` hangt. Dat is ook de goede kant op voor domeinregel 7: het
 *    spoor van een straf vertelt wanneer iemand hem verschuldigd werd.
 *
 * ⚠️ **Dichtgeklapt tot je erom vraagt.** Een commitment is een afspraak, geen
 *    logboek; wie er elke keer een lijst gebeurtenissen naast krijgt, leest de
 *    afspraak niet meer. De knop staat er wél altijd, want een spoor dat je moet
 *    zoeken is geen spoor.
 */
function Spoor({ commitmentId }: { readonly commitmentId: string }) {
  const { profiel } = useProfiel();
  const [open, setOpen] = useState(false);

  const { data, loading, error, herlaad } = useAsync(
    open ? () => fetchCommitmentSpoor(commitmentId) : null,
    [open, commitmentId],
  );

  if (!open) {
    return (
      <Pictogramknop glyph="chevron-down" tekst={t('commitmentspoor.toon')} accessibilityLabel={t('commitmentspoor.toon')} onPress={() => setOpen(true)} />
    );
  }

  return (
    <View style={styles.blokken}>
      <AsyncView
        loading={loading}
        error={error}
        data={data}
        isEmpty={(rijen) => rijen.length === 0}
        onRetry={herlaad}
        empty={{
          title: t('commitmentspoor.leeg_titel'),
          body: t('commitmentspoor.leeg_tekst'),
        }}
      >
        {(rijen) => (
          <View style={styles.mijlpalen}>
            {rijen.map((rij) => (
              <View key={rij.id} style={styles.mijlpaal}>
                <Body>{spoorLabels()[rij.event_type] ?? rij.event_type}</Body>
                {/*
                  ⚠️ Hier stond `created_at.slice(0, 16).replace('T', ' ')`: een
                     ISO-tijdstempel in UTC, dus de verkeerde notatie én het
                     verkeerde uur. Een auditspoor (domeinregel 5) hoort in de
                     zone van wie het leest.
                */}
                <Caption>{toonMoment(rij.created_at, profiel?.tz ?? apparaatTijdzone(), opmaaktaal())}</Caption>
              </View>
            ))}
          </View>
        )}
      </AsyncView>

      <Pictogramknop glyph="chevron-up" tekst={t('commitmentspoor.verberg')} accessibilityLabel={t('commitmentspoor.verberg')} onPress={() => setOpen(false)} />
    </View>
  );
}

/**
 * Mijlpalen beheren — QS8-39, migratie 0049.
 *
 * ⚠️ Het handmatige pad moet volledig zijn, ook als er nooit AI gebruikt is
 *    (acceptatiecriterium 1). De Doelcoach vult mijlpalen in; hij is er geen
 *    voorwaarde voor. Daarom staat dit blok er altijd, ook bij een doel dat
 *    nooit door de Doelcoach is gegaan.
 *
 * ⚠️ Herordenen gaat via één RPC en niet via losse updates per rij. De unieke
 *    index `(goal_id, order_index)` is DEFERRABLE: schuiven mag binnen één
 *    transactie, en PostgREST geeft je er per verzoek precies één.
 */
export function Mijlpalen({
  doel,
  groepen,
  onKlaar,
  onCoach,
}: {
  readonly doel: DoelMetVoortgang;
  /** De groepen waar dit doel aan hangt; de uitleg bij terugzetten noemt hun bericht. */
  readonly groepen: readonly DoelGroep[];
  readonly onKlaar: () => void;
  readonly onCoach: () => void;
}) {
  const router = useRouter();
  const { profiel } = useProfiel();
  const vandaag = profiel ? localDateIn(profiel.tz, now()) : null;
  const startDag = profiel ? (profiel.week_start_day as Weekday) : null;
  const [open, setOpen] = useState(false);
  const [titel, setTitel] = useState('');
  /**
   * ⚠️ **Dezelfde drie velden als bij bewerken, en dat is dezelfde grendel** —
   *    QS8-225. `maakMijlpaal()` neemt `MijlpaalInvoer`, en daar zijn
   *    `description` en `target_date` verplichte sleutels met een nullable
   *    waarde. Dit formulier stuurde ze allebei hard op `null`: een mijlpaal was
   *    alleen met een titel aan te maken, en de omschrijving moest er daarna via
   *    "bewerken" in — twee handelingen voor één ding.
   */
  const [omschrijving, setOmschrijving] = useState('');
  const [datum, setDatum] = useState('');
  /** De mijlpaal die op dit moment bewerkt wordt, of `null`. */
  const [bewerkt, setBewerkt] = useState<Mijlpaal | null>(null);
  /** De mijlpaal waar de verwijdervraag bij openstaat, of `null` (QS8-912: niets verdwijnt zonder bevestiging). */
  const [vraagt, setVraagt] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [ronde, setRonde] = useState(0);

  const meldtInGroep = useMeldtInGroep(doel.id, groepen.length > 0);
  const moment = useMoment();
  const mijlpalen = useAsyncMetTerugval(() => fetchMijlpalen(doel.id), LEGE_MIJLPALEN, [doel.id, ronde]);

  const ververs = () => { setRonde((n) => n + 1); onKlaar(); };

  async function voegToe() {
    setBezig(true);
    setFout(null);

    const uitkomst = await maakMijlpaal(doel.id, {
      title: titel,
      description: omschrijving.trim() === '' ? null : omschrijving,
      target_date: datum.trim() === '' ? null : datum,
    });

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    setBezig(false);
    setTitel('');
    setOmschrijving('');
    setDatum('');
    setOpen(false);
    ververs();
  }

  async function schuif(id: string, richting: 'omhoog' | 'omlaag') {
    const nieuweVolgorde = verplaats(
      mijlpalen.map((m) => m.id),
      id,
      richting,
    );

    // ⚠️ De volledige lijst, want de RPC weigert een deelverzameling — daarmee
    //    zijn dubbele posities en gaten te maken.
    const uitkomst = await herordenMijlpalen(doel.id, nieuweVolgorde);
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    ververs();
  }

  async function zetStatus(id: string, status: 'todo' | 'done' | 'dropped') {
    setVraagt(null);
    const uitkomst = await zetMijlpaalStatus(id, status);
    // ⚠️ Ook na een weigering verversen: loopt het venster af terwijl het scherm
    //    openstaat, dan hoort de knop daarna weg te zijn (QS8-919).
    setFout(uitkomst.ok ? null : uitkomst.melding);
    if (uitkomst.ok && status === 'done') moment.vier('mijlpaal');
    ververs();
  }

  async function weg(id: string) {
    setBezig(true);
    const uitkomst = await verwijderMijlpaal(id);
    setBezig(false);
    if (uitkomst.ok) setVraagt(null);
    else setFout(uitkomst.melding);
    // ⚠️ Ook na een fout: is de mijlpaal elders op gehaald gezet, dan verdwijnt de
    //    vraag hier doordat de verse status hem verbergt (QS8-914).
    ververs();
  }

  return (
    <Card nested>
      {/*
        ⚠️ De Doelcoach staat hier en niet bovenaan het scherm, en alleen bij een doel zónder mijlpalen. Hij is een
           hulpmiddel bij een leeg doel, geen knop die je elke keer ziet — en het handmatige pad hoort ernaast te
           blijven bestaan (QS8-39, criterium 1). QS8-898: de lege staat en de coachknop staan op de x van de kop.
      */}
      <MomentViering m={moment} />
      <Sectie
        symbool="mijlpalen" kop={t('mijlpalenblok.kop')} acties={open ? null : <Pictogramknop glyph="plus" accessibilityLabel={t('mijlpalenblok.toevoegen_knop')} onPress={() => setOpen(true)} />}
        hulp={mijlpalen.length === 0 ? t('mijlpalenblok.leeg') : undefined}
        actie={mijlpalen.length === 0 ? { label: t('mijlpalenblok.coach'), onPress: onCoach } : undefined}
      >
        {mijlpalen.length === 0 ? null : (
        <Regellijst>
          {mijlpalen.map((m, i) => (
            <Regel
              key={m.id}
              markering={
                m.status === 'done'
                  ? { soort: 'stip', toon: 'progress', vorm: 'cirkel' }
                  : { soort: 'stip', toon: 'neutral', vorm: 'ring' }
              }
              titel={m.title}
              // ⚠️ QS8-225: de omschrijving van een gegenereerde mijlpaal (`MIJLPAAL_SCHEMA` zet `description` in
              //    `required`) staat hier en niet achter "bewerken"; een lege of witte omschrijving toont `Regel` niet.
              omschrijving={m.description}
              meta={
                <>
              <Caption>
                {m.status === 'done'
                  ? t('mijlpalenblok.gehaald')
                  : t('mijlpalenblok.stap', { nummer: i + 1, totaal: mijlpalen.length })}
              </Caption>

              {/*
                ⚠️ Een eigen regel en geen achtervoegsel meer aan de stapnummering.
                   " · streefdatum 2027-03-31" achter "Stap 2 van 5" leest als één
                   mededeling terwijl het er twee zijn, en de datum verdween in de
                   staart van de zin.
              */}
              {m.target_date === null ? null : (
                <Caption>{t('mijlpalenblok.streefdatum', { datum: toonDatum(m.target_date, opmaaktaal()) })}</Caption>
              )}

              <MijlpaalTerugUitleg mijlpaal={m} doelstatus={doel.status} meldtInGroep={meldtInGroep} />
                </>
              }
              acties={
                <View style={styles.knoppenRij}>
                {/*
                  ⚠️ Op "gehaald" zetten plaatst een systeembericht in elke
                     gekoppelde groep, en een chatbericht is een onveranderlijke
                     kopie. Terugzetten haalt dat bericht niet weg, en de uitleg
                     hierboven zegt dat. Terugzetten kan tot 24 uur (QS8-919).
                */}
                <MijlpaalStatusknop
                  mijlpaal={m}
                  doelstatus={doel.status}
                  onZet={(status) => void zetStatus(m.id, status)}
                />

                {/*
                  ⚠️ **QS8-41, en dit is de knop die de keten levend maakt.** Een
                     datalaag met een RPC en een grant waar geen scherm bij kan,
                     is dood hout dat geen enkele test ziet — dat is de les van
                     QS8-113 en van QS8-112, waar `maakWeekdoel()` door niets
                     werd aangeroepen terwijl twee issues op Done stonden.

                  ⚠️ Niet bij een gehaalde mijlpaal. Weekstappen laten bedenken
                     voor iets wat al af is, is een AI-call weggooien — en elke
                     call gaat van hetzelfde dagbudget af (0182).
                */}
                {m.status === 'done' ? null : (
                  <Button symbool="calendar-week"
                    variant="stil"
                    accessibilityLabel={t('mijlpalenblok.weekstappen_label', { titel: m.title })}
                    onPress={() => router.push(`/doel/weekdoelen/${doel.id}?mijlpaal=${m.id}`)}
                  >
                    {t('mijlpalenblok.weekstappen')}
                  </Button>
                )}

                {/* ⚠️ Aan de rand uit en niet weg (QS8-1024, MC 2a): anders staan potlood en prullenbak per regel elders. */}
                <Pictogramknop
                  glyph="arrow-up"
                  accessibilityLabel={t('mijlpalenblok.omhoog_label', { titel: m.title })}
                  disabled={i === 0}
                  onPress={() => void schuif(m.id, 'omhoog')}
                />

                <Pictogramknop
                  glyph="arrow-down"
                  accessibilityLabel={t('mijlpalenblok.omlaag_label', { titel: m.title })}
                  disabled={i === mijlpalen.length - 1}
                  onPress={() => void schuif(m.id, 'omlaag')}
                />

                {/*
                  ⚠️ **De knop bij `wijzigMijlpaal()`, die tot 28-08 ontbrak.**
                     Aanmaken, verwijderen, herordenen en op gehaald zetten konden
                     allemaal; alleen de tekst zelf was permanent. Dezelfde klasse
                     als `wijzigDoel()` en als QS8-113: elk schakeltje af, de keten
                     nergens verbonden, en geen enkele test die dat kón zien.
                */}
                <Pictogramknop
                  glyph="pencil-outline"
                  accessibilityLabel={t('mijlpalenblok.bewerken_label', { titel: m.title })}
                  onPress={() => {
                    setFout(null);
                    setBewerkt(bewerkt?.id === m.id ? null : m);
                  }}
                />

                {/* Een gehaalde mijlpaal blijft staan (QS8-914); de database weigert het ook, 0389. */}
                {m.status === 'done' ? null : (
                  <Pictogramknop
                    glyph="trash-can-outline"
                    variant="gevaar" tekst={t('knop.verwijderen')}
                    accessibilityLabel={t('mijlpalenblok.verwijderen_label', { titel: m.title })}
                    onPress={() => {
                      setFout(null);
                      setVraagt(m.id);
                    }}
                  />
                )}
                </View>
              }
            >
              {vraagt !== m.id || m.status === 'done' ? null : (
                <Bevestiging
                  tekst={bevestigingen().mijlpaalVerwijderen}
                  bezig={bezig}
                  onBevestig={() => void weg(m.id)}
                  onAnnuleer={() => setVraagt(null)}
                />
              )}
              {bewerkt?.id === m.id ? (
                <MijlpaalBewerken
                  mijlpaal={bewerkt}
                  onKlaar={() => {
                    setBewerkt(null);
                    ververs();
                  }}
                  onAnnuleer={() => setBewerkt(null)}
                />
              ) : null}
            </Regel>
          ))}
        </Regellijst>
        )}
      </Sectie>

      {fout === null ? null : <Caption danger>{fout}</Caption>}

      {open ? (
        <View style={styles.pauzeForm}>
          <Field
            label={t('mijlpalenblok.nieuwe')}
            hint={t('mijlpalenblok.nieuwe_hint')}
            value={titel}
            onChangeText={setTitel}
            placeholder={t('mijlpalenblok.nieuwe_voorbeeld')}
          />

          {/*
            ⚠️ **Woordelijk dezelfde velden als `MijlpaalBewerken`, en met opzet.**
               Twee formulieren voor hetzelfde ding die verschillende velden
               tonen, is hoe je een veld kwijtraakt bij de eerste correctie —
               precies wat de kop van dat component beschrijft.

            ⚠️ **Hier stond dat er geen datumkiezer wás.** Dat klopte tot
               03-09: `Kalender` in `shared/ui` is een leesbare heatmap voor het
               overzicht en geen kiezer. `DatumKeuze` is die kiezer wél — QS8-223.
          */}
          <Field
            label={t('mijlpaalbewerken.omschrijving')}
            hint={t('mijlpalenblok.omschrijving_hint')}
            value={omschrijving}
            onChangeText={setOmschrijving}
            multiline
            numberOfLines={3}
          />

          {/*
            ⚠️ **Een kalender en geen tekstveld — QS8-223.** De aantekening die
               hier stond ("er ís geen datumkiezer; er een bouwen is eigen werk")
               klopte tot vandaag; `DatumKeuze` in `shared/ui` is die kiezer.

            ⚠️ **Alleen mét profiel, net als `DeadlineVerzetten` hierboven.** De
               kalender heeft twee dingen uit het profiel nodig die hij nooit zelf
               mag verzinnen: vandaag in jóuw tijdzone, en jouw week-startdag
               (domeinregel 1). Is het profiel niet geladen — de routewacht
               wacht daarop, dus in de praktijk alleen na een mislukte ophaling —
               dan is de mijlpaal nog steeds aan te maken, zonder datum.

            ⚠️ Geen `min`: een mijlpaal in het verleden afvinken is een normale
               handeling, anders dan een streefdatum verzetten.
          */}
          {vandaag === null || startDag === null ? null : (
            <DatumKeuze
              label={t('mijlpaalbewerken.streefdatum')}
              hint={t('mijlpaalbewerken.streefdatum_hint')}
              waarde={datum}
              onKies={setDatum}
              startDag={startDag}
              vandaag={vandaag}
              optioneel
            />
          )}

          <View style={styles.knoppen}>
            <Button symbool="plus"
              variant="primair"
              busy={bezig}
              disabled={titel.trim().length < 3}
              onPress={() => void voegToe()}
            >
              {t('mijlpalenblok.toevoegen')}
            </Button>
            <Button symbool="close"
              variant="stil"
              disabled={bezig}
              onPress={() => {
                setOpen(false);
                setFout(null);
                setOmschrijving('');
                setDatum('');
              }}
            >
              {t('mijlpalenblok.annuleren')}
            </Button>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

/**
 * Eén mijlpaal bewerken — de knop die bij `wijzigMijlpaal()` ontbrak.
 *
 * ⚠️ **Alle drie de velden gaan mee, en dat is geen netheid maar een grendel.**
 *    `wijzigMijlpaal()` stuurt titel, omschrijving én streefdatum in één UPDATE,
 *    zoals `mijlpaalSchema` voorschrijft. Zou dit formulier de omschrijving niet
 *    kennen, dan wiste elke titelcorrectie hem stilzwijgend. Daarom draagt
 *    `Mijlpaal` sinds 28-08 `description` — het type dwingt de juiste waarde af
 *    in plaats van hem te laten raden.
 *
 * ⚠️ **De streefdatum mág hier wél, anders dan bij een doel.** A7 gaat over de
 *    streefdatum van het dóél: die staat in een afspraak met een buddy en
 *    verschuift alleen met akkoord. Een mijlpaal is een eigen tussenstap zonder
 *    afspraak eromheen; hem verzetten raakt niemand anders.
 */
function MijlpaalBewerken({
  mijlpaal,
  onKlaar,
  onAnnuleer,
}: {
  readonly mijlpaal: Mijlpaal;
  readonly onKlaar: () => void;
  readonly onAnnuleer: () => void;
}) {
  const { profiel } = useProfiel();
  const vandaag = profiel ? localDateIn(profiel.tz, now()) : null;
  const startDag = profiel ? (profiel.week_start_day as Weekday) : null;
  const [titel, setTitel] = useState(mijlpaal.title);
  const [omschrijving, setOmschrijving] = useState(mijlpaal.description ?? '');
  const [datum, setDatum] = useState(mijlpaal.target_date ?? '');
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function bewaar() {
    setBezig(true);
    setFout(null);

    const uitkomst = await wijzigMijlpaal(mijlpaal.id, {
      title: titel,
      description: omschrijving.trim() === '' ? null : omschrijving,
      target_date: datum.trim() === '' ? null : datum,
    });

    setBezig(false);
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    onKlaar();
  }

  return (
    <View style={styles.pauzeForm}>
      <Field
        label={t('mijlpaalbewerken.titel')}
        value={titel}
        onChangeText={setTitel}
        placeholder={t('mijlpalenblok.nieuwe_voorbeeld')}
      />

      <Field
        label={t('mijlpaalbewerken.omschrijving')}
        value={omschrijving}
        onChangeText={setOmschrijving}
        multiline
        numberOfLines={3}
      />

      {/* ⚠️ Zie de kalender bij het aanmaken: zelfde grens, zelfde reden. */}
      {vandaag === null || startDag === null ? null : (
        <DatumKeuze
          label={t('mijlpaalbewerken.streefdatum')}
          hint={t('mijlpaalbewerken.streefdatum_hint')}
          waarde={datum}
          onKies={setDatum}
          startDag={startDag}
          vandaag={vandaag}
          optioneel
        />
      )}

      {fout === null ? null : <Caption danger>{fout}</Caption>}

      <View style={styles.knoppen}>
        <Button symbool="content-save-outline"
          variant="primair"
          busy={bezig}
          disabled={titel.trim().length < 3}
          onPress={() => void bewaar()}
        >
          {t('mijlpaalbewerken.bewaren')}
        </Button>
        <Button symbool="close" variant="stil" disabled={bezig} onPress={onAnnuleer}>
          {t('mijlpaalbewerken.annuleren')}
        </Button>
      </View>
    </View>
  );
}

/**
 * Het weekplan — QS8-203, migratie 0138.
 *
 * ⚠️ **Dit blok is de reden dat het plan geen dood hout is.** Een tabel met een
 *    RPC en een grant waar geen scherm bij kan, is precies wat QS8-113 en
 *    QS8-112 opleverden: elk schakeltje af, de keten nergens verbonden, en geen
 *    enkele test die dat kón zien. Het plan wordt gevuld vanaf het coach-scherm
 *    en ingeschoven door de rollover; hier is de plek waar de eigenaar het ziet
 *    en bijstelt.
 *
 * ⚠️ Onwrikbare regel 16: laadstaat, foutstaat én lege staat. De lege staat is
 *    hier het normale geval — de meeste doelen hebben nog geen plan — dus die
 *    zin doet werk en is geen opvulling.
 *
 * ⚠️ De cyclus wordt hier niet berekend. `startWeekplanstapNu()` haalt hem uit
 *    de klok van de gebruiker (correctheidsregel 7).
 */
interface PlanstapBewerkenProps {
  readonly stap: Weekplanstap;
  /** Van het doel: op een ritme-doel heeft elke stap dagen (QS8-990). */
  readonly ritme: Ritme;
  readonly onKlaar: () => void;
  readonly onAnnuleer: () => void;
}

/**
 * Eén geplande stap bijstellen — de knop die bij `stelWeekplanstapBij()` ontbrak
 * (QS8-301, gevonden door `exports:controle`).
 *
 * ⚠️ **Alle velden staan erin, en dat is dezelfde grendel als bij
 *    `MijlpaalBewerken`.** `stelWeekplanstapBij()` stuurt titel, vloer,
 *    plafond én dagen in één UPDATE. Zou dit formulier de vloer niet kennen, dan wiste
 *    elke titelcorrectie hem stilzwijgend — precies de val die bij de mijlpalen
 *    al een keer is opgeschreven.
 *
 * ⚠️ De opslag staat als losse functie hierónder en niet in dit component. Dat
 *    is geen stijl maar coderegel 15: `app/` staat op zijn plafond van lange
 *    functies, en dit component moet eronder blijven.
 */
function WeekplanstapBewerken({ stap, ritme, onKlaar, onAnnuleer }: PlanstapBewerkenProps) {
  const [titel, setTitel] = useState(stap.title);
  const [vloer, setVloer] = useState(stap.floor_text ?? '');
  const [plafond, setPlafond] = useState(stap.ceiling_text ?? '');
  const dagen = useVerplichteDagen(ritme, stap);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  const bewaar = async (): Promise<void> => {
    const gekozen = dagen.eis();
    if (gekozen === null) return;
    setBezig(true);
    setFout(null);
    const melding = await bewaarWeekplanstap(stap.id, { titel, vloer, plafond, dagen: gekozen });
    setBezig(false);
    setFout(melding);
    if (melding === null) onKlaar();
  };

  return (
    <View style={styles.pauzeForm}>
      <Sectie kop={t('weekplan.bewerken_kop')} />
      <Field label={t('weekplan.titel')} value={titel} onChangeText={setTitel} />
      <Field label={t('weekplan.vloer')} value={vloer} onChangeText={setVloer} multiline />
      <Field label={t('weekplan.plafond')} value={plafond} onChangeText={setPlafond} multiline />
      {/* Onder de tekstvelden en boven de knoppen, zoals in het weekdoelformulier (QS8-991 naast QS8-1024). */}
      <Dagenkeuze {...dagen.velden} />
      {fout === null ? null : <Caption danger>{fout}</Caption>}
      {/* Niet in `knoppen` van het plafondveld zoals op main (QS8-1024): de dagen staan tussen het plafond en Bewaren (QS8-990). */}
      <Knoppenrij>
        <Button symbool="content-save-outline" variant="primair" busy={bezig} disabled={titel.trim().length < 3} onPress={() => void bewaar()}>
          {t('weekplan.bewaren')}
        </Button>
        <Button variant="stil" disabled={bezig} onPress={onAnnuleer}>
          {t('weekplan.annuleren')}
        </Button>
      </Knoppenrij>
    </View>
  );
}

/**
 * Slaat een bijgestelde stap op en geeft de foutmelding terug, of `null`.
 *
 * ⚠️ Een lege vloer of plafond gaat als `null` de deur uit en niet als lege
 *    string: `weekplanstapSchema` laat beide toe, maar een lege string is in de
 *    database iets anders dan "niet ingevuld", en het scherm toont die regel dan
 *    als een vloer zonder tekst.
 */
async function bewaarWeekplanstap(
  id: string,
  velden: {
    readonly titel: string;
    readonly vloer: string;
    readonly plafond: string;
    readonly dagen: Dagvelden;
  },
): Promise<string | null> {
  const uitkomst = await stelWeekplanstapBij(id, {
    title: velden.titel,
    floor_text: velden.vloer.trim() === '' ? null : velden.vloer,
    ceiling_text: velden.plafond.trim() === '' ? null : velden.plafond,
    floor_days: velden.dagen.floor_days,
    ceiling_days: velden.dagen.ceiling_days,
  });

  return uitkomst.ok ? null : uitkomst.melding;
}

/** Uitgevoerd voor `tests/render/planstap-dagen.test.ts`. */
export function Weekplan({
  doel,
  klok,
  onKlaar,
}: {
  readonly doel: DoelMetVoortgang;
  readonly klok: UserClock | null;
  readonly onKlaar: () => void;
}) {
  // ⚠️ `useAsync` en geen eigen `levend`-vlag. Dat blokje stond op 25-08 al
  //    tweeëndertig keer woordelijk in deze codebase; `levend:controle` bewaakt
  //    dat er geen drieëndertigste bij komt die één van de vier toetsen vergeet.
  const {
    data: stappen,
    loading: laadt,
    error: laadfout,
    herlaad: laad,
  } = useAsync(() => fetchWeekplan(doel.id), [doel.id]);

  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [bewerkt, setBewerkt] = useState<string | null>(null);

  async function startNu(id: string) {
    if (klok === null) return;
    setBezig(id);
    setFout(null);

    const uitkomst = await startWeekplanstapNu(id, doel.id, klok);
    setBezig(null);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    laad();
    // ⚠️ Het doelscherm herladen en niet alleen dit blok: er staat nu een
    //    weekdoel bij, en het puntenplafond eronder is veranderd.
    onKlaar();
  }

  async function verwijder(id: string) {
    setBezig(id);
    setFout(null);

    const uitkomst = await verwijderWeekplanstap(id);
    setBezig(null);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    laad();
  }

  async function schuif(id: string, richting: 'omhoog' | 'omlaag') {
    // ⚠️ `verplaats()` geeft de lijst ongewijzigd terug als er niets te schuiven
    //    valt. Dan is de RPC een netwerkronde voor niets — en erger, hij zou het
    //    scherm laten knipperen alsof er iets veranderde.
    const volgorde = verplaats(
      (stappen ?? []).map((stap) => stap.id),
      id,
      richting,
    );

    if (volgorde.length === 0) return;

    setBezig(id);
    setFout(null);

    const uitkomst = await herordenWeekplan(doel.id, volgorde);
    setBezig(null);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    laad();
  }

  if (laadt) {
    return (
      <Card nested>
        <Sectie symbool="weekplan" kop={t('weekplan.kop')} />
      </Card>
    );
  }

  // ⚠️ Onwrikbare regel 16: de foutstaat is een eigen tak en niet een leeg blok.
  //    `Weekplanblok` zou anders "er staat nog geen plan klaar" tonen terwijl er
  //    misschien wél een plan is dat gewoon niet binnenkwam — en dat is de
  //    verkeerde geruststelling.
  if (laadfout !== null && laadfout !== undefined) {
    return (
      <Card nested>
        <Sectie symbool="weekplan" kop={t('weekplan.kop')} />
        <Blokfout kop={t('weekplan.laden_mislukt')} onOpnieuw={laad} />
      </Card>
    );
  }

  const teBewerken = (stappen ?? []).find((stap) => stap.id === bewerkt);

  return (
    <Card nested>
      <Weekplanblok
        stappen={stappen ?? []}
        bezig={bezig}
        onStartNu={(id) => void startNu(id)}
        onBewerk={setBewerkt}
        onVerwijder={(id) => void verwijder(id)}
        onSchuif={(id, richting) => void schuif(id, richting)}
      />
      {teBewerken === undefined ? null : (
        <WeekplanstapBewerken
          // ⚠️ Zonder `key` houdt het formulier de velden van de vorige stap vast als je van potlood wisselt, en bewaart
          //    het de titel en de dagen van stap A op stap B.
          key={teBewerken.id}
          stap={teBewerken}
          ritme={leesRitme(doel.ritme)}
          onKlaar={() => {
            setBewerkt(null);
            laad();
          }}
          onAnnuleer={() => setBewerkt(null)}
        />
      )}
      {fout === null ? null : <Caption danger>{fout}</Caption>}
    </Card>
  );
}

/**
 * Een weekdoel toevoegen — QS8-43, QS8-44, QS8-112.
 *
 * ⚠️ Dit scherm ontbrak, en dat is het soort gat dat een afgevinkt vakje
 *    verbergt: QS8-43 en QS8-44 stonden allebei op Done omdat de datalaag klaar
 *    was. `maakWeekdoel()` werd door niets aangeroepen, en daarmee was de
 *    kernlus van de app niet met de hand te doorlopen.
 *
 * ⚠️ De cyclus wordt hier **niet** berekend. `maakWeekdoel()` doet dat uit de
 *    klok van de gebruiker (correctheidsregel 7); dit formulier levert alleen
 *    tekst en een keuze aan.
 */
export function WeekdoelToevoegen({
  doel,
  klok,
  onKlaar,
}: {
  readonly doel: DoelMetVoortgang;
  readonly klok: UserClock | null;
  readonly onKlaar: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [titel, setTitel] = useState('');
  const [vloer, setVloer] = useState('');
  const [plafond, setPlafond] = useState('');
  const [mijlpaalId, setMijlpaalId] = useState<string>(LOS_VAN_MIJLPAAL);

  // ⚠️ Pas ophalen als het formulier open is: dit blok staat op een scherm dat
  //    ook zonder weekdoel bruikbaar moet zijn. Zonder mijlpalen kun je nog
  //    steeds een los weekdoel maken, en dat is de meest voorkomende situatie —
  //    vandaar de lege terugval en geen foutmelding.
  const mijlpalen = useAsyncMetTerugval(
    open ? () => fetchMijlpalen(doel.id) : null,
    LEGE_MIJLPALEN,
    [open, doel.id],
  );
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  /**
   * Telt deze week in dagen? — QS8-260, besluit A53, migratie 0140.
   *
   * ⚠️ **De keuze gaat over déze week en niet over het doel, en dat is de kern
   *    van A53.** `goals.ritme` is de voorkeur van de gebruiker en stuurt het
   *    vóórstel; `weekly_goals.ceiling_days` ís het oordeel over deze week. Zou
   *    het oordeel het doel lezen, dan verandert de uitslag van een afgelopen
   *    week zodra iemand zijn ritme omzet — en een week die op vrijdag "drie van
   *    vijf dagen" was, moet dat blijven.
   *
   *    Vandaar dat dit formulier het ritme van het doel als **beginstand**
   *    gebruikt en het daarna met rust laat: hier wordt `goals.ritme` niet
   *    teruggeschreven. Wie zijn voorkeur wil wijzigen, doet dat bij het doel.
   */
  const [ritme, setRitme] = useState<Ritme>(leesRitme(doel.ritme));
  const [dagen, setDagen] = useState(NIETS_GEKOZEN);
  const [dagenFout, setDagenFout] = useState<string | null>(null);

  // ⚠️ `daily` betekent zeven, en dan is een plafondkeuze een vraag met één
  //    antwoord. `times_per_week` vraagt het wél — dat is precies het verschil
  //    tussen de twee ritmes.
  // ⚠️ **De regel staat in `ritme-invoer.ts` en niet hier, en dat is niet om de
  //    nette reden.** Dit bestand importeert de Supabase-client en die trekt
  //    React Native mee, dus met vitest is er niets van te toetsen — terwijl
  //    juist de vraag wanneer een week in dagen telt onder test hoort te staan.
  const { floor_days: dagenVloer, ceiling_days: dagenPlafond } = dagenUitKeuze(
    ritme,
    dagen.plafond,
    dagen.vloer,
  );

  // De mijlpalen pas ophalen als het formulier open is: dit blok staat op een
  // scherm dat ook zonder weekdoel bruikbaar moet zijn.


  async function bewaar() {
    if (!klok) return;
    // ⚠️ "Geen plafond" zonder vloer werd anders stil een week die geen dagen telt (QS8-991, besluit V2).
    const watMist = meldingBijKeuze(ritme, dagen, false);
    setDagenFout(watMist);
    if (watMist !== null) return;
    setBezig(true);
    setFout(null);

    const uitkomst = await maakWeekdoel(
      klok,
      {
        goal_id: doel.id,
        milestone_id: mijlpaalId === LOS_VAN_MIJLPAAL ? null : mijlpaalId,
        title: titel,
        // Lege tekst is "niet ingevuld" en hoort als null de database in, niet
        // als lege string — anders lijkt er een vloer te zijn die er niet is.
        floor_text: vloer.trim() === '' ? null : vloer,
        ceiling_text: plafond.trim() === '' ? null : plafond,
        // ⚠️ **Dit was de onderbroken keten van QS8-260.** De kolommen, de CHECK,
        //    de grant, het schema en de dagteller op het dashboard stonden er
        //    allemaal; alleen kwam er nooit een getal in, want geen enkel scherm
        //    gaf ze mee. Elk schakeltje af, en het geheel dood — regel 18 vraag 5.
        floor_days: dagenVloer,
        ceiling_days: dagenPlafond,
      },
    );

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    setBezig(false);
    setOpen(false);
    setTitel('');
    setVloer('');
    setPlafond('');
    setDagen(NIETS_GEKOZEN);
    setMijlpaalId(LOS_VAN_MIJLPAAL);
    onKlaar();
  }

  if (!open) {
    return (
      <Card nested>
        <Sectie symbool="weekplan" kop={t('weekdoelform.knop')} acties={<Pictogramknop glyph="plus" accessibilityLabel={t('weekdoelform.knop')} onPress={() => setOpen(true)} />} />
      </Card>
    );
  }

  return (
    <Card nested>
      <Sectie symbool="weekplan" kop={t('weekdoelform.kop')} />

      <Field
        label={t('weekdoelform.titel')}
        hint={t('weekdoelform.titel_hint')}
        value={titel}
        onChangeText={setTitel}
        placeholder={t('weekdoelform.titel_voorbeeld')}
      />

      {/*
        ⚠️ De vloer staat vóór het plafond en krijgt de uitleg, en dat is geen
           volgordekwestie. Domeinregel 8: de vloer is de belangrijkste import
           uit Habit Huddle, en hij is optioneel — dus als de UI hem niet actief
           aanmoedigt, vult niemand hem in en is een slechte week weer een
           verloren week.
      */}
      <Field
        label={t('weekdoelform.vloer')}
        hint={t('weekdoelform.vloer_hint')}
        value={vloer}
        onChangeText={setVloer}
        placeholder={t('weekdoelform.vloer_voorbeeld')}
      />

      <Field
        label={t('weekdoelform.plafond')}
        hint={t('weekdoelform.plafond_hint')}
        value={plafond}
        onChangeText={setPlafond}
        placeholder={t('weekdoelform.plafond_voorbeeld')}
      />

      {/*
        ⚠️ **Onder de tekstvelden en niet erboven, en dat is een volgordekeuze.**
           Wat je deze week wilt bereiken staat in woorden; hoe vaak je eraan
           werkt is een tweede vraag daarover. Andersom begint het formulier met
           een getal en moet de gebruiker raden waar dat getal over gaat.

        ⚠️ Dit is de keuze voor **deze week**, niet voor het doel — zie de state
           hierboven. De beginstand komt uit `goals.ritme`.
      */}
      <Choice
        label={t('weekdoelform.ritme')}
        hint={t('weekdoelform.ritme_hint')}
        opties={RITMES.map((r) => ({ waarde: r, label: ritmeLabels()[r] }))}
        waarde={ritme}
        onKies={(gekozen) => {
          setRitme(gekozen as Ritme);
          setDagenFout(null);
        }}
      />
      <Caption>{ritmeUitleg()[ritme]}</Caption>

      <Dagenkeuze
        ritme={ritme}
        keuze={dagen}
        onKies={(keuze) => {
          setDagen(keuze);
          setDagenFout(null);
        }}
        fout={dagenFout}
      />

      {/*
        Alleen tonen als er iets te kiezen valt. Eén optie ("los van een
        mijlpaal") is geen keuze maar een verplicht veld dat niets doet.
      */}
      {mijlpalen.length === 0 ? null : (
        <Choice
          label={t('weekdoelform.mijlpaal')}
          hint={t('weekdoelform.mijlpaal_hint')}
          opties={[
            { waarde: LOS_VAN_MIJLPAAL, label: t('weekdoelform.los') },
            ...mijlpalen.map((m) => ({ waarde: m.id, label: m.title })),
          ]}
          waarde={mijlpaalId}
          onKies={setMijlpaalId}
        />
      )}

      {fout === null ? null : <Caption danger>{fout}</Caption>}

      <View style={styles.knoppen}>
        <Button symbool="plus"
          variant="primair"
          busy={bezig}
          disabled={titel.trim().length < 3 || klok === null}
          onPress={() => void bewaar()}
        >
          {t('weekdoelform.toevoegen')}
        </Button>
        <Button symbool="close"
          variant="stil"
          disabled={bezig}
          onPress={() => {
            setOpen(false);
            setFout(null);
          }}
        >
          {t('weekdoelform.annuleren')}
        </Button>
      </View>
    </Card>
  );
}

/**
 * De adempauze — QS8-82, migratie 0048.
 *
 * ⚠️ Vakantie, ziekte, een piek op het werk. Een reis hoort je niet terug naar
 *    nul te zetten. Tijdens een adempauze krijgt een onvoltooid weekdoel
 *    `excused` in plaats van `missed`: geen minpunt, en je reeks wacht in plaats
 *    van te breken.
 *
 * ⚠️ **Wat de groep ziet is de aankondiging, niet je weken.** `breathers` is
 *    leesbaar voor groepsgenoten van een gekoppeld doel — dat is het punt van
 *    "vooraf aangekondigd", en het is domeinregel 7's eigen uitzondering: dit
 *    loopt via jou. De statuskolom per week is sinds migratie 0047 juist dicht.
 *    De copy zegt dat met zoveel woorden, want anders moet de gebruiker raden
 *    hoeveel hij deelt.
 *
 * ⚠️ **Sinds QS8-753 een optionele tweede stap: je groep laten weten dat je rust
 *    neemt** (besluit Quinten 19-11-2026). Standaard uit en nooit voorgeselecteerd;
 *    het bericht is een gewoon chatbericht van jou via `stuurBericht`, geen
 *    systeemtype. De volgorde en de onafhankelijkheid zitten in `pauzeMetBericht()`:
 *    eerst plannen, mislukt dat dan gaat er niets weg, en mislukt het bericht dan
 *    blijft de pauze staan met een eigen melding en een knop die alléén het bericht
 *    opnieuw verstuurt. `onKlaar()` (het herladen) volgt pas ná de berichtstap, en
 *    de berichtfout staat in de state van dit component en niet in het formulier,
 *    zodat hij een herlaad overleeft.
 */
function Adempauzes({
  doel,
  klok,
  gedeeld,
  berichtGroepen: groepen,
  userId,
  voorWeek,
  gelukt,
  onGelukt,
  onKlaar,
}: {
  readonly doel: DoelMetVoortgang;
  readonly klok: UserClock | null;
  readonly gedeeld: boolean;
  readonly berichtGroepen: readonly BerichtGroep[];
  readonly userId: string | null;
  /** De gemiste week uit het weekpasaanbod (QS8-849): het formulier staat dan open en is ingevuld. */
  readonly voorWeek: string | null;
  /** De bevestiging na het inplannen (QS8-873), of `null`. Staat in het doelscherm; zie daar. */
  readonly gelukt: string | null;
  readonly onGelukt: (bevestiging: string | null) => void;
  readonly onKlaar: () => void;
}) {
  const bericht = useAdempauzeBericht(groepen, userId);
  const [pauzes, setPauzes] = useState<readonly Adempauze[]>([]);
  // ⚠️ QS8-849: ingevuld, niet ingepland. De gebruiker ziet de week in `Afronding` en drukt zelf op inplannen
  //    (domeinregel 5). Zonder `voorWeek` blijft het het lege formulier van altijd.
  const [open, setOpen] = useState(voorWeek !== null);
  const [vanaf, setVanaf] = useState(voorWeek ?? '');
  const [tot, setTot] = useState(voorWeek ?? '');
  // ⚠️ QS8-848 en QS8-861: wat er met een al verbruikte weekpas op die week gebeurt, staat in de afronding.
  // ⚠️ Eén keer uitgerekend, vóór de vroege return (de hook moet altijd draaien), en hieronder hergebruikt.
  const periodeOfNiets = klok ? periodeUitDatums(klok, vanaf, tot) : null;
  const weekpasWeg = useWeekpasVerbruikt(doel.id, periodeOfNiets);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  useEffect(() => {
    let levend = true;

    fetchAdempauzes(doel.id)
      .then((gevonden) => {
        if (levend) setPauzes(gevonden);
      })
      .catch(() => {
        if (levend) setPauzes([]);
      });

    return () => {
      levend = false;
    };
  }, [doel.id]);

  if (!klok || periodeOfNiets === null) return null;

  // ⚠️ De afronding wordt élke render opnieuw gevraagd en niet in state
  //    bijgehouden. Twee plekken die hetzelfde weten, gaan uit de pas lopen, en
  //    dan toont het scherm een andere week dan het verstuurt.
  const periode = periodeOfNiets;
  const vandaagNu = localDateIn(klok.tz, now());

  async function plan() {
    if (!klok || !periode.ok) return;
    setBezig(true);
    setFout(null);
    onGelukt(null);

    const { start, eind } = periode.waarde;
    const uitkomst = await pauzeMetBericht(
      { plan: () => planAdempauze(doel.id, start, eind), stuur: bericht.stuur },
      // Een pauze die helemaal voorbij is, kondigt het scherm niet aan (domeinregel 7).
      { ...bericht.keuze, aan: bericht.keuze.aan && berichtMagBij(periode.waarde, vandaagNu) },
    );

    if (!uitkomst.pauze.ok) {
      setFout(uitkomst.pauze.melding);
      setBezig(false);
      return;
    }

    bericht.verwerk(uitkomst.bericht);
    onGelukt(bevestigingNaInplannen(uitkomst.pauze.waarde));
    setBezig(false);
    setOpen(false);
    setVanaf('');
    setTot('');
    setPauzes(await fetchAdempauzes(doel.id));
    onKlaar();
  }

  async function annuleer(id: string) {
    const uitkomst = await annuleerAdempauze(id);
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }
    setPauzes(await fetchAdempauzes(doel.id));
    onKlaar();
  }

  const vandaag = localDateIn(klok.tz, now());
  const berichtMag = !periode.ok || berichtMagBij(periode.waarde, vandaag);

  return (
    <Card nested>
      <Sectie symbool="adempauze" kop={t('adempauze.kop')} toelichting={t('adempauze.uitleg')} acties={open ? null : <Button symbool="pause" onPress={() => setOpen(true)}>{t('adempauze.inplannen_knop')}</Button>} />

      {/*
        ⚠️ Alleen zeggen dat de groep het ziet als er ook echt een groep is. Bij
           een ongekoppeld doel is er niemand om iets aan te kondigen, en dan is
           deze zin een waarschuwing over een risico dat niet bestaat.
      */}
      {gedeeld ? (
        <Caption>{t('adempauze.groep_ziet')}</Caption>
      ) : null}

      {pauzes.length === 0 ? null : (
        <View style={styles.pauzes}>
          {pauzes.map((p) => {
            const begonnen = p.starts_cycle <= vandaag;
            const voorbij = pauzeVoorbij(p, vandaag);

            return (
              <View key={p.id} style={styles.pauze}>
                <Body>
                  {t('adempauze.week_van', { datum: toonDatum(p.starts_cycle, opmaaktaal()) })}
                  {p.ends_cycle === p.starts_cycle
                    ? ''
                    : t('adempauze.tot_en_met', { datum: toonDatum(p.ends_cycle, opmaaktaal()) })}
                </Body>
                <Caption>
                  {voorbij
                    ? achterafIngesteld(p, klok.tz)
                      ? t('adempauze.achteraf_ingesteld')
                      : t('adempauze.voorbij')
                    : begonnen
                      ? t('adempauze.loopt')
                      : t('adempauze.ingepland')}
                </Caption>

                {/* Annuleren kan alleen zolang hij nog niet begonnen is — de RPC
                    weigert de rest, en dan is de knop tonen een belofte die de
                    database niet nakomt. */}
                {begonnen ? null : (
                  <Button symbool="close" variant="stil" onPress={() => void annuleer(p.id)}>
                    {t('adempauze.annuleren')}
                  </Button>
                )}
              </View>
            );
          })}
        </View>
      )}

      {fout === null ? null : <Caption danger>{fout}</Caption>}
      {gelukt === null ? null : <Caption accessibilityLiveRegion="polite">{gelukt}</Caption>}

      <BerichtNa bericht={bericht} groepen={groepen} />

      {open ? (
        <View style={styles.pauzeForm}>
          <Field
            label={t('adempauze.vanaf')}
            hint={t('adempauze.vanaf_hint')}
            value={vanaf}
            onChangeText={setVanaf}
            placeholder={vandaag}
            autoCapitalize="none"
            inputMode="numeric"
          />

          <Field
            label={t('adempauze.tot')}
            hint={t('adempauze.tot_hint')}
            value={tot}
            onChangeText={setTot}
            placeholder={vandaag}
            autoCapitalize="none"
            inputMode="numeric"
          />

          <Afronding
            periode={periode}
            vanaf={vanaf}
            vandaag={vandaag}
            laatstGesloten={addDays(userCycle(klok, now()).startDate, -7)}
            weekpasWeg={weekpasWeg}
          />

          {berichtMag && !bericht.heeftFout ? (
          <AdempauzeBericht
            aan={bericht.aan}
            onAan={bericht.zetAan}
            tekst={bericht.tekst}
            onTekst={bericht.zetTekst}
            groepen={groepen}
            gekozen={bericht.keuze.groupId}
            onKies={bericht.kies}
            fout={null}
            bezig={bezig}
            onOpnieuw={bericht.opnieuw}
            onSluit={bericht.sluit}
          />
          ) : null}

          <View style={styles.knoppen}>
            <Button symbool="check"
              variant="primair"
              busy={bezig}
              disabled={!periode.ok || (berichtMag && !bericht.heeftFout && bericht.wachtOpGroep)}
              accessibilityHint={
                berichtMag && !bericht.heeftFout && bericht.wachtOpGroep ? t('adempauze.bericht_kies_eerst') : undefined
              }
              onPress={() => void plan()}
            >
              {t('adempauze.inplannen')}
            </Button>
            <Button symbool="close"
              variant="stil"
              disabled={bezig}
              onPress={() => {
                setOpen(false);
                setFout(null);
                bericht.reset();
              }}
            >
              {t('adempauze.annuleren')}
            </Button>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

/**
 * Wat er na het inplannen met het bericht gebeurde, en de knop die alleen dat bericht
 * opnieuw verstuurt. `bezig` hangt nooit vast (`finally`), en `stuurLosMetRem()` weigert
 * een tweede tik zolang de eerste loopt.
 */
function useBerichtUitkomst(stuur: (groupId: string, bericht: string) => Promise<Resultaat<string>>) {
  const [bezig, setBezig] = useState(false);
  const slot = useRef(false);
  const [open, setOpen] = useState<{
    readonly groupId: string;
    readonly tekst: string;
    readonly uitkomst: BerichtUitkomst;
  } | null>(null);

  const opnieuw = () => {
    if (open === null || slot.current) return;
    setBezig(true);
    stuurLosMetRem(slot, { stuur }, open)
      .then((uitkomst) => {
        if (uitkomst !== null) setOpen({ ...open, uitkomst });
      })
      .catch(() => setOpen({ ...open, uitkomst: { mislukt: t('chat.versturen_mislukt') } }))
      .finally(() => setBezig(false));
  };

  return { open, setOpen, bezig, opnieuw, sluit: () => setOpen(null) };
}

/**
 * De berichtstap van de adempauze: wat de gebruiker koos en wat er na het plannen
 * met dat bericht gebeurde — QS8-753.
 *
 * ⚠️ **`groepId` is `''` tot de gebruiker er een aanwijst, behalve bij precies één
 *    groep** — `enigeOfGekozen()`, dezelfde regel als de hulpvraag. Bij twee of meer
 *    is er geen standaard en blijft "Inplannen" uit zolang het bericht aan staat.
 */
function useAdempauzeBericht(groepen: readonly BerichtGroep[], userId: string | null) {
  const [aan, setAan] = useState(false);
  const [tekst, setTekst] = useState('');
  const [groepId, setGroepId] = useState('');
  const gekozen = enigeOfGekozen(groepen, groepId, (g) => g.id)?.id ?? '';
  const reset = () => {
    setAan(false);
    setTekst('');
    setGroepId('');
  };
  const stuur = (groupId: string, bericht: string) =>
    userId === null
      ? Promise.resolve({ ok: false as const, melding: t('adempauze.bericht_niet_ingelogd') })
      : stuurBericht(groupId, userId, bericht);
  const { open, setOpen, bezig, opnieuw, sluit } = useBerichtUitkomst(stuur);

  return {
    aan,
    tekst,
    stuur,
    keuze: { aan, groupId: gekozen, tekst },
    // Lege tekst is "geen bericht" en heeft dus geen ontvanger nodig.
    wachtOpGroep: aan && gekozen === '' && tekst.trim() !== '',
    open,
    heeftFout: typeof open?.uitkomst === 'object',
    bezig,
    zetAan: (nieuw: boolean) => {
      setAan(nieuw);
      if (nieuw && tekst === '') setTekst(adempauzeBerichtVoorstel());
    },
    zetTekst: setTekst,
    kies: setGroepId,
    verwerk: (uitkomst: BerichtUitkomst) => {
      // Geen bericht gevraagd laat een openstaande berichtfout van een eerdere pauze staan.
      if (uitkomst !== 'niet_gevraagd') setOpen({ groupId: gekozen, tekst: tekst.trim(), uitkomst });
      reset();
    },
    reset,
    opnieuw,
    sluit,
  };
}

/** Wat er na het inplannen over het bericht te melden valt: gelukt, of mislukt mét knop. */
function BerichtNa({
  bericht,
  groepen,
}: {
  readonly bericht: ReturnType<typeof useAdempauzeBericht>;
  readonly groepen: readonly BerichtGroep[];
}) {
  const na = bericht.open?.uitkomst;

  if (na === 'verstuurd') {
    return <Caption accessibilityLiveRegion="polite">{t('adempauze.bericht_verstuurd')}</Caption>;
  }
  if (typeof na !== 'object') return null;

  return (
    <AdempauzeBericht
      aan={false}
      onAan={bericht.zetAan}
      tekst=""
      onTekst={bericht.zetTekst}
      groepen={groepen}
      gekozen=""
      onKies={bericht.kies}
      fout={t('adempauze.bericht_mislukt', { reden: na.mislukt })}
      bezig={bericht.bezig}
      onOpnieuw={bericht.opnieuw}
      onSluit={bericht.sluit}
    />
  );
}

/**
 * Wat de ingetypte datums worden — QS8-227.
 *
 * ⚠️ **Afronden zonder het te tonen is stilzwijgend iets anders doen dan
 *    gevraagd.** De rollover werkt per hele cyclus, dus een datum midden in de
 *    week wordt de week eromheen. Dat mag, maar dan moet je het kunnen zien
 *    vóórdat je op inplannen drukt en niet erna aan je puntentotaal.
 *
 * ⚠️ **Zolang het eerste veld leeg is staat hier niets.** Een foutmelding onder
 *    een veld waar je nog niet in getypt hebt, leest als een verwijt.
 */
function Afronding({
  periode,
  vanaf,
  vandaag,
  laatstGesloten,
  weekpasWeg,
}: {
  readonly periode: Resultaat<AdempauzePeriode>;
  readonly vanaf: string;
  readonly vandaag: string;
  /** De start van de laatst gesloten cyclus: verder terug weigert `plan_adempauze()` met `te_ver_terug`. */
  readonly laatstGesloten: string;
  /** Ligt er op die weken al een verbruikte weekpas, en komt hij terug? (QS8-848, QS8-861) */
  readonly weekpasWeg: WeekpasBijAdempauze;
}) {
  if (vanaf.trim() === '') return null;

  if (!periode.ok) return <Caption danger>{periode.melding}</Caption>;

  const { start, eind, weken } = periode.waarde;
  const van = toonDatum(start.startDate, opmaaktaal());

  return (
    <>
      <Caption>
        {weken === 1
          ? t('adempauze.wordt_een_week', { van })
          : t('adempauze.wordt_meer_weken', {
              weken,
              van,
              tot: toonDatum(eind.startDate, opmaaktaal()),
            })}
      </Caption>

      {/* De pauze ligt helemaal in het verleden: dan gebeurt er meer dan
          vooruit plannen, en dat hoort de gebruiker te weten voordat hij drukt. */}
      {eind.endDate < vandaag ? <Toelichting onderwerp={t('adempauze.kop')} tekst={t('adempauze.terugwerkend')} /> : null}
      {/* ⚠️ QS8-873: alleen als het ook echt geweigerd gaat worden. Onder een goed ingevulde week las hij als een
             foutmelding, terwijl uitleg en hint de grens al noemen. */}
      {start.startDate < laatstGesloten ? <Caption danger>{t('adempauze.te_ver_terug')}</Caption> : null}
      {weekpasWeg === 'terug' ? <Toelichting onderwerp={t('adempauze.kop')} tekst={t('adempauze.weekpas_komt_terug')} /> : null}
      {weekpasWeg === 'niet_terug' ? <Toelichting onderwerp={t('adempauze.kop')} tekst={t('adempauze.weekpas_komt_niet_terug')} /> : null}
    </>
  );
}

/**
 * Weggooien binnen de bedenktijd — QS8-105, migratie 0046.
 *
 * ⚠️ Staat bewust ónder archiveren en in een stille knop. Archiveren is de weg
 *    voor een doel dat je loslaat; weggooien is er alleen voor het doel dat je
 *    net verkeerd hebt aangemaakt. Zou dit even prominent staan, dan wordt het
 *    de standaardreflex om geschiedenis weg te gooien — en dat botst met
 *    domeinregel 6 (append-only: corrigeren doe je met een correctie, niet door
 *    de geschiedenis te wissen).
 *
 * ⚠️ Verdwijnt niet vanzelf als de bedenktijd voorbij is, en dat kan ook niet:
 *    `bedenktijd()` staat alleen in de database en heeft daar bewust geen kopie
 *    in TypeScript. De database weigert dan met `te_oud`, en die melding wijst
 *    naar archiveren. Zie `shared/ui/acties.ts` voor de onderbouwing.
 */
function Weggooien({ doel, onWeg }: { readonly doel: DoelMetVoortgang; readonly onWeg: () => void }) {
  const [vraagt, setVraagt] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  // Een gearchiveerd doel heeft per definitie een verleden; daar is weggooien
  // niet voor.
  if (doel.status === 'archived') return null;

  async function weg() {
    setBezig(true);
    setFout(null);

    const uitkomst = await verwijderDoel(doel.id);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    setBezig(false);
    onWeg();
  }

  if (vraagt) {
    return (
      <Bevestiging
        tekst={bevestigingen().doelVerwijderen}
        bezig={bezig}
        fout={fout}
        onBevestig={() => void weg()}
        onAnnuleer={() => {
          setVraagt(false);
          setFout(null);
        }}
      />
    );
  }

  return (
    <Button symbool="trash-can-outline" metTekst
      variant="gevaar"
      onPress={() => setVraagt(true)}
      accessibilityLabel={t('weggooien.label', { titel: doel.title ?? '' })}
    >
      {t('weggooien.knop')}
    </Button>
  );
}

const styles = StyleSheet.create({
  titelrij: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.blokGap },
  titelkolom: { flex: 1 },
  kopregel: { flexDirection: 'row', alignItems: 'center', gap: space.blokGap - 3, flexWrap: 'wrap' },
  blokken: { gap: space.blokGap + 3 },
  mijlpalen: { gap: space.blokGap - 2 },
  uitwegen: { gap: space.blokGap - 3 },
  uitweg: { gap: 2 },
  mijlpaal: { gap: 3 },
  pauzes: { gap: space.blokGap - 3 },
  pauze: { gap: 2 },
  pauzeForm: { gap: space.blokGap - 3 },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  knoppen: knoppenrij,
  knoppenRij: knoppenrij,
});
