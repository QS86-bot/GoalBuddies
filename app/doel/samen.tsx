import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { z } from 'zod';

import { clientEnv } from '@/lib/env';
import { useProfiel } from '@/modules/auth';
import {
  beginfase,
  deelbaarBericht,
  fetchGroep,
  fetchGroepenVanDoel,
  fetchMijnGroepen,
  koppelbareGroepen,
  fetchBuddyzoekAlternatieven,
  fetchBuddyzoekopdrachtenOver,
  fetchBuddyzoekStand,
  groepsKaartVan,
  isVerlopen,
  kiesAlternatieven,
  koppelDoelAanGroep,
  stopBuddyZoeken,
  verloopdatumTekst,
  vraagLidmaatschapAan,
  zichtbaarheidLabels,
  zoekBuddies,
  type Buddyzoekstand,
  type DoelGroep,
  type OntdekteGroep,
} from '@/modules/buddies';
import { categorieLabels, fetchDoel } from '@/modules/goals';
import { type Categorie } from '@/shared/categorieen';
import { Koppelactie, useDeelstand, type Deelstandbron, type Deelstandlading } from '@/schermen/doel/DeelBevestiging';
import { GevoeligheidsVraag } from '@/schermen/doel/GevoeligheidsVraag';
import { opmaaktaal, t, tAantal } from '@/shared/i18n';
import { localDateIn, now, type TimeZone } from '@/shared/time';
import {
  AsyncView,
  Bevestiging,
  Body,
  Button,
  Caption,
  Card,
  Deelknop,
  EmptyState,
  Knoppenrij,
  OntdekGroepKaart,
  Screen,
  Subheading,
  useAsync,
  Sectie,
  Toelichting,
} from '@/shared/ui';
import { useVolgTaal } from '@/shared/i18n/react';

/**
 * Wie gaat dit met je meemaken — QS8-229.
 *
 * ⚠️ **Dit is het moment waarop de app van een to-dolijst een accountability-app
 *    wordt.** Tot dit scherm bestond kwam je in de hele doelroute geen enkele
 *    buddy tegen: uitnodigen kon alleen vanuit een groep die al bestond, en die
 *    maak je alleen als je zelf op `/groep/nieuw` terechtkomt. Wie een doel
 *    aanmaakte en verder niets deed, had een app zonder de helft van het product.
 *
 * ⚠️⚠️ **Overslaan is een echte uitweg en geen beleefdheidsknop.** De app moet
 *    zonder buddy werkbaar blijven, en daarom staat die knop **buiten de
 *    `AsyncView`**: juist in de foutstand — je groepen laden niet — is hij het
 *    makkelijkst kwijt, en dan is de gebruiker opgesloten op het scherm dat hij
 *    niet eens nodig had. Wie overslaat verliest niets: `GedeeldMet` op
 *    `app/doel/[id].tsx` biedt dezelfde koppeling elk moment daarna opnieuw aan.
 *
 * ⚠️ **Er komt hier bewust géén zoekveld op naam.** Een doorzoekbare
 *    gebruikersindex is een oppervlak dat met één API-verzoek buiten de UI om uit
 *    te lezen is — precies de vraag die domeinregel 7 bij elk nieuw oppervlak
 *    stelt. `profiles` geeft na migratie 0089 alleen `id`, `display_name` en
 *    `avatar_url` vrij; dat is een stand van zaken en geen omissie. De
 *    uitnodigingslink lost hetzelfde op zonder dat oppervlak: hij deelt niets tot
 *    de eigenaar hem verstuurt, en hij is in te trekken. Wil je dat mensen elkaar
 *    kunnen vínden, dan hoort dat bij het ontdekken van groepen met onbekenden
 *    (QS8-230), mét de maatregelen die daar al beschreven staan.
 *
 * ⚠️ **De zin over wat je deelt staat per groep en niet boven de lijst**, en dat
 *    is dezelfde regel als in `GedeeldMet`. Koppelen aan een **open** groep deelt
 *    sinds migratie 0077 élke weekdoelrij, ook de gemiste; aan een beschermde
 *    niet. Eén zin boven een lijst met allebei erin is voor de helft onwaar, en
 *    dat is precies hoe besluit A41 verwatert. De teksten zijn letterlijk die van
 *    het doelscherm — dezelfde belofte hoort niet in twee bewoordingen te bestaan.
 */
