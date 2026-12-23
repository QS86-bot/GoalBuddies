import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  fetchJob,
  haalbaarheidUit,
  mijlpalenUit,
  vraagMijlpalen,
  werkJobAf,
  type DoelToestemming,
  type VoorstelMijlpaal,
} from '@/modules/ai';
import { useProfiel, useSession } from '@/modules/auth';
import {
  ANTWOORD_MAX,
  bewaarInterview,
  fetchDoel,
  fetchInterview,
  heeftAntwoorden,
  interviewStappen,
  LEEG_INTERVIEW,
  maakMijlpaal,
  urenPerWeekUitMinuten,
  urenUitTekst,
  valkuilLabels,
  vulVoorInterview,
  type DoelMetVoortgang,
  type InterviewInvoer,
  type Interviewvulling,
  type ProfielContextVeld,
} from '@/modules/goals';
import { AiPoort } from '@/schermen/doel';
import { opmaaktaal, t, tAantal } from '@/shared/i18n';
import { toonDatum } from '@/shared/time';
import { space } from '@/shared/theme';
import {
  AsyncView,
  Body,
  Button,
  Pictogramknop,
  Caption,
  Card,
  Field,
  Screen,
  Subheading,
  Wachtbalk,
  Sectie,
  Toelichting,
  knoppenrij,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

type Voorgevuld = Interviewvulling['voorgevuld'];

/**
 * De toelichting onder een vraag, met erbij wat de app al over dit veld weet.
 *
 * ⚠️ **Eén regel en geen tweede regel eronder.** Twee hints onder één invoerveld
 *    leest als twee eisen, en dit zijn er geen: het is uitleg waar de tekst
 *    vandaan komt, en wat je eerder aangevinkt hebt.
 *
 * ⚠️ De twee sluiten elkaar niet uit — het profiel geeft context bij vraag 6 en
 *    vult vraag 4 voor, en dat zijn andere velden. Ze staan hier los van elkaar
 *    zodat een derde bron er niets aan hoeft te verbouwen.
 */
function toelichtingBij(
  stap: { readonly veld: string; readonly toelichting: string },
  voorgevuld: Voorgevuld,
  context: Readonly<Partial<Record<ProfielContextVeld, readonly string[]>>>,
): string {
  const delen = [stap.toelichting];

  const uit = voorgevuld[stap.veld];
  if (uit === 'doel') delen.push(t('coach.al_ingevuld'));
  if (uit === 'vragenlijst') delen.push(t('coach.uit_vragenlijst'));

  const eerder = context[stap.veld as ProfielContextVeld];
  if (eerder !== undefined && eerder.length > 0) {
    delen.push(t('coach.eerder_genoemd', { valkuilen: valkuilenTekst(eerder) }));
  }

  return delen.join(' ');
}

/**
 * ⚠️ `what_breaks_it` is aan de profielkant `string[]` en geen `Valkuil[]` — de
 *    allowlist is een CHECK in migratie 0143 en wordt aan de doelenkant getoetst,
 *    niet nog een derde keer in het profielschema. Een waarde zonder label mag
 *    hier dus niet als lege ruimte eindigen.
 */
function valkuilenTekst(valkuilen: readonly string[]): string {
  const labels: Readonly<Record<string, string | undefined>> = valkuilLabels();
  return valkuilen.map((valkuil) => labels[valkuil] ?? valkuil).join(' · ');
}

/**
 * De Doelcoach — QS8-37 (het interview) en QS8-38 (mijlpalen genereren).
 *
 * ⚠️ Eén scherm voor allebei, en dat is geen samenvoegen om het samenvoegen.
 *    Het interview bestaat om de generatie beter te maken; los van elkaar is het
 *    eerste een vragenlijst zonder doel en het tweede een knop zonder context.
 *
 * ⚠️ **Alles is overslaanbaar en alles overslaan moet werken** — dat is
 *    acceptatiecriterium 4 van QS8-37, en het is de reden dat er nergens een
 *    verplicht veld staat. Wie niets invult krijgt een generieker resultaat,
 *    geen blokkade.
 *
 * ⚠️ **De AI-call draait nooit synchroon** (correctheidsregel 8). Hij duurt hier
 *    ongeveer twintig seconden — gemeten op 21-08-2026, niet geschat. Het pad
 *    is: een job klaarzetten, de Edge Function hem laten afwerken, en intussen
 *    kijken tot hij klaar is.
 *
 * ⚠️ **Valt de Doelcoach uit, dan is er een weg terug.** Acceptatiecriterium 5
 *    van QS8-38: bij een fout staat er een knop naar de handmatige route en niet
 *    alleen een melding. Een doel zonder mijlpalen omdat de AI het liet afweten,
 *    is een doel dat je kwijtraakt.
 */
export default function Doelcoach() {
  useVolgTaal();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { userId } = useSession();

  const [doel, setDoel] = useState<DoelMetVoortgang | null>(null);
  const [antwoorden, setAntwoorden] = useState<InterviewInvoer>(LEEG_INTERVIEW);
  /**
   * Welke vragen al beantwoord waren op `/doel/nieuw` — QS8-205.
   *
   * ⚠️ Dit is geen versiering. Een veld dat zomaar ingevuld blijkt te zijn, leest
   *    als een fout van de app; het scherm hoort te zeggen waar die tekst vandaan
   *    komt. En het is de helft van de belofte: de vraag wordt niet opnieuw
   *    gesteld, maar hij is nog wel bij te stellen.
   */
  const [voorgevuld, setVoorgevuld] = useState<Voorgevuld>({});
  /**
   * Wat het profiel al wéét zonder het in te vullen — vandaag alleen de
   * valkuilen uit de onboarding (`PROFIELCONTEXT`).
   *
   * ⚠️ **Context en geen voorvulling, en dat onderscheid is het hele ontwerp van
   *    QS8-257.** Aan de ene kant staan aangevinkte valkuilen, aan de andere
   *    vrije tekst. Die omzetten zou betekenen dat de app een zin schrijft en
   *    hem opslaat alsof de gebruiker hem getypt heeft. Dus: tonen wat er ligt,
   *    en het veld leeg laten voor wat iemand wil toevoegen.
   */
  const [context, setContext] = useState<
    Readonly<Partial<Record<ProfielContextVeld, readonly string[]>>>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const { profiel, loading: profielLaadt } = useProfiel();
  /**
   * Is er al voorgevuld?
   *
   * ⚠️ **Eén keer, en niet één keer per keer dat het profiel binnenkomt.** De
   *    vulling leest het interview zoals het uit de database komt, dus een
   *    tweede ronde gooit weg wat de gebruiker intussen getypt heeft. Het
   *    profiel arriveert bij een diepe link ná dit scherm, dus die tweede ronde
   *    is het normale pad en niet het randgeval.
   */
  const gevuld = useRef(false);

  useEffect(() => {
    if (!id) return;
    let levend = true;

    Promise.all([fetchDoel(id), fetchInterview(id)])
      .then(([gevonden, interview]) => {
        if (!levend) return;
        setDoel(gevonden);

        // ⚠️ Ook als er nog géén interview is. Dat is juist het normale geval bij
        //    een vers doel, en precies dan staan de twee antwoorden al op
        //    `goals` en in het profiel — dat is waar QS8-205 en QS8-301 over
        //    gaan. De volgorde van de twee bronnen en het doorgeven van de
        //    tussenuitkomst zitten in de gedeelde vulling en niet hier: een
        //    naad in een effect is een naad die geen test kan bereiken.
        //
        // ⚠️ **Pas als het profiel er is**, want anders vult de eerste ronde
        //    alleen uit het doel en is de vragenlijst alsnog voor niets
        //    ingevuld. Zolang dat niet zo is blijft het scherm op laden staan —
        //    zie de `finally` hieronder — zodat er geen invoerveld verschijnt
        //    dat een tel later overschreven wordt.
        if (!profielLaadt) {
          gevuld.current = true;

          const vulling = vulVoorInterview(
            interview?.antwoorden ?? LEEG_INTERVIEW,
            gevonden,
            profiel,
            urenPerWeekUitMinuten,
          );

          setAntwoorden(vulling.antwoorden);
          setVoorgevuld(vulling.voorgevuld);
          setContext(vulling.context);
        }

        setError(null);
      })
      .catch((fout: unknown) => {
        if (levend) setError(fout);
      })
      .finally(() => {
        if (levend && gevuld.current) setLoading(false);
      });

    return () => {
      levend = false;
    };
  }, [id, profiel, profielLaadt]);

  return (
    <Screen title={t('coach.titel')} eyebrow={t('coach.eyebrow')} terug={{ naar: `/doel/${id}` }}>
      <AsyncView
        loading={loading}
        error={error}
        data={doel ?? undefined}
        isEmpty={() => false}
        onRetry={() => router.replace(`/doel/${id}`)}
        empty={{
          symbool: 'onbekend', title: t('coach.leeg_titel'),
          body: t('coach.leeg_tekst'),
        }}
      >
        {(d) => (
          <View style={styles.blokken}>
            <Card nested>
              <Subheading>{d.title}</Subheading>
              <Toelichting onderwerp={t('coach.laten_voorstellen')} tekst={t('coach.zes_vragen')} />
              <Caption>{t('coach.alleen_voor_jou')}</Caption>
            </Card>

            <Interview
              goalId={d.id}
              userId={userId}
              antwoorden={antwoorden}
              voorgevuld={voorgevuld}
              context={context}
              onWijzig={setAntwoorden}
            />

            <Genereren
              doel={d}
              antwoorden={antwoorden}
              heeftAlMijlpalen={(d.milestones_total ?? 0) > 0}
              onKlaar={() => router.replace(`/doel/${d.id}`)}
            />
          </View>
        )}
      </AsyncView>

      {/* De instelroute heeft halverwege een uitgang nodig — QS8-211. */}
      <Button symbool="arrow-right" variant="stil" block onPress={() => router.replace('/')}>
        {t('nav.naar_overzicht')}
      </Button>
    </Screen>
  );
}

/**
 * De zes vragen.
 *
 * ⚠️ Alles op één scherm en niet als wizard met zes stappen. Zes losse schermen
 *    voelen als een formulier dat je móét afmaken; één lijst die je kunt
 *    scrollen laat zien hoe kort het is, en dat is precies wat "je mag alles
 *    overslaan" geloofwaardig maakt.
 */
function Interview({
  goalId,
  userId,
  antwoorden,
  voorgevuld,
  context,
  onWijzig,
}: {
  readonly goalId: string;
  readonly userId: string | null;
  readonly antwoorden: InterviewInvoer;
  readonly voorgevuld: Voorgevuld;
  readonly context: Readonly<Partial<Record<ProfielContextVeld, readonly string[]>>>;
  readonly onWijzig: (nieuw: InterviewInvoer) => void;
}) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [bewaard, setBewaard] = useState(false);

  async function bewaar() {
    if (userId === null) return;
    setBezig(true);
    setFout(null);

    const uitkomst = await bewaarInterview(goalId, antwoorden);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      setBezig(false);
      return;
    }

    setBezig(false);
    setBewaard(true);
  }

  return (
    <Card>
      {interviewStappen().map((stap) => {
        const waarde = antwoorden[stap.veld];

        const toelichting = toelichtingBij(stap, voorgevuld, context);

        // ⚠️ Vraag 4 is een getal en de rest tekst. Dat verschil is er niet voor
        //    de vorm: de Risico-radar rékent met de uren, en een tekstveld
        //    levert "een uurtje of zes" op.
        if (stap.veld === 'hours_per_week') {
          return (
            <Field
              key={stap.veld}
              label={stap.vraag}
              hint={toelichting}
              value={waarde === null ? '' : String(waarde)}
              // ⚠️ `urenUitTekst()` en niet `replace(/[^0-9]/g, '')` — QS8-205.
              //    `available_hours_per_week` is `numeric(4,1)`, dus zes-en-een-half
              //    uur is een geldige waarde die `/doel/nieuw` accepteert. Sinds
              //    dit veld die waarde vóórvult, zou het wegstrepen van het
              //    scheidingsteken hem in vijfenzestig veranderen zodra de
              //    gebruiker het veld aanraakt.
              onChangeText={(tekst) => {
                onWijzig({ ...antwoorden, hours_per_week: urenUitTekst(tekst) });
                setBewaard(false);
              }}
              keyboardType="decimal-pad"
              placeholder="6"
            />
          );
        }

        return (
          <Field
            key={stap.veld}
            label={stap.vraag}
            hint={toelichting}
            value={typeof waarde === 'string' ? waarde : ''}
            onChangeText={(tekst) => {
              onWijzig({ ...antwoorden, [stap.veld]: tekst === '' ? null : tekst });
              setBewaard(false);
            }}
            multiline
            numberOfLines={2}
            maxLength={ANTWOORD_MAX}
          />
        );
      })}

      {fout === null ? null : <Caption danger>{fout}</Caption>}

      <View style={styles.knoppen}>
        <Button busy={bezig} disabled={userId === null} onPress={() => void bewaar()}>
          {bewaard ? t('coach.bewaard') : t('coach.bewaren')}
        </Button>
      </View>

      <Toelichting onderwerp={t('coach.bewaren')} tekst={t('coach.bewaren_niet_nodig')} />
    </Card>
  );
}