export default function Samen() {
  useVolgTaal();
  // ⚠️⚠️ **Bij elke terugkeer naar dit scherm opnieuw, en met een verse mount** (QS8-844).
  //    De wortel is één `Stack`. "Nieuwe groep maken" doet `push('/groep/nieuw')`, en dat
  //    scherm keert terug met `replace('/doel/samen?…')`. Dan staan er twee Samens op de
  //    stapel, en de oude blijft gemount met wat hij bij het openen laadde. 📏 Gemeten in
  //    Chromium met expo-router 57.0.13 (06-12-2026): browser-terug toonde de oude instantie
  //    met "Je hebt nog geen groep", terwijl de groep er al was. Wie dat ziet, maakt een
  //    tweede groep.
  //
  //    ⚠️ Een `key` en geen `herlaad()`: `useAsync` houdt bij herladen de oude data vast,
  //    en dan staat de verouderde lege staat er even tóch. Met een nieuwe mount begint de
  //    lading bij `undefined` en zie je de spinner. De eerste focus telt niet; die valt
  //    samen met de mount.
  //
  //    ⚠️ Elke terugkeer en niet alleen na de knop: `/groep/nieuw` is vanaf drie plekken te
  //    bereiken (de lege staat, `KiesGroep` en de stand "verlopen"), en een vlag per knop
  //    mist de volgende knop die erbij komt. Het kost twee lichte lezingen per terugkeer.
  const eerste = useRef(true);
  const [bezoek, setBezoek] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (eerste.current) {
        eerste.current = false;
        return;
      }
      setBezoek((n) => n + 1);
    }, []),
  );

  return <SamenScherm key={bezoek} />;
}

/** Wat het scherm over dit doel leest: de groepen (en of het doel bestaat) en de deelstand. */
function useSamenLading(doelId: string) {
  const { data, loading, error, herlaad } = useAsync(
    doelId === '' ? null : () => laad(doelId),
    [doelId],
  );

  // Eén keer gelezen voor de groepen én de buddyzoek-kaart: allebei hangen ze aan hetzelfde antwoord (QS8-977).
  const lading = useDeelstand(doelId, herlaad);

  return { data, loading, error, herlaad, lading };
}

function SamenScherm() {
  const { doel, groep: gevraagd } = useLocalSearchParams<{ doel?: string; groep?: string }>();
  const router = useRouter();

  const doelId = doel ?? '';
  const { data, loading, error, herlaad, lading } = useSamenLading(doelId);

  // ⚠️ `replace` en geen `push`: terugtikken naar het scherm dat net een doel
  //    heeft aangemaakt, levert bij een tweede druk een tweede doel op.
  const klaar = () => router.replace('/');
  // ⚠️ Eén pad voor beide knoppen (de lege staat en `KiesGroep`), zodat ze niet uit
  //    de pas lopen. Het doel gaat mee: `/groep/nieuw` keert dan hierheen terug.
  const nieuweGroep = () => router.push(`/groep/nieuw?doel=${encodeURIComponent(doelId)}`);

  // ⚠️ Een `Set` die bij elke render nieuw is, start de `useAsync` eronder
  //    elke render opnieuw. Vast zolang de geladen groepen dezelfde zijn.
  const mijneGroepen = useMemo(() => new Set((data?.mijne ?? []).map((g) => g.id)), [data]);

  if (doelId === '' || data?.doelBestaat === false) return <ZonderDoel />;

  // ⚠️ QS8-1055: de twee kaarten hieronder wachten op de eerste lading, anders staan ze even onder een
  //    doel dat niet bestaat. Na een mislukte lading staan ze er wel, zoals voorheen.
  const eersteLading = loading && data === undefined;

  return (
    <Screen title={t('samen.titel')} eyebrow={t('samen.eyebrow')} terug={{ naar: '/' }}>
      {!eersteLading && lading.stand?.antwoord === null ? (
        <GevoeligheidsVraag goalId={doelId} onGewijzigd={lading.herlaad} />
      ) : null}

      <AsyncView
        loading={loading}
        error={error}
        onRetry={herlaad}
        data={data}
        // ⚠️ QS8-838: de lege staat zegt "Maak er een aan", dus hij draagt de knop
        //    zelf. `KiesGroep` heeft hem ook, maar rendert pas als er al een groep
        //    is, en wie hier leeg uitkomt is precies wie er nog geen heeft.
        empty={{
          symbool: 'mensen', title: t('samen.leeg_titel'),
          body: t('samen.leeg_tekst'),
          action: { symbool: 'plus', label: t('samen.nieuwe_groep'), onPress: nieuweGroep },
        }}
        isEmpty={(d) => d.mijne.length === 0 && d.gekoppeld.length === 0}
      >
        {(geladen) => (
          <Inhoud
            doelId={doelId}
            geladen={geladen}
            lading={lading}
            gevraagd={gevraagd ?? null}
            onKlaar={klaar}
            onNieuweGroep={nieuweGroep}
          />
        )}
      </AsyncView>

      {/*
        ⚠️⚠️ **Ook buiten de `AsyncView`, sinds QS8-643.** Hij stond in `Inhoud`,
           en die rendert alleen als je al een groep hebt of dit doel gekoppeld
           is: een lege `AsyncView` toont alleen zijn lege staat. Wie nieuw is en
           nog geen groep heeft — precies wie onbekenden zoekt — zag deze kaart
           dus nooit. Elk onderdeel klopte, de keten liep niet (regel 18, vraag 5).
      */}
      {eersteLading ? null : <Buddyzoek doelId={doelId} mijneGroepen={mijneGroepen} lading={lading} />}

      {/*
        ⚠️ Buiten de `AsyncView`, en dat is de belofte en geen opmaak. Zie de kop:
           overslaan moet er óók zijn als het laden mislukt of als je nog geen
           enkele groep hebt.
      */}
      <Button variant="stil" block onPress={klaar}>
        {t('samen.overslaan')}
      </Button>
    </Screen>
  );
}

/**
 * Geen doel om te delen: zonder `?doel=`, of met een doel dat niet (meer) bestaat — QS8-1055.
 *
 * ⚠️ Vóór dit scherm bleef het zonder parameter eeuwig laden (`useAsync(null)` blijft op "laden"), en
 *    bij een onbekend doel bood het de groepen aan met een koppelknop die nooit kan slagen.
 */
function ZonderDoel() {
  const router = useRouter();

  return (
    <Screen title={t('samen.titel')} terug={{ naar: '/' }}>
      <EmptyState
        symbool="onbekend"
        title={t('samen.geen_doel_titel')}
        body={t('samen.geen_doel_tekst')}
        action={{ symbool: 'arrow-right', label: t('samen.naar_doelen'), onPress: () => router.replace('/doelen') }}
      />
    </Screen>
  );
}

/**
 * ⚠️ Het type komt van `fetchMijnGroepen()` zelf en is hier niet overgetypt. Die
 *    functie cast haar negen kolommen naar de volledige rij, en een eigen,
 *    smaller type ernaast zou dat verschil verbergen in plaats van het te dragen.
 */
interface Geladen {
  /** `false` als er geen doel met dit id te lezen is; dan toont het scherm {@link ZonderDoel}. */
  readonly doelBestaat: boolean;
  readonly mijne: Awaited<ReturnType<typeof fetchMijnGroepen>>;
  readonly gekoppeld: readonly DoelGroep[];
}

async function laad(goalId: string): Promise<Geladen> {
  // ⚠️ `?doel=abc` is geen doel en geen storing: Postgres zou er 22P02 op geven, en dan staat er
  //    "probeer het opnieuw" bij iets dat nooit lukt.
  if (!z.guid().safeParse(goalId).success) return { doelBestaat: false, mijne: [], gekoppeld: [] };

  const [doel, mijne, gekoppeld] = await Promise.all([
    fetchDoel(goalId),
    fetchMijnGroepen(),
    fetchGroepenVanDoel(goalId),
  ]);

  return { doelBestaat: doel !== null, mijne, gekoppeld };
}

/**
 * Kiezen of gedeeld — en die keuze komt uit de koppelingen, niet uit de URL.
 *
 * ⚠️ Zie `beginfase()`: `?groep=` zegt alleen wat er geprobéérd is. Een scherm
 *    dat die parameter gelooft, meldt "gedeeld" over een koppeling die er niet
 *    is zodra het koppelen halverwege misging.
 */
function Inhoud({
  doelId,
  geladen,
  lading,
  gevraagd,
  onKlaar,
  onNieuweGroep,
}: {
  readonly doelId: string;
  readonly geladen: Geladen;
  readonly lading: Deelstandbron;
  readonly gevraagd: string | null;
  readonly onKlaar: () => void;
  readonly onNieuweGroep: () => void;
}) {
  const [zojuist, setZojuist] = useState<string | null>(null);
  const stand = beginfase(geladen.gekoppeld, zojuist ?? gevraagd);

  // ⚠️ De buddyzoek-kaart staat sinds QS8-643 in `Samen()`, buiten de
  //    `AsyncView`: zie daar. Hij hoort bij het dóel en niet bij de vraag of er
  //    al ergens gekoppeld is.
  return (
    <>
      {stand.fase === 'gedeeld' ? (
        <Gedeeld groupId={stand.groupId} onKlaar={onKlaar} />
      ) : (
        <KiesGroep
          doelId={doelId}
          geladen={geladen}
          lading={lading}
          onGekoppeld={setZojuist}
          onNieuweGroep={onNieuweGroep}
        />
      )}
    </>
  );
}

/**
 * De groepen die dit doel nog kunnen krijgen.
 *
 * ⚠️ **Drie lege uitkomsten en alle drie een eigen zin** — dezelfde regel als in
 *    `GedeeldMet`. "Je hebt nog geen groep" en "al je groepen hebben dit doel
 *    al" zien er zonder tekst identiek uit (lege ruimte), terwijl het
 *    tegenovergestelde antwoorden zijn op de vraag waarom je hier niets kunt.
 */