type Stand =
  | { fase: 'rust' }
  | { fase: 'bezig' }
  | { fase: 'klaar'; voorstellen: readonly VoorstelMijlpaal[]; haalbaarheid: string | null }
  | { fase: 'mislukt'; melding: string };

/**
 * Mijlpalen laten voorstellen en overnemen — QS8-38.
 *
 * ⚠️ Kijken tot de job klaar is, en niet wachten op het antwoord van de Edge
 *    Function. Die twee zijn niet hetzelfde: een verbroken verbinding tijdens de
 *    aanroep laat de job gewoon doorlopen, en dan is het antwoord er wel maar
 *    heeft dit scherm het gemist. Door de job te bevragen komt hij er alsnog.
 */
function Genereren({
  doel,
  antwoorden,
  heeftAlMijlpalen,
  onKlaar,
}: {
  readonly doel: DoelMetVoortgang;
  readonly antwoorden: InterviewInvoer;
  readonly heeftAlMijlpalen: boolean;
  readonly onKlaar: () => void;
}) {
  const [stand, setStand] = useState<Stand>({ fase: 'rust' });
  const [overnemen, setOvernemen] = useState(false);
  const [overnameFout, setOvernameFout] = useState<string | null>(null);
  /**
   * Hoe vaak er op "opnieuw" gedrukt is — QS8-40.
   *
   * ⚠️ Dit getal gaat mee de invoer in, en dat is geen sierlijkheid. De poort
   *    hasht de invoer en hergebruikt een geslaagde job met dezelfde hash binnen
   *    een dag. Zonder variatie levert "opnieuw genereren" dus letterlijk
   *    hetzelfde antwoord uit de cache — de knop lijkt dan stuk terwijl de cache
   *    precies doet wat hij moet doen.
   */
  const [ronde, setRonde] = useState(0);

  // ⚠️ In een ref zodat het opruimen van het effect hem kan stoppen. Zonder dit
  //    blijft een interval doortikken nadat het scherm weg is, en dan schrijft
  //    hij naar state die niet meer bestaat.
  const levend = useRef(true);
  useEffect(() => {
    levend.current = true;
    return () => {
      levend.current = false;
    };
  }, []);

  const kijk = useCallback(async (jobId: string) => {
    // ⚠️ Een bovengrens op het aantal rondes, geen `while (true)`. De AI-call
    //    duurt ongeveer twintig seconden; twee minuten is ruim, en zonder grens
    //    blijft dit scherm bij een vastgelopen job eeuwig ophalen — op een
    //    gratis tier is dat een rekening.
    for (let ronde = 0; ronde < 60; ronde += 1) {
      await new Promise((klaar) => setTimeout(klaar, 2000));
      if (!levend.current) return;

      const job = await fetchJob(jobId);
      if (job === null) continue;

      if (job.status === 'done') {
        const voorstellen = mijlpalenUit(job.output);
        setStand(
          voorstellen.length === 0
            ? { fase: 'mislukt', melding: t('coach.geen_mijlpalen') }
            : {
                fase: 'klaar',
                voorstellen,
                haalbaarheid: haalbaarheidUit(job.output),
              },
        );
        return;
      }

      // ⚠️ **`failed` en niet `error`.** Dit stond tot 27-08-2026 op `'error'` en
      //    die tak was onbereikbaar: de CHECK `ai_jobs_status_valid` kent
      //    `'failed'` en `doelcoach` schrijft dat ook. Een mislukte generatie
      //    liep daardoor de volle zestig rondes uit en toonde "dit duurt te
      //    lang" terwijl de échte reden in `ai_jobs.error` stond. Gevonden bij
      //    het plannen van QS8-41; de typecheck wees hem meteen aan zodra
      //    `JobStatus` uit de vier echte waarden werd opgebouwd.
      if (job.status === 'failed') {
        setStand({
          fase: 'mislukt',
          melding: job.error ?? t('coach.vastgelopen'),
        });
        return;
      }
    }

    setStand({
      fase: 'mislukt',
      melding: t('coach.te_lang'),
    });
  }, []);

  async function start(toestemming: DoelToestemming) {
    setStand({ fase: 'bezig' });

    const aanvraag = await vraagMijlpalen(doel.id, {
      doel: doel.title,
      streefdatum: doel.target_date,
      ...(ronde === 0 ? {} : { poging: ronde }),
      // ⚠️ Alleen ingevulde antwoorden. Een `null` meesturen zegt de coach
      //    niets, en het verandert wél de cachesleutel.
      ...(heeftAntwoorden(antwoorden) ? { interview: schoon(antwoorden) } : {}),
    }, toestemming);

    if (!aanvraag.ok) {
      setStand({ fase: 'mislukt', melding: aanvraag.melding });
      return;
    }

    // Een hergebruikte job is al klaar; afwerken zou hem afwijzen met
    // `job_is_done`. Meteen gaan kijken dus.
    if (!aanvraag.waarde.hergebruikt) {
      // ⚠️ **Een mislukte aanroep is geen mislukte job, en opgeven is hier de
      //    duurste fout die er is.** De kop hierboven legt uit dat een verbroken
      //    verbinding de job gewoon laat doorlopen en dat je hem daarom bevraagt
      //    — tot 28-08 zette deze tak precies die redding uit. De client brak
      //    bovendien élke call af na vijftien seconden terwijl er twintig nodig
      //    zijn (gerepareerd in `src/lib/supabase.ts`), dus dit was het normale
      //    pad en niet het randgeval.
      //
      //    Gevolg was: "Het lukte niet" op een job die op `done` staat, de
      //    gebruiker drukt op Opnieuw, en dat is een tweede Anthropic-call en
      //    een tweede plek uit zijn dagquotum voor een antwoord dat al betaald
      //    en opgeslagen is. `kijk()` onderscheidt `done` van `failed` zelf.
      await werkJobAf(aanvraag.waarde.jobId);
    }

    void kijk(aanvraag.waarde.jobId);
  }

  /**
   * ⚠️ **De uitkomst van elke mijlpaal werd hier weggegooid — QS8-350.** Mislukte
   *    er één, dan kreeg de gebruiker stil mínder mijlpalen dan de coach
   *    voorstelde, en `onKlaar()` sloot het venster alsof alles gelukt was.
   *
   * ⚠️ **Stoppen bij de eerste die faalt, en niet doorgaan.** De volgorde is de
   *    betekenis: `maakMijlpaal()` leidt `order_index` af uit wat er al staat, dus
   *    doorgaan na een gat levert een rij die niet meer bij het plan hoort. En
   *    daarom vervalt hierna ook de knop: nog een keer overnemen zou de mijlpalen
   *    die wél landden er een tweede keer bij zetten.
   */
  async function neemOver(voorstellen: readonly VoorstelMijlpaal[]) {
    setOvernemen(true);
    setOvernameFout(null);

    // ⚠️ Eén voor één en op volgorde, want `maakMijlpaal()` bepaalt zelf de
    //    volgende `order_index` uit wat er al staat. Parallel zetten zou twee
    //    mijlpalen op hetzelfde nummer kunnen zetten, en daar staat een unieke
    //    index op.
    let gelukt = 0;
    for (const voorstel of voorstellen) {
      const uitkomst = await maakMijlpaal(doel.id, {
        title: voorstel.title,
        description: voorstel.description,
        target_date: voorstel.target_date,
      });

      if (!uitkomst.ok) {
        setOvernemen(false);
        setOvernameFout(
          gelukt === 0
            ? t('coach.geen_overgenomen', { melding: uitkomst.melding })
            : tAantal('coach.deels_overgenomen', gelukt, {
                gelukt,
                totaal: voorstellen.length,
                melding: uitkomst.melding,
              }),
        );
        return;
      }

      gelukt += 1;
    }

    setOvernemen(false);
    onKlaar();
  }

  if (stand.fase === 'bezig') {
    return (
      <Card nested>
        <Wachtbalk
          stappen={[
            t('wachten.stap_lezen'),
            t('wachten.stap_bedenken'),
            t('wachten.stap_nalopen'),
          ]}
          uitweg={
            <>
              {/*
                ⚠️ **Weggaan laat de job doorlopen, en dat is niet toevallig.**
                   `levend.current` zet alleen dit scherm stil; de Edge Function
                   werkt hem af en het antwoord landt in `ai_jobs`. De poort hasht
                   de invoer en hergebruikt een geslaagde job met dezelfde hash
                   binnen een dag, dus opnieuw op genereren drukken levert het
                   antwoord op zonder een tweede Anthropic-call en zonder een
                   tweede plek uit het dagquotum. Dat staat in de copy, want
                   anders durft niemand weg te gaan.
              */}
              <Button variant="stil" block onPress={onKlaar}>
                {t('wachten.liever_zelf')}
              </Button>
              <Toelichting onderwerp={t('wachten.liever_zelf')} tekst={t('wachten.liever_zelf_uitleg')} />
            </>
          }
        />
      </Card>
    );
  }

  if (stand.fase === 'mislukt') {
    return (
      <Card nested>
        <Subheading>{t('coach.lukte_niet')}</Subheading>
        <Body muted>{stand.melding}</Body>

        {/*
          ⚠️ Acceptatiecriterium 5 van QS8-38: een nette terugval naar handmatig.
             Niet alleen een foutmelding — een doel zonder mijlpalen omdat de AI
             het liet afweten, is een doel dat je kwijtraakt.
        */}
        <View style={styles.knoppen}>
          <Button variant="primair" onPress={onKlaar}>
            {t('coach.zelf_toevoegen')}
          </Button>
          <Pictogramknop glyph="refresh" accessibilityLabel={t('coach.opnieuw')} onPress={() => setStand({ fase: 'rust' })} />
        </View>
      </Card>
    );
  }

  if (stand.fase === 'klaar') {
    return (
      <Card nested>
        <Subheading>{tAantal('coach.n_voorgesteld', stand.voorstellen.length)}</Subheading>

        {/*
          ⚠️ De tegenspraak staat bóven de voorstellen en niet eronder — laatste
             acceptatiecriterium van QS8-38. Een coach die alles haalbaar noemt
             is geen coach, en een waarschuwing onder twaalf mijlpalen leest
             niemand meer. De uitwegen die hier genoemd worden (datum verzetten,
             doel kleiner maken) staan op het doelscherm; dit blok zegt alleen
             dát er iets niet past.
        */}
        {stand.haalbaarheid === null ? null : (
          <Card>
            <Subheading>{t('coach.bedenking')}</Subheading>
            <Body muted>{stand.haalbaarheid}</Body>
            <Toelichting onderwerp={t('coach.bedenking')} tekst={t('coach.bedenking_uitleg')} />
          </Card>
        )}

        <Toelichting onderwerp={t('coach.laten_voorstellen')} tekst={t('coach.neem_over')} />

        <View style={styles.voorstellen}>
          {stand.voorstellen.map((voorstel, i) => (
            <View key={`${voorstel.title}-${i}`} style={styles.voorstel}>
              <Body>{voorstel.title}</Body>
              {voorstel.target_date === null ? null : (
                <Caption>{t('algemeen.streefdatum', { datum: toonDatum(voorstel.target_date, opmaaktaal()) })}</Caption>
              )}
            </View>
          ))}
        </View>

        {overnameFout === null ? null : <Caption danger>{overnameFout}</Caption>}

        <View style={styles.knoppen}>
          <Button
            variant="primair"
            busy={overnemen}
            disabled={overnameFout !== null}
            onPress={() => void neemOver(stand.voorstellen)}
          >
            {tAantal('coach.alle_overnemen', stand.voorstellen.length)}
          </Button>
          {/*
            QS8-40. Telt mee in het quotum — dat kan niet anders, want het gaat
            langs dezelfde poort.
          */}
          <Button symbool="refresh"
            variant="stil"
            disabled={overnemen}
            onPress={() => {
              // Terug naar de poort: elke aanvraag vraagt het opnieuw (QS8-974).
              setRonde(ronde + 1);
              setStand({ fase: 'rust' });
            }}
          >
            {t('coach.opnieuw')}
          </Button>
          <Button variant="stil" disabled={overnemen} onPress={onKlaar}>
            {t('coach.toch_niet')}
          </Button>
        </View>

        {/*
          ⚠️ QS8-40 vraagt een waarschuwing vóór het overschrijven van handmatige
             bewerkingen. Overnemen overschrijft niets — `maakMijlpaal()` zet ze
             eronder — dus het eerlijke bericht is niet "je raakt iets kwijt"
             maar "je krijgt er meer dan je denkt". Dat is de fout die iemand
             hier echt maakt.
        */}
        {heeftAlMijlpalen ? (
          <Caption danger>{t('coach.al_mijlpalen')}</Caption>
        ) : null}

        <Toelichting onderwerp={t('coach.laten_voorstellen')} tekst={t('coach.poging_telt')} />
      </Card>
    );
  }

  return (
    <Card nested>
      <Sectie kop={t('coach.laten_voorstellen')} toelichting={t('coach.wat_hij_doet')}>
        <Toelichting onderwerp={t('coach.laten_voorstellen')} tekst={t('coach.tien_per_dag')} />

        <AiPoort
          doel={doel}
          knop={t('coach.genereer')}
          uitleg={t('aipoort.coach')}
          onStart={(toestemming) => void start(toestemming)}
          onZelf={onKlaar}
        />
      </Sectie>
    </Card>
  );
}

/** Alleen de ingevulde antwoorden, met Nederlandse sleutels voor de prompt. */
function schoon(antwoorden: InterviewInvoer): Record<string, unknown> {
  const uit: Record<string, unknown> = {};

  if (antwoorden.measurable !== null) uit.waaraan_zie_je_dat_het_gelukt_is = antwoorden.measurable;
  if (antwoorden.identity !== null) uit.wie_word_je = antwoorden.identity;
  if (antwoorden.deadline_reason !== null) uit.waarom_die_datum = antwoorden.deadline_reason;
  if (antwoorden.hours_per_week !== null) uit.uren_per_week = antwoorden.hours_per_week;
  if (antwoorden.already_done !== null) uit.al_gedaan = antwoorden.already_done;
  if (antwoorden.stuck_before !== null) uit.eerder_vastgelopen = antwoorden.stuck_before;

  return uit;
}

const styles = StyleSheet.create({
  blokken: { gap: space.blokGap + 3 },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  knoppen: knoppenrij,
  voorstellen: { gap: space.blokGap - 4 },
  voorstel: { gap: 2 },
});