function KiesGroep({
  doelId,
  geladen,
  lading,
  onGekoppeld,
  onNieuweGroep,
}: {
  readonly doelId: string;
  readonly geladen: Geladen;
  readonly lading: Deelstandbron;
  readonly onGekoppeld: (groupId: string) => void;
  readonly onNieuweGroep: () => void;
}) {
  const [bezig, setBezig] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);

  const koppelbaar = koppelbareGroepen(geladen.mijne, geladen.gekoppeld);

  async function koppel(groupId: string) {
    setBezig(groupId);
    setFout(null);

    const uitkomst = await koppelDoelAanGroep(doelId, groupId);
    setBezig(null);

    // ⚠️ Bij een mislukking blijven we in deze stand. Doorstappen naar "gedeeld"
    //    zonder bevestigde koppeling is succes melden dat er niet is.
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }

    onGekoppeld(groupId);
  }

  return (
    <>
      <Card>
        <Toelichting onderwerp={t('samen.titel')} tekst={t('samen.uitleg')} />
      </Card>

      <Koppellijst
        heeftGroepen={geladen.mijne.length > 0}
        koppelbaar={koppelbaar}
        bezig={bezig}
        onKoppel={(groupId) => void koppel(groupId)}
        deel={{ goalId: doelId, ...lading, onGedeeld: onGekoppeld }}
      />

      {fout === null ? null : <Caption danger>{fout}</Caption>}

      {/*
        ⚠️ Naar het bestaande aanmaakformulier met het doel erbij, en niet naar
           een tweede formulier hier. Naam, huddledag en zichtbaarheid zijn geen
           invulvelden maar drie beslissingen met uitleg eronder (A41); die twee
           keer onderhouden is precies hoe de ene kopie stiller wordt dan de
           andere.
      */}
      <Button symbool="plus" variant="secundair" block onPress={onNieuweGroep}>
        {t('samen.nieuwe_groep')}
      </Button>
    </>
  );
}

/**
 * Gekoppeld — en dan meteen de link, want dát is de handeling die telt.
 *
 * ⚠️ **Eén groep ophalen en niet de lijst.** De uitnodigingscode zit niet in
 *    `fetchMijnGroepen()`; zie `deelbareUitnodiging()` voor waarom het type daar
 *    liegt. Hem per rij in de kieslijst alvast ophalen zou een N+1 zijn op het
 *    scherm waar de meeste gebruikers precies één keer komen.
 *
 * ⚠️ **Geen link is een eigen uitkomst en geen lege knop.** Is de uitnodiging
 *    ingetrokken, dan is het doel wél gekoppeld maar valt er niets te delen. Een
 *    Deelknop die een dode link uitdeelt, stuurt de gebruiker naar iemand toe.
 */
function Gedeeld({ groupId, onKlaar }: { readonly groupId: string; readonly onKlaar: () => void }) {
  const { data: groep, loading, error, herlaad } = useAsync(() => fetchGroep(groupId), [groupId]);
  const { profiel } = useProfiel();

  return (
    <>
      <AsyncView
        loading={loading}
        error={error}
        onRetry={herlaad}
        data={groep ?? undefined}
        empty={{ symbool: 'onbekend', title: t('samen.groep_weg_titel'), body: t('samen.groep_weg_tekst') }}
        isEmpty={() => false}
      >
        {(g) => <Uitnodiging naam={g.name} bericht={deelbaarBericht(g, clientEnv().appUrl, profiel?.display_name)} />}
      </AsyncView>

      <Button variant="stil" block onPress={onKlaar}>
        {t('samen.klaar')}
      </Button>
    </>
  );
}

function Uitnodiging({
  naam,
  bericht,
}: {
  readonly naam: string;
  readonly bericht: { readonly tekst: string; readonly onderwerp: string } | null;
}) {
  return (
    <Card>
      <Subheading>{t('samen.gekoppeld', { naam })}</Subheading>
      <Body muted>{t('samen.gekoppeld_tekst')}</Body>

      {bericht === null ? (
        <Caption>{t('samen.link_gesloten')}</Caption>
      ) : (
        <Deelknop
          label={t('samen.deel')}
          titel={bericht.onderwerp}
          tekst={bericht.tekst}
        />
      )}
    </Card>
  );
}

/** Wat `Koppelactie` per groep nodig heeft, plus wat er gebeurt als het delen gelukt is. */
interface Deelactie extends Deelstandlading {
  readonly goalId: string;
  readonly onVerouderd: () => void;
  readonly onGedeeld: (groupId: string) => void;
}

/**
 * Eén groep met de zin erbij die zegt wat koppelen deelt.
 *
 * ⚠️ **Apart, en niet alleen om regel 15.** De zin en de knop horen bij elkaar:
 *    wie de knop ergens anders hergebruikt, neemt de zin mee. Dat is precies de
 *    scheiding die A41 nodig heeft — een koppelknop zonder zin is de stillere
 *    belofte waar `deling.ts` voor waarschuwt.
 */
function KoppelKaart({
  groep,
  bezig,
  onKoppel,
  deel: { onGedeeld, ...deel },
}: {
  readonly deel: Deelactie;
  readonly groep: DoelGroep;
  readonly bezig: string | null;
  readonly onKoppel: () => void;
}) {
  return (
    <Card nested>
      <Subheading>{groep.name}</Subheading>
      <Caption>{zichtbaarheidLabels()[groep.zichtbaarheid]}</Caption>
      <Body muted>
        {groep.zichtbaarheid === 'open'
          ? t('deling.uitleg_open')
          : t('deling.uitleg_beschermd')}
      </Body>
      <Koppelactie {...deel} groep={groep} onKlaar={() => onGedeeld(groep.group_id)} vraagElders>
        <Button symbool="share-variant-outline" metTekst
          busy={bezig === groep.group_id}
          disabled={bezig !== null && bezig !== groep.group_id}
          onPress={onKoppel}
        >
          {t('deling.koppel', { naam: groep.name })}
        </Button>
      </Koppelactie>
    </Card>
  );
}

/**
 * De drie uitkomsten van "welke groepen kan dit doel nog krijgen".
 *
 * ⚠️ **Alle drie een eigen zin** — dezelfde regel als in `GedeeldMet`. "Je hebt
 *    nog geen groep" en "al je groepen hebben dit doel al" zien er zonder tekst
 *    identiek uit, namelijk als lege ruimte, terwijl het tegenovergestelde
 *    antwoorden zijn op de vraag waarom je hier niets kunt.
 */
function Koppellijst({
  heeftGroepen,
  koppelbaar,
  bezig,
  onKoppel,
  deel,
}: {
  readonly deel: Deelactie;
  readonly heeftGroepen: boolean;
  readonly koppelbaar: readonly DoelGroep[];
  readonly bezig: string | null;
  readonly onKoppel: (groupId: string) => void;
}) {
  if (!heeftGroepen) return <Body muted>{t('deling.geen_groepen')}</Body>;
  if (koppelbaar.length === 0) return <Body muted>{t('deling.overal')}</Body>;

  return (
    <>
      {koppelbaar.map((groep) => (
        <KoppelKaart
          key={groep.group_id}
          groep={groep}
          bezig={bezig}
          onKoppel={() => onKoppel(groep.group_id)}
          deel={deel}
        />
      ))}
    </>
  );
}

/**
 * Buddy's zoeken bij onbekenden — QS8-233, migraties 0299 en 0300.
 *
 * ⚠️⚠️ **De bevestiging is hier geen drempel maar een mededeling, en dat is de
 *    reden dat dit blok bestaat.** Koppelen zet de beoordeelbaarheidsgrendel om
 *    (`docs/decisions/2026-08-23-de-grendel-op-het-minpunt.md`): de week die nu
 *    loopt gaat meetellen en kan een punt kosten. Dat is wat een gebruiker als
 *    consequentie beloofd is, en hij hoort het vóór de knop te lezen — niet op
 *    zijn dashboard te ontdekken.
 *
 * ⚠️ **Geen optimistic update.** `zoekBuddies()` gaat langs een RPC die op acht
 *    gronden kan weigeren; doorstappen naar "we zoeken" zonder bevestigde rij is
 *    succes melden dat er niet is. Dezelfde regel als bij `koppel()` hierboven.
 *
 * ⚠️ **Zonder profiel tonen we niets.** `p_vandaag` hoort in de tijdzone van
 *    déze gebruiker (domeinregel 2); een peildatum uit de serverklok zet iemand
 *    aan de rand van de dag in de verkeerde periodeband.
 */
function Buddyzoek({
  doelId,
  mijneGroepen,
  lading,
}: {
  readonly lading: Deelstandlading;
  readonly doelId: string;
  readonly mijneGroepen: ReadonlySet<string>;
}) {
  const { profiel } = useProfiel();
  const vandaag = profiel ? localDateIn(profiel.tz, now()) : null;

  const { data, loading, error, herlaad } = useAsync(
    vandaag === null ? null : () => fetchBuddyzoekStand(doelId, vandaag),
    [doelId, vandaag],
  );

  if (profiel === null) return null;

  // ⚠️ De knop staat **buiten** de `AsyncView`, en dat is dezelfde belofte als
  //    bij de overslaan-knop hierboven: juist in de foutstand — de stand laadt
  //    niet — is hij het makkelijkst kwijt, en dan kan de gebruiker niets meer.
  //    De database blijft de rem; een tweede aanmelding geeft `already_queued`.
  const verlopen = data !== undefined && data !== null && isVerlopen(data);
  const slot = buddyzoekslot(lading);
  const zoektNu = !verlopen && (data?.status === 'wachtend' || data?.status === 'gekoppeld');

  return (
    <Card>
      <Sectie kop={t('buddyzoek.titel')}>
        <AsyncView
          loading={loading}
          error={error}
          onRetry={herlaad}
          data={data}
          isEmpty={(stand) => stand === null}
          empty={{ symbool: 'mensen', title: t('buddyzoek.leeg'), body: t('buddyzoek.uitleg') }}
        >
          {(stand) =>
            stand === null ? null : (
              <Gevonden
                stand={stand}
                doelId={doelId}
                tz={profiel.tz}
                mijneGroepen={mijneGroepen}
                slot={slot}
                onWijziging={herlaad}
              />
            )
          }
        </AsyncView>

        {zoektNu ? null : slot !== null ? <Body>{slot}</Body> : <Aanmelden doelId={doelId} opnieuw={verlopen} onAangemeld={herlaad} />}
      </Sectie>
    </Card>
  );
}

/**
 * Waarom dit doel nu niet mee kan doen aan het zoeken, of `null` als er niets in de weg zit.
 *
 * ⚠️ De matcher slaat een gevoelig en een onbeantwoord doel over (0368). Zonder deze zin staat er "we zoeken" over een
 *    zoekopdracht die nooit iets kan opleveren (besluit Quinten, 22-12-2026).
 */
function buddyzoekslot({ stand }: Deelstandlading): string | null {
  if (stand === undefined || stand.antwoord === 'nee' || stand.antwoord === 'liever_niet') return null;
  return stand.antwoord === 'ja' ? t('buddyzoek.gevoelig') : t('buddyzoek.eerst_beantwoorden');
}

/**
 * Wat je leest zodra je in de rij staat of gekoppeld bent.
 *
 * ⚠️ `nogNodig` komt afgekapt op 0/1/2 uit de database én uit de datalaag, en
 *    dat is een grendel en geen afronding: een exacte telling van je bak is met
 *    één API-verzoek te herhalen terwijl je je categorie varieert, en dan is het
 *    een populatiemeter op de gebruikersbasis.
 */
function Gevonden({
  stand,
  doelId,
  tz,
  mijneGroepen,
  slot,
  onWijziging,
}: {
  readonly slot: string | null;
  readonly stand: Buddyzoekstand;
  readonly doelId: string;
  readonly tz: TimeZone;
  readonly mijneGroepen: ReadonlySet<string>;
  readonly onWijziging: () => void;
}) {
  const router = useRouter();
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function stop() {
    setBezig(true);
    setFout(null);
    const uitkomst = await stopBuddyZoeken(doelId);
    setBezig(false);

    // ⚠️ Bij een mislukking blijven we in deze stand. Doorstappen zonder
    //    bevestigde wijziging is succes melden dat er niet is.
    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }
    onWijziging();
  }

  // ⚠️ **De keten loopt door tot een knop** — onwrikbare regel 18, vraag 5.
  //    "Je hebt buddy's" zonder weg ernaartoe is precies de vorm waarin QS8-43
  //    en QS8-44 op Done stonden terwijl er geen scherm was.
  // ⚠️ Vóór `gekoppeld` en `wachtend`: `isVerlopen()` kijkt bij elke weergave
  //    ook naar de klok, zodat een stand van vóór het verlopen niet "we zoeken"
  //    zegt over een zoekopdracht die al voorbij is. Geen timer: een scherm dat
  //    open blijft zonder opnieuw te renderen, ziet het bij de volgende weergave.
  if (isVerlopen(stand)) {
    return <Verlopen stand={stand} doelId={doelId} tz={tz} mijneGroepen={mijneGroepen} />;
  }

  if (stand.status === 'gekoppeld') {
    return (
      <>
        <Body>{t('buddyzoek.gekoppeld')}</Body>
        {stand.groupId === null ? null : (
          <Button symbool="arrow-right" block onPress={() => router.push(`/groep/${stand.groupId ?? ''}`)}>
            {t('buddyzoek.naar_groep')}
          </Button>
        )}
      </>
    );
  }

  return (
    <>
      {slot === null ? (
        <>
          <Body>{t('buddyzoek.wachtend')}</Body>
          <Body>{nogNodigTekst(stand.nogNodig)}</Body>
          <Caption>{t('buddyzoek.zoeken_tot', { datum: verloopdatumTekst(stand, tz, opmaaktaal()) })}</Caption>
        </>
      ) : (
        <Body>{slot}</Body>
      )}
      {fout === null ? null : <Caption>{fout}</Caption>}
      <Button variant="stil" block busy={bezig} onPress={() => void stop()}>
        {t('buddyzoek.stop_knop')}
      </Button>
    </>
  );
}

/**
 * De knop en de bevestiging ervoor.
 *
 * ⚠️⚠️ **De bevestiging is hier geen drempel maar een mededeling.** Koppelen zet
 *    de beoordeelbaarheidsgrendel om
 *    (`docs/decisions/2026-08-23-de-grendel-op-het-minpunt.md`): de week die nu
 *    loopt gaat meetellen en kan een punt kosten. Dat is wat een gebruiker als
 *    consequentie beloofd is, en hij hoort het vóór de knop te lezen — niet op
 *    zijn dashboard te ontdekken. Daarom staat die zin in de `uitleg` van de
 *    bevestiging zelf en niet tussen de vier feiten erboven.
 *
 * ⚠️ **Geen optimistic update.** `zoekBuddies()` gaat langs een RPC die op acht
 *    gronden kan weigeren; doorstappen naar "we zoeken" zonder bevestigde rij is
 *    succes melden dat er niet is.
 */
function Aanmelden({
  doelId,
  opnieuw,
  onAangemeld,
}: {
  readonly doelId: string;
  /** Na een verlopen zoekopdracht: dezelfde knop met een andere naam, en dezelfde bevestiging. */
  readonly opnieuw: boolean;
  readonly onAangemeld: () => void;
}) {
  const [bevestigen, setBevestigen] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const { data: over } = useAsync(() => fetchBuddyzoekopdrachtenOver(), []);

  async function meldAan() {
    setBezig(true);
    setFout(null);
    const uitkomst = await zoekBuddies(doelId, true);
    setBezig(false);

    if (!uitkomst.ok) {
      setFout(uitkomst.melding);
      return;
    }
    setBevestigen(false);
    onAangemeld();
  }

  if (!bevestigen) {
    return (
      <>
        <Button block onPress={() => setBevestigen(true)}>
          {opnieuw ? t('buddyzoek.opnieuw_knop') : t('buddyzoek.knop')}
        </Button>
        {/*
          ⚠️ `null` bij een storing en geen nul — dan laat het scherm de teller
             wég in plaats van "je mag niets meer" te beweren op grond van een
             mislukte aanroep. De database blijft de rem.
        */}
        {over === null || over === undefined ? null : <Caption>{tAantal('buddyzoek.over_vandaag', over)}</Caption>}
      </>
    );
  }

  return (
    <WatJeDeelt
      bezig={bezig}
      fout={fout}
      onBevestig={() => void meldAan()}
      onAnnuleer={() => setBevestigen(false)}
    />
  );
}

/**
 * De vier feiten, en daaronder de bevestiging met de prijs erin.
 *
 * ⚠️⚠️ **De zin over de lopende week staat in de `uitleg` van de bevestiging en
 *    niet tussen de vier feiten erboven**, en dat is met opzet. `acties.ts`
 *    schrijft voor dat elke bevestigingstekst de prijs noemt: "weet je het
 *    zeker?" is geen bevestiging maar een drempel. Dit is de enige van de vijf
 *    die geld kost in punten, dus die hoort op de plek waar de gebruiker hem
 *    niet kan overslaan.
 */
function WatJeDeelt({
  bezig,
  fout,
  onBevestig,
  onAnnuleer,
}: {
  readonly bezig: boolean;
  readonly fout: string | null;
  readonly onBevestig: () => void;
  readonly onAnnuleer: () => void;
}) {
  return (
    <>
      <Body>{t('buddyzoek.bevestig_onbekenden')}</Body>
      <Body>{t('buddyzoek.bevestig_bescherming')}</Body>
      <Body>{t('buddyzoek.bevestig_weekstart')}</Body>
      <Body>{t('buddyzoek.bevestig_stoppen')}</Body>
      <Bevestiging
        tekst={{
          titel: t('buddyzoek.bevestig_titel'),
          uitleg: t('buddyzoek.bevestig_lopende_week'),
          bevestig: t('buddyzoek.bevestig_knop'),
        }}
        onBevestig={onBevestig}
        onAnnuleer={onAnnuleer}
        bezig={bezig}
        fout={fout}
      />
    </>
  );
}

/**
 * ⚠️ Drie zinnen en geen `{aantal}` met een 1 erin: "Er zijn nog 1 mensen nodig"
 *    is een zin die geen mens schrijft, en de meervoudsregel hoort in de
 *    catalogus en niet in een sjabloon.
 */
function nogNodigTekst(nogNodig: number): string {
  if (nogNodig <= 0) return t('buddyzoek.nog_nodig_genoeg');
  if (nogNodig === 1) return t('buddyzoek.nog_nodig_een');
  return t('buddyzoek.nog_nodig_meer', { aantal: String(nogNodig) });
}

/**
 * Na veertien dagen zonder buddy's — QS8-643.
 *
 * ⚠️⚠️ **Nooit een leeg scherm dat eruitziet als "je zoekt niet".** Dat was de
 *    stand tot QS8-643: de rij verdween uit `buddyzoek_stand()` en de kaart viel
 *    terug op zijn lege staat. Hier staat wat er gebeurd is, met de datum, en
 *    daaronder een weg verder: een groep om aan te vragen, of de uitdrukkelijke
 *    zin dat er nu geen is. "Zoek opnieuw" staat eronder (`Aanmelden`, met
 *    dezelfde bevestiging als de eerste keer — zie migratie 0306 §2).
 *
 * ⚠️ **Domeinregel 7.** Dit is een tegenvaller en hij is alleen voor jou: de
 *    stand komt uit een RPC die op `owner_id` filtert, en er gaat niets naar een
 *    groep.
 */
function Verlopen({
  stand,
  doelId,
  tz,
  mijneGroepen,
}: {
  readonly stand: Buddyzoekstand;
  readonly doelId: string;
  readonly tz: TimeZone;
  readonly mijneGroepen: ReadonlySet<string>;
}) {
  const router = useRouter();

  return (
    <>
      <Body>{t('buddyzoek.verlopen', { datum: verloopdatumTekst(stand, tz, opmaaktaal()) })}</Body>
      <Alternatieven doelId={doelId} mijneGroepen={mijneGroepen} />
      <Knoppenrij>
        <Button symbool="account-group-outline" variant="stil" block onPress={() => router.push('/groep/ontdek')}>
          {t('buddyzoek.ontdekken_knop')}
        </Button>
        {/*
          ⚠️ QS8-233 (besluit Quinten 06-12-2026): ook zelf een groep beginnen. Dezelfde
             route als `onNieuweGroep` in `Samen()`, met het doel erbij, zodat
             `/groep/nieuw` hierheen terugkeert in de stand "gedeeld".
        */}
        <Button
          variant="stil"
          block
          onPress={() => router.push(`/groep/nieuw?doel=${encodeURIComponent(doelId)}`)}
        >
          {t('samen.nieuwe_groep')}
        </Button>
      </Knoppenrij>
    </>
  );
}

/**
 * Hoogstens drie groepen in de categorie van dit doel, elk met de gedeelde kaart.
 *
 * ⚠️ **De lege staat is een zin en geen witruimte** — het tweede criterium van
 *    QS8-643: "of een expliciete 'er is nu niets'". En de foutstand is een
 *    foutstand: bij een storing beweren we niet dat er niets is.
 *
 * ⚠️ **`OntdekGroepKaart` uit `shared/ui`, en geen eigen kopie.** De eerste versie
 *    verstuurde met één tik een aanvraag die niet in te trekken is; de kaart van
 *    het ontdekscherm doet dat bewust in twee stappen (code-review op QS8-643).
 *
 * ⚠️ Het ophalen hangt alleen aan `doelId`; je eigen groepen worden er pas bij het
 *    tonen uit gehaald. Anders start het ophalen opnieuw zodra die binnenkomen.
 */
function Alternatieven({
  doelId,
  mijneGroepen,
}: {
  readonly doelId: string;
  readonly mijneGroepen: ReadonlySet<string>;
}) {
  const { data, loading, error, herlaad } = useAsync(() => laadKandidaten(doelId), [doelId]);
  const gekozen = data === undefined ? undefined : kiesAlternatieven(data, mijneGroepen);

  return (
    <AsyncView
      loading={loading}
      error={error}
      onRetry={herlaad}
      data={gekozen}
      isEmpty={(groepen) => groepen.length === 0}
      empty={{ title: t('buddyzoek.alternatief_geen_titel'), body: t('buddyzoek.alternatief_geen_tekst') }}
    >
      {(groepen) => (
        <>
          <Toelichting onderwerp={t('buddyzoek.titel')} tekst={t('buddyzoek.alternatief_uitleg')} />
          {groepen.map((groep) => (
            <OntdekGroepKaart
              key={groep.groupId}
              groep={groepsKaartVan(groep, categorieLabels()[groep.categorie as Categorie] ?? groep.categorie)}
              aangevraagd={false}
              geblokkeerd={false}
              onVraagAan={(bericht) => vraagAan(groep.groupId, bericht)}
            />
          ))}
        </>
      )}
    </AsyncView>
  );
}

/**
 * De categorie komt van het doel zelf, en een doel zonder categorie zoekt in
 * alle groepen — `ontdek_groepen()` leest `null` als "alles".
 */
async function laadKandidaten(doelId: string): Promise<readonly OntdekteGroep[]> {
  const doel = await fetchDoel(doelId);
  return fetchBuddyzoekAlternatieven(doel?.category ?? null);
}

/** `null` bij succes, anders de melding — de vorm die `OntdekGroepKaart` verwacht. */
async function vraagAan(groupId: string, bericht: string): Promise<string | null> {
  const uitkomst = await vraagLidmaatschapAan(groupId, bericht);
  return uitkomst.ok ? null : uitkomst.melding;
}
